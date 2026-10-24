export const MAX_HEIC_BYTES = 20 * 1024 * 1024;
export const MAX_HEIC_PIXELS = 24_000_000;
export const MAX_HEIC_EDGE = 8192;
export const HEIC_HEADER_INSPECTION_BYTES = 4096;

export type BrowserReportedMimeType =
  | "image/heic"
  | "image/heif"
  | "image/heic-sequence"
  | "image/heif-sequence"
  | "image/jpeg"
  | "image/png"
  | "image/webp"
  | "image/avif"
  | "empty"
  | "other";

export type NormalizedImageExtension = "heic" | "heif" | "jpg" | "jpeg" | "png" | "webp" | "avif" | "none" | "other";
export type HeifContainerBrand = "heic" | "heix" | "hevc" | "hevx" | "mif1" | "msf1" | "avif" | "avis" | "other" | "unreadable";
export type HeicValidationStage =
  | "file_selected"
  | "file_size"
  | "container_signature"
  | "decode"
  | "decode_complete"
  | "dimensions"
  | "jpeg_encode"
  | "complete"
  | "download"
  | "cancelled";
export type NormalizedHeicErrorCode =
  | "none"
  | "empty_file"
  | "file_too_large"
  | "unsupported_container"
  | "unsupported_format"
  | "header_read_failed"
  | "invalid_dimensions"
  | "image_too_large"
  | "worker_decode_failed"
  | "jpeg_encode_failed"
  | "output_encode_failed"
  | "browser_decode_failed"
  | "cancelled"
  | "unknown";

export interface HeicDiagnosticProperties {
  browser_reported_mime_type: BrowserReportedMimeType;
  normalized_extension: NormalizedImageExtension;
  heif_container_brand: HeifContainerBrand;
  validation_stage: HeicValidationStage;
  normalized_error_code: NormalizedHeicErrorCode;
  decoder_path?: "native_browser" | "libheif_worker" | "unavailable";
  conversion_outcome?: "in_progress" | "success" | "failure" | "cancelled";
}

export interface HeicFileInspection {
  valid: boolean;
  diagnostics: HeicDiagnosticProperties;
  error_message?: string;
}

export type HeicFileInput = Pick<File, "name" | "type" | "size"> & {
  slice(start?: number, end?: number): Pick<Blob, "arrayBuffer">;
};

const KNOWN_HEIF_BRANDS = new Set(["heic", "heix", "hevc", "hevx", "mif1", "msf1"]);
const SPECIFIC_HEIF_BRANDS = new Set(["heic", "heix", "hevc", "hevx"]);
const KNOWN_MIME_TYPES = new Set<BrowserReportedMimeType>([
  "image/heic",
  "image/heif",
  "image/heic-sequence",
  "image/heif-sequence",
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
]);

function parseFtypBrands(bytes: Uint8Array): { validFtyp: boolean; declaredSize: number; brands: string[] } {
  if (bytes.length < 16) return { validFtyp: false, declaredSize: 0, brands: [] };
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const declaredSize = view.getUint32(0);
  if (declaredSize < 16 || new TextDecoder().decode(bytes.subarray(4, 8)) !== "ftyp") {
    return { validFtyp: false, declaredSize, brands: [] };
  }

  // A file inspection intentionally reads only a small prefix. The ftyp box's
  // declared size may be larger than that prefix; brands already present in the
  // prefix remain valid evidence and should not be rejected for that reason.
  const inspectedEnd = Math.min(declaredSize, bytes.length);
  const brands: string[] = [];
  for (let offset = 8; offset + 4 <= inspectedEnd; offset += 4) {
    if (offset !== 12) brands.push(new TextDecoder().decode(bytes.subarray(offset, offset + 4)));
  }
  return { validFtyp: true, declaredSize, brands };
}

export function normalizeBrowserReportedMimeType(value: string): BrowserReportedMimeType {
  const normalized = value.trim().toLowerCase().split(";")[0] as BrowserReportedMimeType | "";
  if (!normalized) return "empty";
  return KNOWN_MIME_TYPES.has(normalized as BrowserReportedMimeType)
    ? (normalized as BrowserReportedMimeType)
    : "other";
}

export function normalizeImageExtension(fileName: string): NormalizedImageExtension {
  const dotIndex = fileName.lastIndexOf(".");
  if (dotIndex <= 0 || dotIndex === fileName.length - 1) return "none";
  const extension = fileName.slice(dotIndex + 1).trim().toLowerCase();
  if (!/^[a-z0-9]{1,16}$/.test(extension)) return "other";
  if (["heic", "heif", "jpg", "jpeg", "png", "webp", "avif"].includes(extension)) {
    return extension as NormalizedImageExtension;
  }
  return "other";
}

export function getHeifContainerBrand(bytes: Uint8Array): HeifContainerBrand {
  const { validFtyp, brands } = parseFtypBrands(bytes);
  if (!validFtyp) return "unreadable";
  if (brands.includes("avif")) return "avif";
  if (brands.includes("avis")) return "avis";
  const specific = brands.find((brand) => SPECIFIC_HEIF_BRANDS.has(brand));
  if (specific) return specific as HeifContainerBrand;
  const generic = brands.find((brand) => brand === "mif1" || brand === "msf1");
  return generic ? (generic as HeifContainerBrand) : "other";
}

export function validateHeicDimensions(width: number, height: number) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
    throw new Error("This photo has no usable dimensions.");
  }
  if (width > MAX_HEIC_EDGE || height > MAX_HEIC_EDGE || width * height > MAX_HEIC_PIXELS) {
    throw new Error("This photo is too large to convert here. Export it as JPG from your Photos app instead.");
  }
}

export function hasHeicHeader(bytes: Uint8Array, fileSize = bytes.length) {
  const { validFtyp, declaredSize, brands } = parseFtypBrands(bytes);
  if (!validFtyp || declaredSize > fileSize || brands.some((brand) => brand === "avif" || brand === "avis")) return false;
  return brands.some((brand) => KNOWN_HEIF_BRANDS.has(brand));
}

export async function inspectHeicFile(file: HeicFileInput): Promise<HeicFileInspection> {
  const diagnostics: HeicDiagnosticProperties = {
    browser_reported_mime_type: normalizeBrowserReportedMimeType(file.type),
    normalized_extension: normalizeImageExtension(file.name),
    heif_container_brand: "unreadable",
    validation_stage: "file_selected",
    normalized_error_code: "none",
  };

  if (!file.size) {
    return {
      valid: false,
      diagnostics: { ...diagnostics, validation_stage: "file_size", normalized_error_code: "empty_file" },
      error_message: "Choose a HEIC photo under 20 MB.",
    };
  }
  if (file.size > MAX_HEIC_BYTES) {
    return {
      valid: false,
      diagnostics: { ...diagnostics, validation_stage: "file_size", normalized_error_code: "file_too_large" },
      error_message: "Choose a HEIC photo under 20 MB.",
    };
  }

  let header: Uint8Array;
  try {
    header = new Uint8Array(await file.slice(0, Math.min(file.size, HEIC_HEADER_INSPECTION_BYTES)).arrayBuffer());
  } catch {
    return {
      valid: false,
      diagnostics: { ...diagnostics, validation_stage: "container_signature", normalized_error_code: "header_read_failed" },
      error_message: "This HEIC photo could not be read. Try another photo.",
    };
  }

  const heifContainerBrand = getHeifContainerBrand(header);
  const validatedDiagnostics = { ...diagnostics, heif_container_brand: heifContainerBrand };
  if (!hasHeicHeader(header, file.size)) {
    return {
      valid: false,
      diagnostics: { ...validatedDiagnostics, validation_stage: "container_signature", normalized_error_code: "unsupported_container" },
      error_message: "Choose a HEIC or HEIF photo. Renaming another file won't convert it.",
    };
  }

  return {
    valid: true,
    diagnostics: { ...validatedDiagnostics, validation_stage: "container_signature" },
  };
}

export class HeicDiagnosticError extends Error {
  readonly diagnostics: HeicDiagnosticProperties;

  constructor(message: string, diagnostics: HeicDiagnosticProperties) {
    super(message);
    this.name = "HeicDiagnosticError";
    this.diagnostics = diagnostics;
  }
}

export function categorizeHeicFailure(error: unknown, exporting = false) {
  const code = error instanceof HeicDiagnosticError ? error.diagnostics.normalized_error_code : undefined;
  if (code === "unsupported_container") return "unsupported_format" as const;
  if (["empty_file", "file_too_large", "invalid_dimensions", "image_too_large"].includes(code ?? "")) return "invalid_image" as const;
  if (code === "jpeg_encode_failed") return "encoding_failure" as const;
  if (code === "worker_decode_failed") return "image_decode_error" as const;

  const message = error instanceof Error ? error.message : "";
  if (exporting || /could not create the JPG/i.test(message)) return "encoding_failure" as const;
  if (/HEIC or HEIF|Renaming another file/i.test(message)) return "unsupported_format" as const;
  if (/under 20 MB/i.test(message)) return "invalid_image" as const;
  if (/too large to convert|no usable dimensions/i.test(message)) return "invalid_image" as const;
  return "image_decode_error" as const;
}
