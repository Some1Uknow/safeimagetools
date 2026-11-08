export const AI_DETECTOR_MODEL_ID = "detectra-v3-vits16-384";
export const AI_DETECTOR_MODEL_REVISION = "d8709d3c39aa69ab862748badce0d4a06e90bf4c";
export const AI_DETECTOR_MODEL_VERSION = `${AI_DETECTOR_MODEL_ID}@${AI_DETECTOR_MODEL_REVISION}`;
export const AI_DETECTOR_MODEL_URL = `/models/${AI_DETECTOR_MODEL_ID}-${AI_DETECTOR_MODEL_REVISION}.onnx`;
export const AI_DETECTOR_MODEL_SOURCE = `https://huggingface.co/Vontra/detectra-v1/resolve/${AI_DETECTOR_MODEL_REVISION}/model.onnx`;
export const AI_DETECTOR_MODEL_SHA256 = "1414b9aafaa01a644ed706224973f09b53a1388282104409862df9893b1b962b";
export const AI_DETECTOR_MODEL_BYTES = 43_684_258;
export const AI_DETECTOR_MAX_BYTES = 25 * 1024 * 1024;
export const AI_DETECTOR_MAX_PIXELS = 24_000_000;
export const AI_DETECTOR_MAX_RESIZED_PIXELS = 16_000_000;
export const AI_DETECTOR_MAX_SIDE = 12_000;
export const AI_DETECTOR_INPUT_SIZE = 384;
export const AI_DETECTOR_RESIZE_EDGE = 440;
export const AI_DETECTOR_CALIBRATION_A = 1.121656;
export const AI_DETECTOR_CALIBRATION_B = 0.506874;

// Ensemble partner model: Thermostatic community-forensics-frontier-detector-2026-08.
// Calibration is the official Hub calibrator.json (slope 1.0, bias -0.7403357915937764,
// raw boundary 1.359375 equivalent to the 0.65 threshold).
export const FRONTIER_MODEL_ID = "frontier-community-forensics-2026-08";
export const FRONTIER_MODEL_REVISION = "16db135220b318d811b207db576d90368980b595";
export const FRONTIER_MODEL_VERSION = `${FRONTIER_MODEL_ID}@${FRONTIER_MODEL_REVISION}`;
export const FRONTIER_MODEL_URL = `/models/${FRONTIER_MODEL_ID}-${FRONTIER_MODEL_REVISION}.onnx`;
export const FRONTIER_MODEL_SOURCE = `https://huggingface.co/Thermostatic/community-forensics-frontier-detector-2026-08/resolve/${FRONTIER_MODEL_REVISION}/community_forensics_frontier_fp16.onnx`;
export const FRONTIER_MODEL_SHA256 = "d75791ba2fa59146025d342cfaafa9ddeab24af117642a94f752ee4c1619375d";
export const FRONTIER_MODEL_BYTES = 43_778_110;
export const FRONTIER_CALIBRATION_A = 1.0;
export const FRONTIER_CALIBRATION_B = -0.7403357915937764;

// Five-region plan (Batch 4D.3 experiment geometry): square regions covering
// 50% of the shorter image side, taken from the original decoded image.
export const AI_DETECTOR_REGION_FRACTION = 0.5;
export const AI_DETECTOR_REGION_ORDER = ["top-left", "top-right", "bottom-left", "bottom-right", "center"] as const;
export type DetectorRegionName = (typeof AI_DETECTOR_REGION_ORDER)[number];
export interface DetectorRegion {
  name: DetectorRegionName;
  left: number;
  top: number;
  size: number;
}
export const AI_DETECTOR_LOW_THRESHOLD = 0.35;
export const AI_DETECTOR_HIGH_THRESHOLD = 0.65;

export type DetectorAssessment = "ai-like" | "real-like" | "inconclusive";
export type DetectorProvider = "webgpu" | "wasm" | "backend";

/**
 * Batch 4D.9: validate a detector-backend JSON payload before trusting it.
 * Returns null for anything malformed so the caller can fall back to the
 * local WASM path. Scores are range-checked but never clamped or altered.
 */
export function parseBackendDetectorResult(value: unknown): DetectorResult | null {
  if (typeof value !== "object" || value === null) return null;
  const raw = value as Record<string, unknown>;
  const number = (key: string) => typeof raw[key] === "number" && Number.isFinite(raw[key] as number) ? (raw[key] as number) : null;
  const probabilityCalibrated = number("probabilityCalibrated");
  const probabilityAi = number("probabilityAi");
  const rawLogit = number("rawLogit");
  const inferenceMs = number("inferenceMs");
  const width = number("width");
  const height = number("height");
  if (probabilityCalibrated === null || probabilityAi === null || rawLogit === null || inferenceMs === null || width === null || height === null) return null;
  if (probabilityAi !== probabilityCalibrated) return null;
  if (!(probabilityAi >= 0 && probabilityAi <= 1)) return null;
  const assessment = assessProbability(probabilityAi);
  if (raw.assessment !== assessment) return null;
  const format = raw.format === "jpeg" || raw.format === "png" || raw.format === "webp" ? raw.format : null;
  if (!format) return null;
  return {
    rawLogit,
    probabilityRaw: number("probabilityRaw") ?? probabilityAi,
    probabilityCalibrated,
    probabilityAi,
    assessment,
    provider: "backend",
    inferenceMs: Math.max(0, Math.round(inferenceMs)),
    width: Math.round(width),
    height: Math.round(height),
    format,
  };
}

export interface DetectorResult {
  rawLogit: number;
  probabilityRaw: number;
  probabilityCalibrated: number;
  probabilityAi: number;
  assessment: DetectorAssessment;
  provider: DetectorProvider;
  inferenceMs: number;
  width: number;
  height: number;
  format: "jpeg" | "png" | "webp";
}

export interface CropPlan {
  width: number;
  height: number;
  left: number;
  top: number;
}

export function getDetectorCropPlan(width: number, height: number): CropPlan {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
    throw new Error("The image dimensions are not valid.");
  }
  const scale = AI_DETECTOR_RESIZE_EDGE / Math.min(width, height);
  const resizedWidth = Math.max(AI_DETECTOR_INPUT_SIZE, Math.round(width * scale));
  const resizedHeight = Math.max(AI_DETECTOR_INPUT_SIZE, Math.round(height * scale));
  return {
    width: resizedWidth,
    height: resizedHeight,
    left: Math.floor((resizedWidth - AI_DETECTOR_INPUT_SIZE) / 2),
    top: Math.floor((resizedHeight - AI_DETECTOR_INPUT_SIZE) / 2),
  };
}

export function getDetectorFiveRegionPlan(width: number, height: number): DetectorRegion[] {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
    throw new Error("The image dimensions are not valid.");
  }
  const size = Math.max(1, Math.round(Math.min(width, height) * AI_DETECTOR_REGION_FRACTION));
  const maxLeft = Math.max(0, width - size);
  const maxTop = Math.max(0, height - size);
  const positions: Record<DetectorRegionName, { left: number; top: number }> = {
    "top-left": { left: 0, top: 0 },
    "top-right": { left: maxLeft, top: 0 },
    "bottom-left": { left: 0, top: maxTop },
    "bottom-right": { left: maxLeft, top: maxTop },
    center: { left: Math.round(maxLeft / 2), top: Math.round(maxTop / 2) },
  };
  return AI_DETECTOR_REGION_ORDER.map(name => ({ name, ...positions[name], size }));
}

/**
 * Three-region plan (Batch 4D.7): the top-left/bottom-right diagonal plus the
 * center from the five-region grid. Measured identical to the five-region mean
 * on every evaluation set (exploratory 36, genuine 125, strict 85, holdout 50)
 * with 33% less inference work.
 */
export function getDetectorThreeRegionPlan(width: number, height: number): DetectorRegion[] {
  return getDetectorFiveRegionPlan(width, height).filter(region => region.name !== "top-right" && region.name !== "bottom-left");
}

export function rgbPixelsToTensorData(
  pixels: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
): Float32Array {
  if (pixels.length !== width * height * 4 && pixels.length !== width * height * 3) {
    throw new Error("The decoded image pixels are incomplete.");
  }
  const channels = pixels.length / (width * height);
  const output = new Float32Array(width * height * 3);
  const means = [0.485, 0.456, 0.406];
  const stds = [0.229, 0.224, 0.225];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const source = (y * width + x) * channels;
      const target = y * width + x;
      output[target] = (pixels[source] / 255 - means[0]) / stds[0];
      output[width * height + target] = (pixels[source + 1] / 255 - means[1]) / stds[1];
      output[2 * width * height + target] = (pixels[source + 2] / 255 - means[2]) / stds[2];
    }
  }
  return output;
}

export function sigmoid(logit: number): number {
  return 1 / (1 + Math.exp(-logit));
}

export function logitOf(probability: number): number {
  return Math.log(probability / (1 - probability));
}

export function calibrateProbability(logit: number): number {
  return sigmoid(AI_DETECTOR_CALIBRATION_A * logit + AI_DETECTOR_CALIBRATION_B);
}

export function calibrateFrontierProbability(logit: number): number {
  return sigmoid(FRONTIER_CALIBRATION_A * logit + FRONTIER_CALIBRATION_B);
}

/**
 * Ensemble fusion (Batch 4D.5): arithmetic mean of the Detectra five-region
 * calibrated probability and the Frontier center-crop calibrated probability.
 * Assessment reuses the existing 0.35/0.65 bands. Measured on the 36-image
 * local AI set and the 125-image genuine control set: AI recall 30.6% -> 66.7%
 * with 0 confident false negatives (was 25), genuine FPR 13.6% -> 9.6%.
 */
export function fuseEnsembleProbability(detectraProbability: number, frontierProbability: number): number {
  return (detectraProbability + frontierProbability) / 2;
}

export function assessProbability(probabilityAi: number): DetectorAssessment {
  if (probabilityAi >= AI_DETECTOR_HIGH_THRESHOLD) return "ai-like";
  if (probabilityAi <= AI_DETECTOR_LOW_THRESHOLD) return "real-like";
  return "inconclusive";
}

export function validateDetectorDimensions(bytes: number, width: number, height: number): string | null {
  if (bytes > AI_DETECTOR_MAX_BYTES) return "This image is larger than the 25 MB browser safety limit.";
  if (width > AI_DETECTOR_MAX_SIDE || height > AI_DETECTOR_MAX_SIDE) {
    return "This image exceeds the 12,000-pixel edge limit for browser processing.";
  }
  if (width * height > AI_DETECTOR_MAX_PIXELS) {
    return "This image exceeds the 24-megapixel browser safety limit.";
  }
  const cropPlan = getDetectorCropPlan(width, height);
  if (cropPlan.width * cropPlan.height > AI_DETECTOR_MAX_RESIZED_PIXELS) {
    return "This image has an aspect ratio too extreme for safe browser processing.";
  }
  return null;
}
