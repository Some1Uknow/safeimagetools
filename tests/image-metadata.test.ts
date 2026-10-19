import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { readFile } from "node:fs/promises";
import { inspectImageMetadata, removeImageMetadata, metadataFilename, METADATA_MAX_BYTES } from "../lib/image-metadata.ts";
import { metadataFixture, privateText, jpegSegment, pngChunk, webpChunk } from "./fixtures/metadata.ts";
import { inspectImageMetadataDetails } from "../lib/metadata-details.ts";
import { deflateSync } from "node:zlib";

test("detailed inspection reads actual EXIF values in every supported container and byte order", async () => {
  for (const format of ["jpeg", "png", "webp"] as const) for (const bigEndian of [false, true]) {
    const source = await metadataFixture(format, 6, bigEndian), before = Buffer.from(source);
    const result = await inspectImageMetadataDetails(source);
    assert.ok(result.details.fields.some(field => field.label === "Author" && field.value === privateText));
    assert.ok(result.details.fields.some(field => field.group === "Location (GPS)" && field.value === "N"));
    assert.ok(!result.details.fields.some(field => field.label === "Orientation"));
    assert.deepEqual(source, before);
    assert.deepEqual((await inspectImageMetadataDetails(removeImageMetadata(source).bytes)).details.fields, []);
  }
});
test("detailed inspection extracts real camera settings, dates and GPS coordinates", async () => {
  const source = await sharp({ create: { width: 96, height: 64, channels: 3, background: "white" } }).withExifMerge({
    IFD0: { Make: "Example camera", Model: "Test 900", Artist: "Example author" },
    IFD2: { DateTimeOriginal: "2026:10:17 12:34:56", LensModel: "Example lens" },
    IFD3: { GPSLatitudeRef: "N", GPSLatitude: "37/1 46/1 30/1", GPSLongitudeRef: "W", GPSLongitude: "122/1 25/1 10/1" },
  }).jpeg().toBuffer();
  const fields = (await inspectImageMetadataDetails(source)).details.fields;
  for (const value of ["Example camera", "Test 900", "Example author", "2026:10:17 12:34:56", "Example lens", "37, 46, 30", "122, 25, 10"]) assert.ok(fields.some(field => field.value === value), value);
});
test("detailed inspection reads JPEG comments and plain/compressed PNG text", async () => {
  const jpeg = await inspectImageMetadataDetails(await metadataFixture("jpeg"));
  assert.ok(jpeg.details.fields.some(field => field.group === "Comments" && field.value === privateText));
  const png = await inspectImageMetadataDetails(await metadataFixture("png"));
  assert.ok(png.details.fields.some(field => field.group === "Embedded text" && field.label === "Author" && field.value === privateText));
  assert.ok(png.details.fields.some(field => field.group === "Embedded text" && field.label === "Comment" && field.value === privateText));
});
test("detailed inspection reads XMP and Photoshop IPTC without displaying parser errors", async () => {
  const source = await metadataFixture("jpeg");
  const xml = Buffer.from('<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmlns:dc="http://purl.org/dc/elements/1.1/" dc:creator="Example XMP author"/></rdf:RDF></x:xmpmeta>');
  const value = Buffer.from("Example IPTC caption"), record = Buffer.concat([Buffer.from([0x1c, 2, 120, 0, value.length]), value]);
  const length = Buffer.alloc(4); length.writeUInt32BE(record.length);
  const iptc = Buffer.concat([Buffer.from("Photoshop 3.0\0"), Buffer.from([0x38,0x42,0x49,0x4d,4,4,0,0]), length, record, ...(record.length % 2 ? [Buffer.alloc(1)] : [])]);
  const tagged = Buffer.concat([source.subarray(0,2), jpegSegment(0xe1,Buffer.concat([Buffer.from("http://ns.adobe.com/xap/1.0/\0"),xml])), jpegSegment(0xed,iptc), source.subarray(2)]);
  const fields = (await inspectImageMetadataDetails(tagged)).details.fields;
  assert.ok(fields.some(field => field.value === "Example XMP author"));
  assert.ok(fields.some(field => field.value === "Example IPTC caption"));
});
test("detailed inspection bounds long text, field count and decompression, while cleaning still works", async () => {
  const source = await metadataFixture("png");
  const chunks = [pngChunk("tEXt", Buffer.from(`Long\0${"x".repeat(5000)}`)), pngChunk("zTXt", Buffer.concat([Buffer.from("Huge\0\0"), deflateSync(Buffer.alloc(1024 * 1024, 65))])), ...Array.from({ length: 300 }, (_, index) => pngChunk("tEXt", Buffer.from(`Field${index}\0value`)))];
  const tagged = Buffer.concat([source.subarray(0,33), ...chunks, source.subarray(33)]);
  const result = await inspectImageMetadataDetails(tagged);
  assert.equal(result.details.fields.length, 256);
  assert.equal(result.details.summarized, true);
  assert.ok(result.details.fields.every(field => field.value.length <= 2001));
  assert.ok(result.details.fields.some(field => field.label === "zTXt" && field.value.includes("bytes")));
  assert.deepEqual(inspectImageMetadata(removeImageMetadata(tagged).bytes).removable, []);
});
test("malicious nested EXIF counts fall back to a block summary without blocking removal", async () => {
  const source = await metadataFixture("jpeg");
  const damaged = Buffer.from(source);
  // GPS value count is outside IFD0. The cleaning path need not decode it.
  damaged.writeUInt32LE(0xffffffff, 106);
  const result = await inspectImageMetadataDetails(damaged);
  assert.ok(result.details.fields.some(field => field.label === "Photo details (EXIF)" && field.value.includes("bytes")));
  assert.ok(!result.details.fields.some(field => field.value.includes("Error")));
  assert.deepEqual(inspectImageMetadata(removeImageMetadata(damaged).bytes).removable, []);
});
test("repeated large TIFF values cannot multiply display-reader allocations", async () => {
  const tiff = Buffer.alloc(40100);
  tiff.write("II"); tiff.writeUInt16LE(42, 2); tiff.writeUInt32LE(8, 4); tiff.writeUInt16LE(4, 8);
  for (let index = 0; index < 4; index++) {
    const at = 10 + index * 12;
    tiff.writeUInt16LE(0x1000 + index, at); tiff.writeUInt16LE(1, at + 2); tiff.writeUInt32LE(40000, at + 4); tiff.writeUInt32LE(100, at + 8);
  }
  const source = await sharp({ create: { width: 20, height: 20, channels: 3, background: "white" } }).jpeg().toBuffer();
  const tagged = Buffer.concat([source.subarray(0, 2), jpegSegment(0xe1, Buffer.concat([Buffer.from("Exif\0\0"), tiff])), source.subarray(2)]);
  const result = await inspectImageMetadataDetails(tagged);
  assert.equal(result.details.summarized, true);
  assert.equal(result.details.fields.length, 1);
  assert.equal(result.details.fields[0].label, "Photo details (EXIF)");
  assert.deepEqual(inspectImageMetadata(removeImageMetadata(tagged).bytes).removable, []);
});

for (const format of ["jpeg", "png", "webp"] as const) {
  test(`${format}: removes private fields and trailing bytes without changing decoded pixels`, async () => {
    const source = await metadataFixture(format);
    const tagged = Buffer.concat([source, Buffer.from(privateText)]);
    const untouched = Buffer.from(tagged);
    const info = inspectImageMetadata(tagged);
    assert.equal(info.format, format);
    assert.ok(info.removable.includes("Location data (GPS)"));
    const cleaned = Buffer.from(removeImageMetadata(tagged).bytes);
    assert.deepEqual(tagged, untouched, "the original file bytes are never modified");
    assert.ok(!cleaned.includes(Buffer.from(privateText)));
    const before = await sharp(source).ensureAlpha().raw().toBuffer();
    const after = await sharp(cleaned).ensureAlpha().raw().toBuffer();
    assert.deepEqual(after, before);
    assert.deepEqual(inspectImageMetadata(cleaned).removable, []);
    const metadata = await sharp(cleaned).metadata();
    assert.equal(metadata.width, 96); assert.equal(metadata.height, 64);
    assert.equal(metadata.exif, undefined); assert.equal(metadata.xmp, undefined); assert.equal(metadata.iptc, undefined);
    assert.deepEqual(removeImageMetadata(cleaned).bytes, new Uint8Array(cleaned), "cleaning is idempotent");
  });
  test(`${format}: clean images retain their dimensions, transparency and compressed image data`, async () => {
    const source = await sharp({ create: { width: 64, height: 32, channels: 4, background: { r: 30, g: 80, b: 150, alpha: 0.4 } } }).toFormat(format).toBuffer();
    const clean = Buffer.from(removeImageMetadata(source).bytes);
    assert.deepEqual(await sharp(clean).raw().toBuffer(), await sharp(source).raw().toBuffer());
    assert.equal((await sharp(clean).metadata()).hasAlpha, (await sharp(source).metadata()).hasAlpha);
    assert.deepEqual(inspectImageMetadata(source).removable, []);
    assert.deepEqual(clean, source, "a metadata-free encoder output is unchanged");
  });
  test(`${format}: keeps the colour profile`, async () => {
    const source = await sharp({ create: { width: 48, height: 24, channels: 3, background: "#7438ac" } }).withIccProfile("p3").toFormat(format).toBuffer();
    const cleaned = Buffer.from(removeImageMetadata(source).bytes);
    assert.deepEqual((await sharp(cleaned).metadata()).icc, (await sharp(source).metadata()).icc);
    assert.deepEqual(await sharp(cleaned).raw().toBuffer(), await sharp(source).raw().toBuffer());
    assert.ok(inspectImageMetadata(cleaned).retained.includes("Colour profile"));
  });
}
for (const bigEndian of [false, true]) for (const orientation of [1, 2, 3, 4, 5, 6, 7, 8]) {
  test(`JPEG: retains display orientation ${orientation}, ${bigEndian ? "big" : "little"} endian, without retaining author or GPS`, async () => {
    const source = await metadataFixture("jpeg", orientation, bigEndian);
    const cleaned = Buffer.from(removeImageMetadata(source).bytes);
    const info = await sharp(cleaned).metadata();
    assert.equal(info.orientation ?? 1, orientation);
    assert.ok(!cleaned.includes(Buffer.from(privateText)));
    if (orientation !== 1) assert.equal(info.exif?.length, 32, "only a minimal EXIF orientation entry remains");
    assert.deepEqual(await sharp(cleaned).autoOrient().raw().toBuffer(), await sharp(source).autoOrient().raw().toBuffer());
  });
}
for (const format of ["png", "webp"] as const) test(`${format}: retains EXIF display orientation only`, async () => {
  const source = await metadataFixture(format, 6);
  const cleaned = Buffer.from(removeImageMetadata(source).bytes);
  assert.equal((await sharp(cleaned).metadata()).orientation, 6);
  assert.ok(!cleaned.includes(Buffer.from(privateText)));
  assert.deepEqual(await sharp(cleaned).autoOrient().raw().toBuffer(), await sharp(source).autoOrient().raw().toBuffer());
});
test("JPEG: progressive scans and metadata after the last scan are preserved/removed correctly", async () => {
  const source = await sharp({ create: { width: 64, height: 32, channels: 3, background: "red" } }).jpeg({ progressive: true }).toBuffer();
  const tagged = Buffer.concat([source.subarray(0, -2), jpegSegment(0xfe, Buffer.from(privateText)), source.subarray(-2)]);
  const cleaned = Buffer.from(removeImageMetadata(tagged).bytes);
  assert.deepEqual(cleaned, source);
  assert.deepEqual(await sharp(cleaned).raw().toBuffer(), await sharp(source).raw().toBuffer());
});
test("JPEG: removes JFIF thumbnails, unknown application blocks and appended originals", async () => {
  const source = await metadataFixture("jpeg");
  const jfif = Buffer.from([74, 70, 73, 70, 0, 1, 1, 0, 0, 1, 0, 1, 1, 1, 11, 22, 33]);
  const tagged = Buffer.concat([source.subarray(0, 2), jpegSegment(0xe0, jfif), jpegSegment(0xe2, Buffer.from(privateText)), source.subarray(2), source]);
  const clean = Buffer.from(removeImageMetadata(tagged).bytes);
  assert.ok(!clean.includes(Buffer.from(privateText)));
  assert.ok(!inspectImageMetadata(clean).removable.length);
  assert.equal((await sharp(clean).metadata()).width, 96);
});
test("PNG: validates CRC even in chunks that will be removed", async () => {
  const source = await metadataFixture("png");
  const damaged = Buffer.from(source); damaged[40] ^= 1;
  assert.throws(() => removeImageMetadata(damaged), /damaged/);
});
test("PNG: rejects unknown critical chunks and animation rather than dropping frames", async () => {
  const source = await metadataFixture("png");
  for (const type of ["ABCD", "acTL"]) {
    const tagged = Buffer.concat([source.subarray(0, 33), pngChunk(type, Buffer.alloc(8)), source.subarray(33)]);
    assert.throws(() => removeImageMetadata(tagged), type === "acTL" ? /Animated/ : /damaged/);
  }
});
test("WebP: preserves lossless alpha and updates extended metadata flags and RIFF length", async () => {
  const source = await sharp({ create: { width: 20, height: 30, channels: 4, background: { r: 12, g: 40, b: 80, alpha: 0.3 } } }).webp({ lossless: true }).toBuffer();
  const cleaned = Buffer.from(removeImageMetadata(source).bytes);
  assert.deepEqual(await sharp(cleaned).raw().toBuffer(), await sharp(source).raw().toBuffer());
  const tagged = await metadataFixture("webp");
  const clean = Buffer.from(removeImageMetadata(tagged).bytes);
  assert.equal(clean.readUInt32LE(4) + 8, clean.length);
  assert.equal(clean[20] & 0x0c, 0);
  assert.equal(clean[20] & 0x10, tagged[20] & 0x10);
});
test("WebP: rejects animation, overflowing chunks and inconsistent dimensions", async () => {
  const source = await metadataFixture("webp");
  const animation = Buffer.from(source); animation[20] |= 2;
  assert.throws(() => removeImageMetadata(animation), /Animated/);
  const overflow = Buffer.from(source); overflow.writeUInt32LE(0xffffffff, 16);
  assert.throws(() => removeImageMetadata(overflow), /damaged/);
  const badCanvas = Buffer.from(source); badCanvas[24]++;
  assert.throws(() => removeImageMetadata(badCanvas), /damaged/);
  const body = Buffer.concat([source.subarray(12), webpChunk("ANMF", Buffer.alloc(16))]);
  const header = Buffer.from(source.subarray(0, 12)); header.writeUInt32LE(body.length + 4, 4);
  assert.throws(() => removeImageMetadata(Buffer.concat([header, body])), /Animated/);
});
test("rejects malformed EXIF orientation rather than changing how the photo is displayed", async () => {
  for (const orientation of [0, 9, 65535]) {
    const invalidOrientation = await metadataFixture("jpeg", orientation);
    assert.throws(() => removeImageMetadata(invalidOrientation), /damaged/);
  }
  const source = await metadataFixture("jpeg");
  const damaged = Buffer.from(source); damaged[24] = 0xff;
  assert.throws(() => removeImageMetadata(damaged), /damaged/);
});
test("rejects unsupported, empty, oversized and truncated files; uses content signatures", async () => {
  assert.throws(() => inspectImageMetadata(new Uint8Array()), /empty/);
  assert.throws(() => inspectImageMetadata(new Uint8Array(METADATA_MAX_BYTES + 1)), /25 MB/);
  for (const text of ["<svg/>", "GIF89a", "not a JPEG", "%PDF-1.7"]) assert.throws(() => inspectImageMetadata(Buffer.from(text)), /not supported/);
  for (const format of ["jpeg", "png", "webp"] as const) {
    const source = await metadataFixture(format);
    for (let end = 1; end < source.length; end++) assert.throws(() => removeImageMetadata(source.subarray(0, end)), `${format} prefix ${end}`);
    assert.equal(inspectImageMetadata(source).format, format);
  }
});
test("a real photograph retains its pixels, orientation and colour profile", async () => {
  const photo = await readFile(new URL("../public/examples/compression/landscape-original.jpg", import.meta.url));
  const source = await sharp(photo).withMetadata({ orientation: 6 }).withExifMerge({ IFD0: { Artist: privateText } }).jpeg({ progressive: true }).toBuffer();
  const cleaned = Buffer.from(removeImageMetadata(source).bytes);
  assert.ok(!cleaned.includes(Buffer.from(privateText)));
  assert.deepEqual(await sharp(cleaned).autoOrient().raw().toBuffer(), await sharp(source).autoOrient().raw().toBuffer());
  assert.deepEqual((await sharp(cleaned).metadata()).icc, (await sharp(source).metadata()).icc);
});
test("rejects JPEG headers with no encoded image data", () => {
  const source = Buffer.from([255, 216, 255, 192, 0, 11, 8, 0, 1, 0, 1, 1, 1, 17, 0, 255, 218, 0, 8, 1, 1, 0, 0, 63, 0, 255, 217]);
  assert.throws(() => removeImageMetadata(source), /damaged/);
});
test("uses a neutral filename and the detected encoding", () => {
  assert.equal(metadataFilename("jpeg"), "photo-clean.jpg");
  assert.equal(metadataFilename("png"), "photo-clean.png");
  assert.equal(metadataFilename("webp"), "photo-clean.webp");
});
test("bounds image dimensions, EXIF offsets and the number of container blocks", async () => {
  const source = await metadataFixture("png");
  const header = Buffer.from(source.subarray(16, 29)); header.writeUInt32BE(12001, 0);
  const tooWide = Buffer.concat([source.subarray(0, 8), pngChunk("IHDR", header), source.subarray(33)]);
  assert.throws(() => removeImageMetadata(tooWide), /too large/);
  header.writeUInt32BE(6000, 0); header.writeUInt32BE(5000, 4);
  assert.throws(() => removeImageMetadata(Buffer.concat([source.subarray(0, 8), pngChunk("IHDR", header), source.subarray(33)])), /too large/);
  const jpeg = await metadataFixture("jpeg"); jpeg.writeUInt32LE(0xffffff00, 16);
  assert.throws(() => removeImageMetadata(jpeg), /damaged/);
  const flood = Buffer.concat([source.subarray(0, 33), ...Array.from({ length: 16385 }, () => pngChunk("zzZz", Buffer.alloc(0))), source.subarray(33)]);
  assert.throws(() => removeImageMetadata(flood), /damaged/);
});

for (const format of ["jpeg", "png", "webp"] as const) test(`${format}: optional profile removal preserves orientation, pixels and source bytes`, async () => {
  const source = await sharp({ create: { width: 96, height: 64, channels: 3, background: "#915632" } }).withMetadata({ orientation: 6 }).toFormat(format).toBuffer();
  const original = Buffer.from(source);
  const normal = removeImageMetadata(source);
  const strict = removeImageMetadata(source, { removeColorProfile: true });
  assert.ok((await sharp(normal.bytes).metadata()).icc);
  assert.equal((await sharp(strict.bytes).metadata()).icc, undefined);
  assert.equal((await sharp(strict.bytes).metadata()).orientation, 6);
  assert.ok(strict.inspection.removable.includes("Colour profile"));
  assert.ok(!strict.inspection.retained.includes("Colour profile"));
  assert.deepEqual(inspectImageMetadata(strict.bytes).removable, []);
  assert.deepEqual(await sharp(strict.bytes).raw().toBuffer(), await sharp(source).raw().toBuffer());
  assert.deepEqual(source, original);
  assert.deepEqual(removeImageMetadata(strict.bytes, { removeColorProfile: true }).bytes, strict.bytes);
});
