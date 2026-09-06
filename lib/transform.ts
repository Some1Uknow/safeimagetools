export type TransformMode = "rotate" | "flip";
export type OutputFormat = "png" | "jpeg" | "webp";

export interface TransformState {
  rotation: number;
  flipX: boolean;
  flipY: boolean;
}

export function normalizeRotation(rotation: number): 0 | 90 | 180 | 270 {
  const normalized = ((rotation % 360) + 360) % 360;
  if (normalized === 90 || normalized === 180 || normalized === 270) return normalized;
  return 0;
}

export function isQuarterTurn(rotation: number) {
  const normalized = normalizeRotation(rotation);
  return normalized === 90 || normalized === 270;
}

export function getTransformedDimensions(width: number, height: number, rotation: number) {
  return isQuarterTurn(rotation)
    ? { width: height, height: width }
    : { width, height };
}

export function hasTransform(state: TransformState) {
  return normalizeRotation(state.rotation) !== 0 || state.flipX || state.flipY;
}

export function getTransformSuffix(mode: TransformMode) {
  return mode === "flip" ? "flipped" : "rotated";
}

export function getBaseName(filename: string) {
  const base = filename.replace(/\.[^.]+$/, "").trim();
  return base || "image";
}

export function getOutputFilename(filename: string, mode: TransformMode, format: OutputFormat) {
  const extension = format === "jpeg" ? "jpg" : format;
  return `${getBaseName(filename)}-${getTransformSuffix(mode)}.${extension}`;
}

export function getDefaultOutputFormat(file: Pick<File, "name" | "type">): OutputFormat {
  if (file.type === "image/png" || /\.png$/i.test(file.name)) return "png";
  if (file.type === "image/webp" || /\.webp$/i.test(file.name)) return "webp";
  if (file.type === "image/jpeg" || /\.jpe?g$/i.test(file.name)) return "jpeg";
  return "png";
}
