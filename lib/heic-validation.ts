export const MAX_HEIC_BYTES = 20 * 1024 * 1024;
export const MAX_HEIC_PIXELS = 24_000_000;
export const MAX_HEIC_EDGE = 8192;

export function validateHeicDimensions(width: number, height: number) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
    throw new Error("This photo has no usable dimensions.");
  }
  if (width > MAX_HEIC_EDGE || height > MAX_HEIC_EDGE || width * height > MAX_HEIC_PIXELS) {
    throw new Error("This photo is too large to convert here. Export it as JPG from your Photos app instead.");
  }
}

export function hasHeicHeader(bytes: Uint8Array) {
  if (bytes.length < 16) return false;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const size = view.getUint32(0);
  if (size < 16 || size > bytes.length || new TextDecoder().decode(bytes.subarray(4, 8)) !== "ftyp") return false;
  const brands: string[] = [];
  for (let offset = 8; offset + 4 <= size; offset += 4) {
    if (offset !== 12) brands.push(new TextDecoder().decode(bytes.subarray(offset, offset + 4)));
  }
  if (brands.some(brand => brand === "avif" || brand === "avis")) return false;
  return brands.some(brand => ["heic", "heix", "hevc", "hevx", "mif1", "msf1"].includes(brand));
}

export function categorizeHeicFailure(error: unknown, exporting = false) {
  const message = error instanceof Error ? error.message : "";
  if (exporting || /could not create the JPG/i.test(message)) return "encoding_failure" as const;
  if (/HEIC or HEIF|Renaming another file/i.test(message)) return "unsupported_format" as const;
  if (/under 20 MB/i.test(message)) return "invalid_image" as const;
  if (/too large to convert|no usable dimensions/i.test(message)) return "invalid_image" as const;
  return "image_decode_error" as const;
}
