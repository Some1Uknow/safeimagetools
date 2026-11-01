import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { resolve, dirname, isAbsolute, relative } from "node:path";
import process from "node:process";
import sharp from "sharp";
import * as ort from "onnxruntime-node";
import {
  AI_DETECTOR_CALIBRATION_A,
  AI_DETECTOR_CALIBRATION_B,
  AI_DETECTOR_HIGH_THRESHOLD,
  AI_DETECTOR_INPUT_SIZE,
  AI_DETECTOR_MODEL_BYTES,
  AI_DETECTOR_MODEL_SHA256,
  AI_DETECTOR_MODEL_VERSION,
  AI_DETECTOR_LOW_THRESHOLD,
  assessProbability,
  getDetectorCropPlan,
  rgbPixelsToTensorData,
  sigmoid,
} from "../lib/ai-detector.ts";

const VARIANTS = ["center", "global", "multi-crop"];
const usage = "Usage: pnpm benchmark:ai-detector -- --manifest <manifest.json> --model <model.onnx> --output <results.json>";

function argument(name, fallback) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : fallback;
}

function requireArgument(name) {
  const value = argument(name);
  if (!value) throw new Error(`${usage}\nMissing ${name}.`);
  return value;
}

function hash(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function parseManifest(value, manifestPath) {
  const parsed = JSON.parse(value);
  const entries = Array.isArray(parsed) ? parsed : parsed.images;
  if (!Array.isArray(entries) || entries.length === 0) throw new Error("The manifest must contain a non-empty images array.");
  const base = dirname(manifestPath);
  return entries.map((entry, index) => {
    for (const field of ["filename", "source", "provenance", "license", "originalImageGroup", "label"]) {
      if (typeof entry[field] !== "string" || !entry[field].trim()) throw new Error(`Manifest entry ${index + 1} is missing ${field}.`);
    }
    if (entry.label !== "ai" && entry.label !== "real") throw new Error(`Manifest entry ${index + 1} label must be ai or real.`);
    return {
      ...entry,
      path: isAbsolute(entry.filename) ? entry.filename : resolve(base, entry.filename),
      generator: typeof entry.generator === "string" && entry.generator.trim() ? entry.generator : "unknown",
    };
  });
}

function resizeBilinear(source, sourceWidth, sourceHeight, targetWidth, targetHeight) {
  const output = new Uint8Array(targetWidth * targetHeight * 3);
  const xScale = sourceWidth / targetWidth;
  const yScale = sourceHeight / targetHeight;
  for (let y = 0; y < targetHeight; y++) {
    const sourceY = (y + 0.5) * yScale - 0.5;
    const y0 = Math.max(0, Math.floor(sourceY));
    const y1 = Math.min(sourceHeight - 1, y0 + 1);
    const fy = Math.max(0, Math.min(1, sourceY - y0));
    for (let x = 0; x < targetWidth; x++) {
      const sourceX = (x + 0.5) * xScale - 0.5;
      const x0 = Math.max(0, Math.floor(sourceX));
      const x1 = Math.min(sourceWidth - 1, x0 + 1);
      const fx = Math.max(0, Math.min(1, sourceX - x0));
      const target = (y * targetWidth + x) * 3;
      for (let channel = 0; channel < 3; channel++) {
        const topLeft = source[(y0 * sourceWidth + x0) * 3 + channel];
        const topRight = source[(y0 * sourceWidth + x1) * 3 + channel];
        const bottomLeft = source[(y1 * sourceWidth + x0) * 3 + channel];
        const bottomRight = source[(y1 * sourceWidth + x1) * 3 + channel];
        const top = topLeft + (topRight - topLeft) * fx;
        const bottom = bottomLeft + (bottomRight - bottomLeft) * fx;
        output[target + channel] = Math.round(top + (bottom - top) * fy);
      }
    }
  }
  return output;
}

function cropAndResize(source, sourceWidth, sourceHeight, left, top, size) {
  const output = new Uint8Array(AI_DETECTOR_INPUT_SIZE * AI_DETECTOR_INPUT_SIZE * 3);
  const scale = size / AI_DETECTOR_INPUT_SIZE;
  for (let y = 0; y < AI_DETECTOR_INPUT_SIZE; y++) {
    const sourceY = top + (y + 0.5) * scale - 0.5;
    const y0 = Math.max(0, Math.floor(sourceY));
    const y1 = Math.min(sourceHeight - 1, y0 + 1);
    const fy = Math.max(0, Math.min(1, sourceY - y0));
    for (let x = 0; x < AI_DETECTOR_INPUT_SIZE; x++) {
      const sourceX = left + (x + 0.5) * scale - 0.5;
      const x0 = Math.max(0, Math.floor(sourceX));
      const x1 = Math.min(sourceWidth - 1, x0 + 1);
      const fx = Math.max(0, Math.min(1, sourceX - x0));
      const targetOffset = (y * AI_DETECTOR_INPUT_SIZE + x) * 3;
      for (let channel = 0; channel < 3; channel++) {
        const topLeft = source[(y0 * sourceWidth + x0) * 3 + channel];
        const topRight = source[(y0 * sourceWidth + x1) * 3 + channel];
        const bottomLeft = source[(y1 * sourceWidth + x0) * 3 + channel];
        const bottomRight = source[(y1 * sourceWidth + x1) * 3 + channel];
        const topValue = topLeft + (topRight - topLeft) * fx;
        const bottomValue = bottomLeft + (bottomRight - bottomLeft) * fx;
        output[targetOffset + channel] = Math.round(topValue + (bottomValue - topValue) * fy);
      }
    }
  }
  return output;
}

function tensorForVariant(decoded, variant) {
  const { data, info } = decoded;
  if (variant === "global") {
    const resized = resizeBilinear(data, info.width, info.height, AI_DETECTOR_INPUT_SIZE, AI_DETECTOR_INPUT_SIZE);
    return rgbPixelsToTensorData(resized, AI_DETECTOR_INPUT_SIZE, AI_DETECTOR_INPUT_SIZE);
  }
  const plan = getDetectorCropPlan(info.width, info.height);
  const resized = resizeBilinear(data, info.width, info.height, plan.width, plan.height);
  if (variant === "center") {
    const crop = cropAndResize(resized, plan.width, plan.height, plan.left, plan.top, AI_DETECTOR_INPUT_SIZE);
    return rgbPixelsToTensorData(crop, AI_DETECTOR_INPUT_SIZE, AI_DETECTOR_INPUT_SIZE);
  }
  const side = Math.max(1, Math.round(Math.min(info.width, info.height) * 0.5));
  const maxLeft = Math.max(0, info.width - side);
  const maxTop = Math.max(0, info.height - side);
  const regions = [
    [0, 0],
    [maxLeft, 0],
    [0, maxTop],
    [maxLeft, maxTop],
    [Math.round(maxLeft / 2), Math.round(maxTop / 2)],
  ];
  return regions.map(([left, top]) => {
    const crop = cropAndResize(data, info.width, info.height, left, top, side);
    return rgbPixelsToTensorData(crop, AI_DETECTOR_INPUT_SIZE, AI_DETECTOR_INPUT_SIZE);
  });
}

function resultFromLogit(logit) {
  const probabilityRaw = sigmoid(logit);
  const probabilityCalibrated = sigmoid(AI_DETECTOR_CALIBRATION_A * logit + AI_DETECTOR_CALIBRATION_B);
  return {
    rawLogit: logit,
    probabilityRaw,
    probabilityCalibrated,
    assessment: assessProbability(probabilityCalibrated),
  };
}

async function decodeImage(path) {
  const { data, info } = await sharp(path).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, info };
}

function summarize(rows) {
  const ai = rows.filter(row => row.label === "ai");
  const real = rows.filter(row => row.label === "real");
  const predictedAi = row => row.probabilityCalibrated >= AI_DETECTOR_HIGH_THRESHOLD;
  const truePositive = ai.filter(predictedAi).length;
  const trueNegative = real.filter(row => !predictedAi(row)).length;
  const falsePositive = real.length - trueNegative;
  const falseNegative = ai.length - truePositive;
  const coverage = rows.filter(row => row.assessment !== "inconclusive").length / rows.length;
  const generators = Object.groupBy(ai, row => row.generator);
  return {
    samples: rows.length,
    ai: ai.length,
    real: real.length,
    confusionMatrix: { truePositive, falsePositive, trueNegative, falseNegative },
    balancedAccuracy: ai.length && real.length
      ? ((truePositive / ai.length) + (trueNegative / real.length)) / 2
      : null,
    genuineFalsePositiveRate: real.length ? falsePositive / real.length : null,
    aiRecall: ai.length ? truePositive / ai.length : null,
    inconclusiveRate: 1 - coverage,
    coverage,
    recallByGenerator: Object.fromEntries(Object.entries(generators).map(([generator, items]) => [
      generator,
      { samples: items.length, recall: items.filter(predictedAi).length / items.length },
    ])),
  };
}

async function main() {
  const manifestPath = resolve(requireArgument("--manifest"));
  const modelPath = resolve(requireArgument("--model"));
  const outputPath = resolve(argument("--output", "reports/release-2026-10-28/ai-detector-benchmark.json"));
  const manifest = parseManifest(await readFile(manifestPath, "utf8"), manifestPath);
  const modelBytes = await readFile(modelPath);
  if (modelBytes.byteLength !== AI_DETECTOR_MODEL_BYTES) throw new Error(`Model size mismatch: ${modelBytes.byteLength} bytes.`);
  if (hash(modelBytes) !== AI_DETECTOR_MODEL_SHA256) throw new Error("Model SHA-256 does not match the pinned Detectra artifact.");

  const sessionStartedAt = performance.now();
  const session = await ort.InferenceSession.create(modelBytes, {
    executionProviders: ["cpu"],
    graphOptimizationLevel: "all",
  });
  const sessionCreateMs = Math.round(performance.now() - sessionStartedAt);
  const warmupStartedAt = performance.now();
  const warmupInput = new ort.Tensor("float32", new Float32Array(3 * AI_DETECTOR_INPUT_SIZE * AI_DETECTOR_INPUT_SIZE), [1, 3, AI_DETECTOR_INPUT_SIZE, AI_DETECTOR_INPUT_SIZE]);
  await session.run({ [session.inputNames[0]]: warmupInput });
  const warmupMs = Math.round(performance.now() - warmupStartedAt);
  const rows = [];
  const seenHashes = new Map();
  for (const entry of manifest) {
    const bytes = await readFile(entry.path);
    const fileHash = hash(bytes);
    if (seenHashes.has(fileHash)) throw new Error(`Duplicate image content: ${entry.filename} and ${seenHashes.get(fileHash)}`);
    seenHashes.set(fileHash, entry.filename);
    const decoded = await decodeImage(entry.path);
    for (const variant of VARIANTS) {
      const tensors = tensorForVariant(decoded, variant);
      const list = Array.isArray(tensors) ? tensors : [tensors];
      const started = performance.now();
      const logits = [];
      for (const tensorData of list) {
        const tensor = new ort.Tensor("float32", tensorData, [1, 3, AI_DETECTOR_INPUT_SIZE, AI_DETECTOR_INPUT_SIZE]);
        const output = await session.run({ [session.inputNames[0]]: tensor });
        logits.push(Number(output[session.outputNames[0]].data[0]));
      }
      const inferenceMs = Math.round(performance.now() - started);
      const rawLogit = logits.reduce((sum, value) => sum + value, 0) / logits.length;
      const result = resultFromLogit(rawLogit);
      rows.push({
        filename: entry.filename,
        source: entry.source,
        provenance: entry.provenance,
        license: entry.license,
        originalImageGroup: entry.originalImageGroup,
        label: entry.label,
        generator: entry.generator,
        sha256: fileHash,
        variant,
        width: decoded.info.width,
        height: decoded.info.height,
        inferenceMs,
        ...(logits.length > 1 ? { regionLogits: logits, aggregation: "mean" } : {}),
        ...result,
      });
    }
  }
  const report = {
    model: {
      version: AI_DETECTOR_MODEL_VERSION,
      sha256: AI_DETECTOR_MODEL_SHA256,
      bytes: AI_DETECTOR_MODEL_BYTES,
      runtime: "onnxruntime-node CPU",
      preprocessing: "shortest-edge 440px, center crop 384px, RGB ImageNet normalization; Node decode/resize is a deterministic approximation of browser Canvas 2D and must be cross-checked before treating browser drift as a model drift",
      crossRuntimeTolerance: "Golden raw-logit tolerance defaults to 0.001; investigate larger browser/runtime differences rather than changing expected values.",
      calibration: { a: AI_DETECTOR_CALIBRATION_A, b: AI_DETECTOR_CALIBRATION_B },
      thresholds: { low: AI_DETECTOR_LOW_THRESHOLD, high: AI_DETECTOR_HIGH_THRESHOLD },
      multiCropAggregation: "mean of center plus four corner crops; maximum score is not used",
    },
    timing: { sessionCreateMs, sessionWarmupMs: warmupMs, coldStartupMs: sessionCreateMs + warmupMs },
    variants: Object.fromEntries(VARIANTS.map(variant => [
      variant,
      {
        summary: summarize(rows.filter(row => row.variant === variant)),
        rows: rows.filter(row => row.variant === variant),
      },
    ])),
    limitations: manifest.some(entry => entry.label === "real")
      ? []
      : ["No genuine-image entries were supplied; false-positive rate and balanced accuracy are unavailable."],
  };
  await writeFile(outputPath, `${JSON.stringify(report, null, 2)}\n`);
  const csvPath = outputPath.replace(/\.json$/i, ".csv");
  const csvHeader = ["filename", "label", "generator", "variant", "sha256", "rawLogit", "probabilityRaw", "probabilityCalibrated", "assessment", "inferenceMs"].join(",");
  const csvRows = rows.map(row => [
    JSON.stringify(relative(dirname(outputPath), row.filename)),
    row.label,
    row.generator,
    row.variant,
    row.sha256,
    row.rawLogit,
    row.probabilityRaw,
    row.probabilityCalibrated,
    row.assessment,
    row.inferenceMs,
  ].join(","));
  await writeFile(csvPath, `${csvHeader}\n${csvRows.join("\n")}\n`);
  console.log(JSON.stringify({
    output: outputPath,
    csv: csvPath,
    samples: manifest.length,
    variants: VARIANTS,
    sessionCreateMs,
    warmupMs,
    summaries: Object.fromEntries(VARIANTS.map(variant => [variant, report.variants[variant].summary])),
    limitations: report.limitations,
  }, null, 2));
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
