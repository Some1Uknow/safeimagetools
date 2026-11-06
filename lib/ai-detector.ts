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
export const AI_DETECTOR_LOW_THRESHOLD = 0.35;
export const AI_DETECTOR_HIGH_THRESHOLD = 0.65;

export type DetectorAssessment = "ai-like" | "real-like" | "inconclusive";
export type DetectorProvider = "webgpu" | "wasm";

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

export function calibrateProbability(logit: number): number {
  return sigmoid(AI_DETECTOR_CALIBRATION_A * logit + AI_DETECTOR_CALIBRATION_B);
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
