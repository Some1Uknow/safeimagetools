import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ort from "onnxruntime-node";
import sharp from "sharp";
import { blurRadiusForStrength, IMAGE_LIMITS, previewDimensions } from "../api/_lib/image-config.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
export const IMAGE_MODEL_REVISION = "Heliosoph/u2net-onnx@7fc34de";
export const IMAGE_MODEL_SHA256 = "309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8";
const modelPath = process.env.PREMIUM_MODEL_PATH ?? path.join(here, "models/u2netp.onnx");
const expectedMime = { jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };
const means = [0.485, 0.456, 0.406];
const stds = [0.229, 0.224, 0.225];
const MODEL_EDGE = 320;

sharp.concurrency(1);
process.env.ORT_NUM_THREADS = "1";

export class ImageProcessingError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

async function checksumFile(filePath) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(filePath)) hash.update(chunk);
  return hash.digest("hex");
}

function floatInput(rgb) {
  const area = MODEL_EDGE * MODEL_EDGE;
  const values = new Float32Array(area * 3);
  for (let pixel = 0; pixel < area; pixel += 1) {
    for (let channel = 0; channel < 3; channel += 1) {
      values[channel * area + pixel] = (rgb[pixel * 3 + channel] / 255 - means[channel]) / stds[channel];
    }
  }
  return new ort.Tensor("float32", values, [1, 3, MODEL_EDGE, MODEL_EDGE]);
}

async function prepareCanonical(input, declaredContentType) {
  let metadata;
  try {
    metadata = await sharp(input, { animated: true, limitInputPixels: IMAGE_LIMITS.decodedPixels + 1, failOn: "error" }).metadata();
  } catch {
    throw new ImageProcessingError("invalid_image");
  }
  const actualMime = expectedMime[metadata.format];
  if (!actualMime || actualMime !== declaredContentType) throw new ImageProcessingError("unsupported_file");
  if ((metadata.pages ?? 1) > 1) throw new ImageProcessingError("animated_image");
  if (!metadata.width || !metadata.height || metadata.width * metadata.height > IMAGE_LIMITS.decodedPixels || Math.max(metadata.width, metadata.height) > IMAGE_LIMITS.maxEdge) {
    throw new ImageProcessingError("image_too_large");
  }
  try {
    const normalized = await sharp(input, { limitInputPixels: IMAGE_LIMITS.decodedPixels, failOn: "error" })
      .rotate()
      .flatten({ background: { r: 255, g: 255, b: 255 } })
      .png({ compressionLevel: 6, adaptiveFiltering: true })
      .toBuffer({ resolveWithObject: true });
    if (!normalized.info.width || !normalized.info.height || normalized.info.width * normalized.info.height > IMAGE_LIMITS.decodedPixels) {
      throw new ImageProcessingError("image_too_large");
    }
    const statistics = await sharp(normalized.data).stats();
    if (statistics.channels.slice(0, 3).every((channel) => channel.stdev < 2)) {
      throw new ImageProcessingError("no_clear_subject");
    }
    return { bytes: normalized.data, width: normalized.info.width, height: normalized.info.height, mime: actualMime };
  } catch (error) {
    if (error instanceof ImageProcessingError) throw error;
    throw new ImageProcessingError("invalid_image");
  }
}

async function toModelInput(canonical) {
  const { data } = await sharp(canonical)
    .resize(MODEL_EDGE, MODEL_EDGE, { fit: "fill", kernel: sharp.kernel.linear })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return floatInput(data);
}

function normalizeSaliency(values) {
  let min = Infinity;
  let max = -Infinity;
  for (let index = 0; index < values.length; index += 1) {
    const value = values[index];
    if (!Number.isFinite(value)) continue;
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  const span = max - min;
  if (!Number.isFinite(span) || span < 1e-8) throw new ImageProcessingError("no_clear_subject");
  const output = Buffer.allocUnsafe(values.length);
  for (let index = 0; index < values.length; index += 1) {
    const normalized = Number.isFinite(values[index]) ? (values[index] - min) / span : 0;
    output[index] = Math.max(0, Math.min(255, Math.round(normalized * 255)));
  }
  let foreground = 0;
  for (const value of output) if (value >= 16) foreground += 1;
  const fraction = foreground / output.length;
  if (fraction < 0.001 || fraction > 0.995) throw new ImageProcessingError("no_clear_subject");
  return output;
}

async function inferMask(canonical, session) {
  const input = await toModelInput(canonical);
  const outputs = await session.run({ [session.inputNames[0]]: input });
  const logits = outputs[session.outputNames[0]];
  if (!logits || logits.data.length !== MODEL_EDGE * MODEL_EDGE) throw new ImageProcessingError("model_output_invalid");
  return normalizeSaliency(logits.data);
}

async function blurWithScaledRadius(source, radius) {
  if (!radius) return source;
  const passes = Math.max(1, Math.ceil((radius / 90) ** 2));
  const sigma = Math.min(90, radius / Math.sqrt(passes));
  let image = source;
  for (let pass = 0; pass < passes; pass += 1) {
    image = await sharp(image).blur(sigma).png({ compressionLevel: 6 }).toBuffer();
  }
  return image;
}

async function composeOutput(source, maskRaw, width, height, action, strength = 0) {
  if (action === "remove-background") {
    return sharp(source).joinChannel(maskRaw, { raw: { width, height, channels: 1 } }).png({ compressionLevel: 6 }).toBuffer();
  }
  const radius = blurRadiusForStrength(strength, width, height);
  const blurred = await blurWithScaledRadius(source, radius);
  const subject = await sharp(source).joinChannel(maskRaw, { raw: { width, height, channels: 1 } }).png({ compressionLevel: 6 }).toBuffer();
  return sharp(blurred).composite([{ input: subject }]).png({ compressionLevel: 6 }).toBuffer();
}

export async function createNativeImageProcessor() {
  const modelInfo = await stat(modelPath).catch(() => null);
  if (!modelInfo?.isFile() || modelInfo.size <= 0) throw new Error("image_model_missing");
  const digest = await checksumFile(modelPath);
  if (digest !== IMAGE_MODEL_SHA256) throw new Error("image_model_checksum_mismatch");
  const session = await ort.InferenceSession.create(modelPath, {
    executionProviders: ["cpu"],
    intraOpNumThreads: 1,
    interOpNumThreads: 1,
    executionMode: "sequential",
    graphOptimizationLevel: "all",
    enableMemPattern: true,
    enableCpuMemArena: true,
  });
  if (!session.inputNames.includes("input.1") || session.outputNames.length !== 7) {
    await session.release();
    throw new Error("image_model_contract_mismatch");
  }
  const warmup = await session.run({ [session.inputNames[0]]: new ort.Tensor("float32", new Float32Array(3 * MODEL_EDGE * MODEL_EDGE), [1, 3, MODEL_EDGE, MODEL_EDGE]) });
  if (!warmup[session.outputNames[0]] || warmup[session.outputNames[0]].data.length !== MODEL_EDGE * MODEL_EDGE) {
    await session.release();
    throw new Error("image_model_warmup_failed");
  }

  return {
    model: { revision: IMAGE_MODEL_REVISION, sha256: digest, bytes: modelInfo.size, inputEdge: MODEL_EDGE },
    async process(input, contentType, action, { storePreview = true } = {}) {
      const startedAt = process.hrtime.bigint();
      const normalized = await prepareCanonical(input, contentType);
      const modelMask = await inferMask(normalized.bytes, session);
      const modelMaskPng = await sharp(modelMask, { raw: { width: MODEL_EDGE, height: MODEL_EDGE, channels: 1 } })
        .greyscale()
        .png({ compressionLevel: 6 })
        .toBuffer();
      const fullMask = await sharp(modelMaskPng)
        .greyscale()
        .resize(normalized.width, normalized.height, { fit: "fill", kernel: sharp.kernel.lanczos3 })
        .greyscale()
        .png({ compressionLevel: 6 })
        .toBuffer();
      const preview = previewDimensions(normalized.width, normalized.height);
      let previewSource = null;
      let previewMask = null;
      let previewOutput = null;
      if (storePreview) {
        previewSource = await sharp(normalized.bytes).resize(preview.width, preview.height, { fit: "fill", kernel: sharp.kernel.lanczos3 }).png({ compressionLevel: 6 }).toBuffer();
        const previewMaskRaw = await sharp(modelMaskPng)
          .greyscale()
          .resize(preview.width, preview.height, { fit: "fill", kernel: sharp.kernel.lanczos3 })
          .greyscale()
          .raw()
          .toBuffer();
        previewMask = await sharp(previewMaskRaw, { raw: { width: preview.width, height: preview.height, channels: 1 } }).png({ compressionLevel: 6 }).toBuffer();
        previewOutput = action === "remove-background"
          ? await composeOutput(previewSource, previewMaskRaw, preview.width, preview.height, action)
          : await composeOutput(previewSource, previewMaskRaw, preview.width, preview.height, action, IMAGE_LIMITS.defaultBlurStrength);
      }
      const cpuSeconds = Number(process.hrtime.bigint() - startedAt) / 1e9;
      return {
        canonical: normalized.bytes,
        fullMask,
        previewSource,
        previewMask,
        previewOutput,
        width: normalized.width,
        height: normalized.height,
        previewWidth: preview.width,
        previewHeight: preview.height,
        cpuSeconds,
        inputBytes: input.byteLength,
        outputBytes: normalized.bytes.byteLength + fullMask.byteLength + (previewSource?.byteLength ?? 0) + (previewMask?.byteLength ?? 0) + (previewOutput?.byteLength ?? 0),
      };
    },
    async render(canonical, fullMaskBuffer, width, height, action, strength) {
      const maskRaw = await sharp(fullMaskBuffer).greyscale().raw().toBuffer();
      const output = await composeOutput(canonical, maskRaw, width, height, action, strength);
      return { output, cpuSeconds: 0 };
    },
    async release() {
      await session.release();
    },
  };
}

export async function readLocalModelFile() {
  return readFile(modelPath);
}
