import exifr from "exifr";
const { parse, sidecar } = exifr;
import { inspectMetadataBlocks } from "./image-metadata.ts";
import type { MetadataBlock } from "./image-metadata.ts";

export interface MetadataDetail { group: string; label: string; value: string }
export interface MetadataDetails { fields: MetadataDetail[]; summarized: boolean }
const MAX_BLOCK = 1024 * 1024;
const MAX_TEXT = 64 * 1024;
const MAX_FIELDS = 256;
const decoder = new TextDecoder();
const latin = new TextDecoder("iso-8859-1");
const text = (bytes: Uint8Array) => decoder.decode(bytes).replace(/\0/g, "").trim();
const labels: Record<string, string> = {
  Make: "Camera make", Model: "Camera model", Artist: "Author", Software: "Editing software",
  DateTimeOriginal: "Date taken", CreateDate: "Date digitized", ModifyDate: "Date modified",
  GPSLatitude: "Latitude", GPSLongitude: "Longitude", GPSLatitudeRef: "Latitude direction", GPSLongitudeRef: "Longitude direction",
  GPSAltitude: "Altitude", GPSAltitudeRef: "Altitude reference", GPSDateStamp: "GPS date", GPSTimeStamp: "GPS time",
  FNumber: "Aperture", ExposureTime: "Exposure time", ISO: "ISO", LensModel: "Lens model", LensMake: "Lens make",
  BodySerialNumber: "Camera serial number", LensSerialNumber: "Lens serial number", ImageDescription: "Description", UserComment: "User comment",
  XResolution: "Horizontal resolution", YResolution: "Vertical resolution", latitude: "Latitude (decimal)", longitude: "Longitude (decimal)",
};
const internal = new Set(["ExifIFD", "GpsIFD", "InteropIFD", "errors", "xmlns"]);
function label(key: string) { return labels[key] ?? (/^\d+$/.test(key) ? `Tag 0x${Number(key).toString(16).toUpperCase()}` : key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ")); }

// Check every reachable TIFF entry before the reader can allocate tag arrays.
function boundedTiff(payload: Uint8Array) {
  const bytes = text(payload.subarray(0, 6)) === "Exif" ? payload.subarray(6) : payload;
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 8) throw new Error();
  const little = bytes[0] === 0x49 && bytes[1] === 0x49;
  if (!little && !(bytes[0] === 0x4d && bytes[1] === 0x4d) || data.getUint16(2, little) !== 42) throw new Error();
  const pending = [data.getUint32(4, little)], seen = new Set<number>();
  const sizes = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8, 4];
  let entries = 0, values = 0;
  while (pending.length) {
    const offset = pending.pop()!;
    if (!offset) continue;
    if (seen.has(offset) || offset < 8 || offset + 2 > bytes.length || seen.size >= 16) throw new Error();
    seen.add(offset);
    const count = data.getUint16(offset, little);
    entries += count;
    if (entries > 4096 || offset + 2 + count * 12 + 4 > bytes.length) throw new Error();
    for (let i = 0; i < count; i++) {
      const at = offset + 2 + i * 12, tag = data.getUint16(at, little), type = data.getUint16(at + 2, little), count = data.getUint32(at + 4, little);
      values += count;
      const size = sizes[type] * count;
      const start = size <= 4 ? at + 8 : data.getUint32(at + 8, little);
      if (!sizes[type] || count > 65536 || values > 131072 || start + size > bytes.length) throw new Error();
      if ([0x8769, 0x8825, 0xa005].includes(tag)) {
        if (type !== 4 || count !== 1) throw new Error();
        pending.push(data.getUint32(at + 8, little));
      }
    }
    pending.push(data.getUint32(offset + 2 + count * 12, little));
  }
  return bytes;
}

async function inflate(bytes: Uint8Array) {
  if (typeof DecompressionStream === "undefined") throw new Error();
  const reader = new Blob([new Uint8Array(bytes)]).stream().pipeThrough(new DecompressionStream("deflate")).getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const item = await reader.read();
      if (item.done) break;
      size += item.value.length;
      if (size > MAX_TEXT) throw new Error();
      chunks.push(item.value);
    }
  } finally { await reader.cancel().catch(() => {}); }
  const result = new Uint8Array(size);
  let at = 0; for (const chunk of chunks) { result.set(chunk, at); at += chunk.length; }
  return result;
}
async function pngText(block: MetadataBlock) {
  const bytes = block.bytes, end = bytes.indexOf(0);
  if (end < 1 || end > 79) throw new Error();
  const key = latin.decode(bytes.subarray(0, end));
  let value: string;
  if (block.encoding === "tEXt") value = latin.decode(bytes.subarray(end + 1));
  else if (block.encoding === "zTXt") {
    if (bytes[end + 1] !== 0) throw new Error();
    value = latin.decode(await inflate(bytes.subarray(end + 2)));
  } else {
    const compressed = bytes[end + 1];
    if (compressed > 1 || bytes[end + 2] !== 0) throw new Error();
    const languageEnd = bytes.indexOf(0, end + 3), translatedEnd = bytes.indexOf(0, languageEnd + 1);
    if (languageEnd < 0 || translatedEnd < 0) throw new Error();
    const body = bytes.subarray(translatedEnd + 1);
    value = decoder.decode(compressed ? await inflate(body) : body);
  }
  return { key, value };
}

export async function inspectImageMetadataDetails(bytes: Uint8Array) {
  const { inspection, blocks } = inspectMetadataBlocks(bytes);
  const details: MetadataDetails = { fields: [], summarized: false };
  let totalText = 0;
  function add(group: string, name: string, value: string) {
    if (details.fields.length >= MAX_FIELDS || totalText >= MAX_TEXT) { details.summarized = true; return; }
    const clean = value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, "").trim();
    if (!clean) return;
    const shortened = clean.slice(0, Math.min(2000, MAX_TEXT - totalText));
    if (shortened.length < clean.length) details.summarized = true;
    totalText += shortened.length;
    if (name.length > 160) details.summarized = true;
    details.fields.push({ group, label: name.slice(0, 160), value: shortened + (shortened.length < clean.length ? "…" : "") });
  }
  function flatten(group: string, value: unknown, prefix = "", depth = 0) {
    if (!value || typeof value !== "object" || depth > 5) return;
    for (const [key, item] of Object.entries(value)) {
      if (internal.has(key) || group === "Photo details (EXIF)" && key === "Orientation" && inspection.orientation !== 1) continue;
      const name = prefix ? `${prefix} / ${label(key)}` : label(key);
      if (item instanceof Uint8Array) { add(group, name, `Binary data (${item.byteLength.toLocaleString("en-US")} bytes)`); details.summarized = true; }
      else if (Array.isArray(item) || ArrayBuffer.isView(item)) {
        const values = Array.from(item as ArrayLike<unknown>);
        if (values.every(v => typeof v === "string" || typeof v === "number")) add(group, name, values.slice(0, 32).map(String).join(", ") + (values.length > 32 ? "…" : ""));
        else flatten(group, values, name, depth + 1);
        if (values.length > 32) details.summarized = true;
      } else if (item && typeof item === "object") flatten(group, item, name, depth + 1);
      else if (["string", "number", "boolean"].includes(typeof item)) add(group, name, String(item));
    }
  }
  for (const block of blocks) {
    if (details.fields.length >= MAX_FIELDS) { details.summarized = true; break; }
    const before = details.fields.length;
    try {
      if (block.bytes.length > MAX_BLOCK) throw new Error();
      if (block.type === "exif") {
        const parsed = await parse(boundedTiff(block.bytes), { tiff: true, ifd1: true, exif: true, gps: true, interop: true, xmp: false, iptc: false, icc: false, jfif: false, ihdr: false, makerNote: true, userComment: true, reviveValues: false, sanitize: false, mergeOutput: false });
        for (const [key, value] of Object.entries(parsed ?? {})) flatten(key === "gps" ? "Location (GPS)" : key === "ifd1" ? "Embedded preview" : "Photo details (EXIF)", value);
      } else if (block.type === "xmp") {
        const parsed = await sidecar(block.bytes, { reviveValues: false }, "xmp");
        flatten("Editing information (XMP)", parsed);
      } else if (block.type === "comment") add("Comments", block.label, text(block.bytes));
      else if (block.type === "png-text") {
        const parsed = await pngText(block);
        if (parsed.key === "XML:com.adobe.xmp") flatten("Editing information (XMP)", await sidecar(new TextEncoder().encode(parsed.value), {}, "xmp"));
        else add("Embedded text", parsed.key, parsed.value);
      } else if (block.type === "png-time" && block.bytes.length === 7) {
        const data = new DataView(block.bytes.buffer, block.bytes.byteOffset, block.bytes.byteLength);
        add("File details", "Modification date (UTC)", `${data.getUint16(0)}-${String(block.bytes[2]).padStart(2, "0")}-${String(block.bytes[3]).padStart(2, "0")} ${[...block.bytes.subarray(4)].map(v => String(v).padStart(2, "0")).join(":")}`);
      } else if (block.type === "iptc") {
        // Use a bounded JPEG wrapper for Photoshop/IPTC segment framing.
        const wrapped = new Uint8Array(block.bytes.length + 8);
        wrapped.set([255, 216, 255, 237, (block.bytes.length + 2) >> 8, (block.bytes.length + 2) & 255]);
        wrapped.set(block.bytes, 6); wrapped.set([255, 217], wrapped.length - 2);
        flatten("Captions and credits (IPTC)", (await parse(wrapped, { tiff: false, xmp: false, icc: false, iptc: true, jfif: false, mergeOutput: false }))?.iptc);
      }
    } catch { /* Cleaning is independent: unreadable display data still gets removed. */ }
    if (details.fields.length === before) {
      add("Other information", block.label, `${block.bytes.length.toLocaleString("en-US")} bytes of embedded data`);
      details.summarized = true;
    }
  }
  const groups = ["Location (GPS)", "Photo details (EXIF)", "Comments", "Embedded text", "Editing information (XMP)", "Captions and credits (IPTC)"];
  const priority = ["Camera make", "Camera model", "Author", "Date taken", "Date digitized", "Date modified", "Editing software", "Description", "Lens make", "Lens model", "Camera serial number", "Lens serial number"];
  const rank = (list: string[], name: string) => { const index = list.indexOf(name); return index < 0 ? list.length : index; };
  details.fields.sort((a, b) => rank(groups, a.group) - rank(groups, b.group) || (a.group === b.group ? rank(priority, a.label) - rank(priority, b.label) : 0));
  return { ...inspection, details };
}
