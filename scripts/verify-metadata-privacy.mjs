/** Optional independent audit: node --experimental-strip-types scripts/verify-metadata-privacy.mjs
 * Requires ExifTool on PATH. Writes synthetic fixtures and tag reports to a new temporary directory.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { removeImageMetadata } from "../lib/image-metadata.ts";
const version = execFileSync("exiftool", ["-ver"], { encoding: "utf8" }).trim();
const directory = await mkdtemp(join(tmpdir(), "iluvimg-metadata-privacy-"));
const photograph = await readFile(new URL("../public/examples/compression/landscape-original.jpg", import.meta.url));
const report = { exiftoolVersion: version, directory, results: [] };
for (const format of ["jpeg", "png", "webp"]) {
  const sourcePath = join(directory, `source.${format}`);
  const source = await sharp(photograph).resize(240, 160).withMetadata({ orientation: 6, density: 240 }).withExifMerge({
    IFD0: { Make: "META-PRIVATE-CAMERA", Model: "META-PRIVATE-MODEL", Artist: "META-PRIVATE-AUTHOR", Copyright: "META-PRIVATE-COPYRIGHT", Software: "META-PRIVATE-EDITOR" },
    IFD2: { DateTimeOriginal: "2026:10:17 10:11:12", BodySerialNumber: "META-PRIVATE-SERIAL", LensSerialNumber: "META-PRIVATE-LENS" },
    IFD3: { GPSLatitudeRef: "N", GPSLatitude: "37/1 46/1 30/1", GPSLongitudeRef: "W", GPSLongitude: "122/1 25/1 10/1" },
  }).toFormat(format).toBuffer();
  await writeFile(sourcePath, source);
  execFileSync("exiftool", ["-overwrite_original", "-XMP-dc:Description=META-PRIVATE-XMP", "-XMP-exif:GPSLatitude=37.775", "-XMP-exif:GPSLongitude=-122.4194", "-IPTC:Caption-Abstract=META-PRIVATE-IPTC", "-Comment=META-PRIVATE-COMMENT", sourcePath], { stdio: "pipe" });
  const input = await readFile(sourcePath);
  const inspect = path => JSON.parse(execFileSync("exiftool", ["-j", "-G1", "-a", "-s", path], { encoding: "utf8" }))[0];
  const before = inspect(sourcePath);
  for (const tag of ["IFD0:Artist", "ExifIFD:SerialNumber", "GPS:GPSLatitude", "XMP-dc:Description"]) assert.ok(tag in before, `Fixture missing ${tag}`);
  for (const mode of ["default", "remove-profile", "exiftool-all"]) {
    const path = join(directory, `${mode}.${format}`);
    if (mode === "exiftool-all") execFileSync("exiftool", ["-all=", "-o", path, sourcePath], { stdio: "pipe" });
    else await writeFile(path, removeImageMetadata(input, { removeColorProfile: mode === "remove-profile" }).bytes);
    const tags = inspect(path);
    const embedded = Object.fromEntries(Object.entries(tags).filter(([key]) => !/^(SourceFile|ExifTool:|System:|File:|Composite:)/.test(key)));
    assert.ok(!JSON.stringify(tags).includes("META-PRIVATE-"), `${format} ${mode}: private marker survived`);
    assert.ok(!Object.keys(embedded).some(key => /^(?:GPS:|XMP-[^:]+:|IPTC:|ExifIFD:)/.test(key)), `${format} ${mode}: seeded private group survived`);
    const metadata = await sharp(path).metadata();
    assert.equal(Boolean(metadata.icc), mode === "default");
    if (mode !== "exiftool-all") {
      assert.equal(metadata.orientation, 6);
      assert.deepEqual(await sharp(path).raw().toBuffer(), await sharp(input).raw().toBuffer());
    }
    report.results.push({ format, mode, seededPrivateFieldsRemoved: true, orientation: metadata.orientation ?? null, colorProfile: Boolean(metadata.icc), embeddedTags: embedded });
  }
}
await writeFile(join(directory, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
console.log(`PASS: ${report.results.length} independent ExifTool ${version} checks. Evidence: ${join(directory, "report.json")}`);
