/** Container-only cleaning. Image bitstreams are copied, never decoded/re-encoded.
 * WebP: developers.google.com/speed/webp/docs/riff_container
 * PNG: w3.org/TR/png-3/ (chunk layout and CRC)
 * EXIF: TIFF IFD0 orientation is rebuilt as a single, pointer-free entry.
 */
export const METADATA_MAX_BYTES = 25 * 1024 * 1024;
const MAX_PIXELS = 24_000_000;
const MAX_SIDE = 12_000;
const MAX_BLOCKS = 16_384;
export interface MetadataRemovalOptions { removeColorProfile?: boolean }
type Format = "jpeg" | "png" | "webp";
export interface MetadataInspection {
  format: Format;
  width: number;
  height: number;
  orientation: number;
  removable: string[];
  retained: string[];
}
export interface MetadataBlock { type: "exif" | "xmp" | "iptc" | "comment" | "png-text" | "png-time" | "other"; label: string; bytes: Uint8Array; encoding?: string }
interface Plan extends MetadataInspection { parts: Uint8Array[]; blocks: MetadataBlock[] }
const encoder = new TextEncoder();
const ascii = (bytes: Uint8Array, start: number, length: number) => String.fromCharCode(...bytes.subarray(start, start + length));
const view = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((value, i) => value === b[i]);
const invalid = () => new Error("This image has damaged or unsupported file data. Choose another JPG, PNG or WebP photo.");
function dimensions(width: number, height: number) {
  if (!width || !height) throw invalid();
  if (width > MAX_SIDE || height > MAX_SIDE || width * height > MAX_PIXELS) {
    throw new Error("This photo is too large to preview safely. Choose an image up to 24 megapixels and 12,000 pixels on either side.");
  }
}
function join(parts: Uint8Array[]) {
  const output = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let at = 0;
  for (const part of parts) { output.set(part, at); at += part.length; }
  return output;
}
function orientationExif(orientation: number) {
  const bytes = new Uint8Array(26);
  const data = view(bytes);
  bytes.set([0x49, 0x49, 42, 0, 8, 0, 0, 0]);
  data.setUint16(8, 1, true);
  data.setUint16(10, 0x112, true);
  data.setUint16(12, 3, true);
  data.setUint32(14, 1, true);
  data.setUint16(18, orientation, true);
  return bytes;
}
function cleanExif(payload: Uint8Array) {
  const prefixed = ascii(payload, 0, 6) === "Exif\0\0";
  const bytes = prefixed ? payload.subarray(6) : payload;
  if (bytes.length < 8) throw invalid();
  const endian = ascii(bytes, 0, 2);
  if (endian !== "II" && endian !== "MM") throw invalid();
  const little = endian === "II";
  const data = view(bytes);
  if (data.getUint16(2, little) !== 42) throw invalid();
  const offset = data.getUint32(4, little);
  let orientation = 1;
  let gps = false;
  let seenOrientation = false;
  if (offset !== 0) {
    if (offset < 8 || offset + 2 > bytes.length) throw invalid();
    const count = data.getUint16(offset, little);
    if (count > 2048 || offset + 2 + count * 12 + 4 > bytes.length) throw invalid();
    for (let i = 0; i < count; i++) {
      const at = offset + 2 + i * 12;
      const tag = data.getUint16(at, little);
      if (tag === 0x8825) gps = true;
      if (tag !== 0x112) continue;
      if (seenOrientation || data.getUint16(at + 2, little) !== 3 || data.getUint32(at + 4, little) !== 1) throw invalid();
      orientation = data.getUint16(at + 8, little);
      if (orientation < 1 || orientation > 8) throw invalid();
      seenOrientation = true;
    }
  }
  const clean = orientation === 1 ? null : orientationExif(orientation);
  return { orientation, gps, clean, changed: !clean || !same(bytes, clean) };
}
function base(format: Format): Plan {
  return { format, width: 0, height: 0, orientation: 1, removable: [], retained: [], parts: [], blocks: [] };
}
function mark(plan: Plan, label: string) { if (!plan.removable.includes(label)) plan.removable.push(label); }
function retain(plan: Plan, label: string) { if (!plan.retained.includes(label)) plan.retained.push(label); }
function exif(plan: Plan, payload: Uint8Array) {
  const parsed = cleanExif(payload);
  plan.orientation = parsed.orientation;
  if (parsed.changed) mark(plan, "Photo details (EXIF)");
  if (parsed.gps) mark(plan, "Location data (GPS)");
  if (parsed.clean) retain(plan, "Display orientation");
  if (parsed.changed) plan.blocks.push({ type: "exif", label: "Photo details (EXIF)", bytes: payload });
  return parsed.clean;
}
function jpegSegment(marker: number, payload: Uint8Array) {
  const header = new Uint8Array([255, marker, 0, 0]);
  view(header).setUint16(2, payload.length + 2);
  return join([header, payload]);
}
function jpeg(bytes: Uint8Array, options: MetadataRemovalOptions): Plan {
  const plan = base("jpeg");
  plan.parts.push(bytes.subarray(0, 2));
  const data = view(bytes);
  let at = 2;
  let frame = false;
  let scan = false;
  let hasExif = false;
  let blocks = 0;
  while (at < bytes.length) {
    if (++blocks > MAX_BLOCKS) throw invalid();
    const start = at;
    if (bytes[at++] !== 255) throw invalid();
    while (bytes[at] === 255) at++;
    const marker = bytes[at++];
    if (marker === 0xd9) {
      if (!frame || !scan) throw invalid();
      plan.parts.push(new Uint8Array([255, 0xd9]));
      if (at < bytes.length) { mark(plan, "Trailing file data"); plan.blocks.push({ type: "other", label: "Appended data", bytes: bytes.subarray(at) }); }
      return plan;
    }
    if (!marker || marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7) || at + 2 > bytes.length) throw invalid();
    const size = data.getUint16(at);
    const end = at + size;
    if (size < 2 || end > bytes.length) throw invalid();
    const payload = bytes.subarray(at + 2, end);
    if ([0xc0, 0xc1, 0xc2].includes(marker)) {
      if (frame || payload.length < 6) throw invalid();
      plan.height = view(payload).getUint16(1);
      plan.width = view(payload).getUint16(3);
      dimensions(plan.width, plan.height);
      frame = true;
    } else if ((marker >= 0xc0 && marker <= 0xcf) && ![0xc4, 0xc8, 0xcc].includes(marker)) throw invalid();
    if (marker >= 0xe0 && marker <= 0xef || marker === 0xfe) {
      if (marker === 0xe1 && ascii(payload, 0, 6) === "Exif\0\0") {
        if (hasExif) throw invalid();
        hasExif = true;
        const clean = exif(plan, payload);
        if (clean) plan.parts.push(jpegSegment(marker, join([encoder.encode("Exif\0\0"), clean])));
      } else if (marker === 0xe0 && ascii(payload, 0, 5) === "JFIF\0") {
        if (payload.length < 14 || payload.length !== 14 + payload[12] * payload[13] * 3) throw invalid();
        const clean = new Uint8Array(payload.subarray(0, 14));
        clean[12] = clean[13] = 0;
        if (payload.length > 14) { mark(plan, "Embedded previews"); plan.blocks.push({ type: "other", label: "Embedded preview", bytes: payload.subarray(14) }); }
        plan.parts.push(jpegSegment(marker, clean));
      } else if (marker === 0xe2 && ascii(payload, 0, 12) === "ICC_PROFILE\0" && payload.length > 14) {
        if (options.removeColorProfile) mark(plan, "Colour profile");
        else { plan.parts.push(bytes.subarray(start, end)); retain(plan, "Colour profile"); }
      } else if (marker === 0xee && ascii(payload, 0, 5) === "Adobe" && payload.length === 12) {
        plan.parts.push(bytes.subarray(start, end));
      } else {
        mark(plan, marker === 0xe1 ? "Text and editing information (XMP)" : marker === 0xed ? "Photo captions and credits (IPTC)" : marker === 0xfe ? "Comments" : "Other embedded information");
        const isXmp = marker === 0xe1 && ascii(payload, 0, 29) === "http://ns.adobe.com/xap/1.0/\0";
        plan.blocks.push({ type: isXmp ? "xmp" : marker === 0xed ? "iptc" : marker === 0xfe ? "comment" : "other", label: isXmp ? "XMP" : marker === 0xed ? "IPTC / Photoshop data" : marker === 0xfe ? "Comment" : `JPEG APP${marker - 0xe0}`, bytes: isXmp ? payload.subarray(29) : payload });
      }
    } else {
      plan.parts.push(bytes.subarray(start, end));
    }
    at = end;
    if (marker === 0xda) {
      if (!frame) throw invalid();
      scan = true;
      const entropy = at;
      while (at < bytes.length) {
        if (bytes[at] !== 255) { at++; continue; }
        let next = at + 1;
        while (bytes[next] === 255) next++;
        if (bytes[next] === 0 || bytes[next] >= 0xd0 && bytes[next] <= 0xd7) { at = next + 1; continue; }
        break;
      }
      if (at === entropy) throw invalid();
      plan.parts.push(bytes.subarray(entropy, at));
    }
  }
  throw invalid();
}
const crcTable = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});
function crc(bytes: Uint8Array) {
  let value = 0xffffffff;
  for (const byte of bytes) value = crcTable[(value ^ byte) & 255] ^ (value >>> 8);
  return (value ^ 0xffffffff) >>> 0;
}
function pngChunk(type: string, payload: Uint8Array) {
  const chunk = new Uint8Array(payload.length + 12);
  view(chunk).setUint32(0, payload.length);
  chunk.set(encoder.encode(type), 4);
  chunk.set(payload, 8);
  view(chunk).setUint32(chunk.length - 4, crc(chunk.subarray(4, chunk.length - 4)));
  return chunk;
}
function png(bytes: Uint8Array, options: MetadataRemovalOptions): Plan {
  const plan = base("png");
  plan.parts.push(bytes.subarray(0, 8));
  const data = view(bytes);
  const keep = new Set(["IHDR", "PLTE", "IDAT", "IEND", "tRNS", "cHRM", "gAMA", "iCCP", "sRGB", "sBIT", "bKGD", "pHYs", "cICP", "mDCV", "cLLI"]);
  let at = 8;
  let seenData = false;
  let endedData = false;
  const seen = new Set<string>();
  let blocks = 0;
  while (at + 12 <= bytes.length) {
    if (++blocks > MAX_BLOCKS) throw invalid();
    const size = data.getUint32(at);
    const end = at + size + 12;
    if (end > bytes.length) throw invalid();
    const type = ascii(bytes, at + 4, 4);
    if (!/^[A-Za-z]{4}$/.test(type) || type[2] !== type[2].toUpperCase() || crc(bytes.subarray(at + 4, end - 4)) !== data.getUint32(end - 4)) throw invalid();
    if (["acTL", "fcTL", "fdAT"].includes(type)) throw new Error("Animated PNG files are not supported. Choose a still photo.");
    if (at === 8 && type !== "IHDR") throw invalid();
    if (type !== "IDAT" && seen.has(type) && keep.has(type) || type === "eXIf" && seen.has(type)) throw invalid();
    seen.add(type);
    const payload = bytes.subarray(at + 8, end - 4);
    if (type === "IHDR") {
      if (size !== 13) throw invalid();
      plan.width = view(payload).getUint32(0);
      plan.height = view(payload).getUint32(4);
      dimensions(plan.width, plan.height);
    }
    if (type === "IDAT") {
      if (endedData) throw invalid();
      seenData = true;
    } else if (seenData) endedData = true;
    if (type === "PLTE" && seenData) throw invalid();
    if (type === "eXIf") {
      const clean = exif(plan, payload);
      if (clean) plan.parts.push(pngChunk(type, clean));
    } else if (type === "iCCP" && options.removeColorProfile) {
      mark(plan, "Colour profile");
    } else if (keep.has(type)) {
      plan.parts.push(bytes.subarray(at, end));
      if (type === "iCCP") retain(plan, "Colour profile");
    } else {
      if (type[0] === type[0].toUpperCase()) throw invalid();
      mark(plan, ["tEXt", "zTXt", "iTXt"].includes(type) ? "Text and editing information" : type === "tIME" ? "Modification date" : "Other embedded information");
      plan.blocks.push({ type: ["tEXt", "zTXt", "iTXt"].includes(type) ? "png-text" : type === "tIME" ? "png-time" : "other", label: type, bytes: payload, encoding: type });
    }
    at = end;
    if (type === "IEND") {
      if (size || !seenData) throw invalid();
      if (at < bytes.length) { mark(plan, "Trailing file data"); plan.blocks.push({ type: "other", label: "Appended data", bytes: bytes.subarray(at) }); }
      return plan;
    }
  }
  throw invalid();
}
function webpChunk(type: string, payload: Uint8Array) {
  const chunk = new Uint8Array(8 + payload.length + (payload.length & 1));
  chunk.set(encoder.encode(type));
  view(chunk).setUint32(4, payload.length, true);
  chunk.set(payload, 8);
  return chunk;
}
function webp(bytes: Uint8Array, options: MetadataRemovalOptions): Plan {
  const plan = base("webp");
  const data = view(bytes);
  const declaredEnd = data.getUint32(4, true) + 8;
  if (declaredEnd > bytes.length || declaredEnd < 20 || declaredEnd % 2) throw invalid();
  if (declaredEnd < bytes.length) { mark(plan, "Trailing file data"); plan.blocks.push({ type: "other", label: "Appended data", bytes: bytes.subarray(declaredEnd) }); }
  const chunks: { type: string; payload: Uint8Array }[] = [];
  const seen = new Set<string>();
  let at = 12;
  let extended: Uint8Array | undefined;
  let cleanExifData: Uint8Array | null = null;
  let blocks = 0;
  while (at + 8 <= declaredEnd) {
    if (++blocks > MAX_BLOCKS) throw invalid();
    const type = ascii(bytes, at, 4);
    const size = data.getUint32(at + 4, true);
    const end = at + 8 + size + (size & 1);
    if (end > declaredEnd) throw invalid();
    if (["ANIM", "ANMF"].includes(type)) throw new Error("Animated WebP files are not supported. Choose a still photo.");
    const payload = bytes.subarray(at + 8, at + 8 + size);
    if (["VP8X", "VP8 ", "VP8L", "ALPH", "ICCP", "EXIF"].includes(type) && seen.has(type)) throw invalid();
    if (type === "VP8X") {
      if (at !== 12 || size !== 10 || payload[0] & 0xc1 || payload[1] || payload[2] || payload[3]) throw invalid();
      if (payload[0] & 2) throw new Error("Animated WebP files are not supported. Choose a still photo.");
      extended = new Uint8Array(payload);
    } else if (type === "VP8 " || type === "VP8L") {
      if (seen.has("VP8 ") || seen.has("VP8L")) throw invalid();
      if (type === "VP8 ") {
        if (size < 10 || payload[0] & 1 || ascii(payload, 3, 3) !== "\x9d\x01\x2a") throw invalid();
        plan.width = view(payload).getUint16(6, true) & 0x3fff;
        plan.height = view(payload).getUint16(8, true) & 0x3fff;
      } else {
        if (size < 5 || payload[0] !== 0x2f || payload[4] & 0xe0) throw invalid();
        const bits = view(payload).getUint32(1, true);
        plan.width = (bits & 0x3fff) + 1;
        plan.height = ((bits >>> 14) & 0x3fff) + 1;
      }
      dimensions(plan.width, plan.height);
      chunks.push({ type, payload });
    } else if (type === "ALPH") {
      if (!extended || seen.has("VP8 ") || seen.has("VP8L") || !size) throw invalid();
      chunks.push({ type, payload });
    } else if (type === "ICCP") {
      if (!extended || seen.has("ALPH") || seen.has("VP8 ") || seen.has("VP8L") || !size) throw invalid();
      if (options.removeColorProfile) mark(plan, "Colour profile");
      else { chunks.push({ type, payload }); retain(plan, "Colour profile"); }
    } else if (type === "EXIF") {
      if (!extended) throw invalid();
      cleanExifData = exif(plan, payload);
    } else {
      mark(plan, type === "XMP " ? "Text and editing information (XMP)" : "Other embedded information");
      plan.blocks.push({ type: type === "XMP " ? "xmp" : "other", label: type === "XMP " ? "XMP" : `WebP ${type.trim()}`, bytes: payload });
    }
    seen.add(type);
    at = end;
  }
  if (at !== declaredEnd || !plan.width || seen.has("ALPH") && seen.has("VP8L")) throw invalid();
  if (extended) {
    const width = 1 + extended[4] + (extended[5] << 8) + (extended[6] << 16);
    const height = 1 + extended[7] + (extended[8] << 8) + (extended[9] << 16);
    if (width !== plan.width || height !== plan.height || Boolean(extended[0] & 0x20) !== seen.has("ICCP")) throw invalid();
    extended[0] = (extended[0] & ~(0x0c | (options.removeColorProfile ? 0x20 : 0))) | (cleanExifData ? 8 : 0);
    chunks.unshift({ type: "VP8X", payload: extended });
  }
  if (cleanExifData) chunks.push({ type: "EXIF", payload: cleanExifData });
  const body = chunks.map(({ type, payload }) => webpChunk(type, payload));
  const header = new Uint8Array(bytes.subarray(0, 12));
  view(header).setUint32(4, 4 + body.reduce((total, chunk) => total + chunk.length, 0), true);
  plan.parts = [header, ...body];
  return plan;
}
function parse(bytes: Uint8Array, options: MetadataRemovalOptions = {}): Plan {
  if (!bytes.length) throw new Error("This file is empty. Choose a JPG, PNG or WebP photo.");
  if (bytes.length > METADATA_MAX_BYTES) throw new Error("Choose a photo smaller than 25 MB.");
  if (bytes[0] === 255 && bytes[1] === 0xd8) return jpeg(bytes, options);
  if (same(bytes.subarray(0, 8), new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]))) return png(bytes, options);
  if (bytes.length >= 12 && ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") return webp(bytes, options);
  throw new Error("Choose a still JPG, PNG or WebP photo. HEIC, GIF, SVG and other formats are not supported here.");
}
function summary(plan: Plan): MetadataInspection {
  const { format, width, height, orientation, removable, retained } = plan;
  return { format, width, height, orientation, removable, retained };
}
export function inspectImageMetadata(bytes: Uint8Array): MetadataInspection { return summary(parse(bytes)); }
export function inspectMetadataBlocks(bytes: Uint8Array) {
  const plan = parse(bytes);
  return { inspection: summary(plan), blocks: plan.blocks };
}
export function removeImageMetadata(bytes: Uint8Array, options: MetadataRemovalOptions = {}) {
  const plan = parse(bytes, options);
  const output = join(plan.parts);
  const checked = inspectImageMetadata(output);
  if (checked.removable.length || checked.width !== plan.width || checked.height !== plan.height || checked.orientation !== plan.orientation || checked.format !== plan.format) {
    throw new Error("The cleaned photo could not be verified. No download was created. Choose another image.");
  }
  return { bytes: output, inspection: summary(plan) };
}
export function metadataFilename(format: Format) { return `photo-clean.${format === "jpeg" ? "jpg" : format}`; }
