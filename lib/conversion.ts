import type { ExportFormat } from "./types";

export type ConversionFormat = ExportFormat;
export type ConversionInputFormat = ConversionFormat | "heic";

export interface ConversionConfig {
  inputFormat?: ConversionInputFormat;
  outputFormat?: ConversionFormat;
}

export const CONVERSION_FORMATS = ["png", "jpeg", "webp"] as const satisfies readonly ConversionFormat[];

const formatLabels: Record<ConversionFormat, string> = {
  png: "PNG",
  jpeg: "JPG",
  webp: "WebP",
};

const formatMimes: Record<ConversionFormat, string> = {
  png: "image/png",
  jpeg: "image/jpeg",
  webp: "image/webp",
};

const formatExtensions: Record<ConversionFormat, readonly string[]> = {
  png: ["png"],
  jpeg: ["jpg", "jpeg"],
  webp: ["webp"],
};

export function getConversionLabel(format: ConversionInputFormat): string {
  return format === "heic" ? "HEIC" : formatLabels[format];
}

export function getConversionMimeType(format: ConversionFormat): string {
  return formatMimes[format];
}

export function getConversionExtension(format: ConversionFormat): string {
  return format === "jpeg" ? "jpg" : format;
}

export function getConversionFormat(file: Pick<File, "name" | "type">): ConversionFormat | null {
  const mime = file.type.toLowerCase();
  const mimeMatch = CONVERSION_FORMATS.find((format) => mime === getConversionMimeType(format));
  if (mimeMatch) return mimeMatch;

  const extension = file.name.split(".").pop()?.toLowerCase();
  if (!extension) return null;

  return (
    CONVERSION_FORMATS.find((format) => formatExtensions[format].includes(extension)) ?? null
  );
}

export function getConversionAccept(inputFormat?: ConversionInputFormat): string {
  if (inputFormat === "heic") return ".heic,.heif,image/heic,image/heif";
  const formats = inputFormat ? [inputFormat] : [...CONVERSION_FORMATS];
  return formats
    .flatMap((format) => [getConversionMimeType(format), ...formatExtensions[format].map((extension) => `.${extension}`)])
    .join(",");
}

export function getDefaultOutputFormat(inputFormat: ConversionFormat): ConversionFormat {
  if (inputFormat === "jpeg") return "png";
  if (inputFormat === "png") return "webp";
  return "jpeg";
}

export function isLossyConversionFormat(format: ConversionFormat): boolean {
  return format === "jpeg" || format === "webp";
}

export function needsConversionBackground(
  inputFormat: ConversionInputFormat,
  outputFormat: ConversionFormat,
): boolean {
  return inputFormat !== "jpeg" && outputFormat === "jpeg";
}

export function getConversionFilename(filename: string, outputFormat: ConversionFormat): string {
  const base = filename.replace(/\.[^.]+$/, "").trim() || "image";
  return `${base}-converted.${getConversionExtension(outputFormat)}`;
}
