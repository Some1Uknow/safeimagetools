import { createHash } from "node:crypto";

/**
 * Pure benchmark logic for the AI-detector evaluation harness.
 *
 * Nothing in this module imports sharp or onnxruntime, so it can be unit
 * tested without loading a model. The CLI script supplies decoded pixels and
 * raw logits; this module owns configuration validation, geometry,
 * normalization, aggregation and metric accounting.
 */

export type DetectorLabel = "ai" | "real";
export type DetectorAssessment = "ai-like" | "real-like" | "inconclusive";
export type VariantPolicy = "center-crop" | "global-resize" | "five-region-mean";
export type Aggregation = "single-logit" | "mean-logit";
export type RegionName = "top-left" | "top-right" | "bottom-left" | "bottom-right" | "center";

export interface DetectorProfile {
  schemaVersion: 1;
  id: string;
  description?: string;
  model: {
    name: string;
    repository: string;
    revision: string;
    artifact: string;
    sha256: string;
    bytes: number;
  };
  onnx: {
    inputName: string | null;
    outputName: string | null;
    inputShape: number[];
    inputType: "float32";
    outputShape: number[];
    outputType: "float32";
  };
  preprocessing: {
    resize: { mode: "shortest-edge" | "none"; edge?: number; interpolation: "bilinear" };
    crop: { mode: "center" | "none"; size: number };
    normalization: {
      mean: [number, number, number];
      std: [number, number, number];
      divisor: number;
    };
  };
  calibration: {
    method: "sigmoid-linear";
    slope: number;
    intercept: number;
    rawLogitBoundary?: number;
  };
  thresholds: { low: number; high: number };
  variants: Array<{
    name: string;
    policy: VariantPolicy;
    aggregation: Aggregation;
    experiment?: string;
  }>;
  experiments?: Record<
    string,
    {
      description?: string;
      regionFraction: number;
      regionOrder: RegionName[];
      resize: "direct-to-input";
      interpolation: "bilinear";
    }
  >;
}

export interface ManifestEntry {
  filename: string;
  path: string;
  source: string;
  provenance: string;
  license: string;
  originalImageGroup: string;
  label: DetectorLabel;
  generator: string;
  category: string;
  /**
   * Audit fields that were absent from the manifest and replaced with an
   * explicit "unspecified" placeholder. Empty for a fully attributed entry.
   */
  missingAuditFields: string[];
}

export interface BenchmarkRow {
  filename: string;
  category: string;
  label: DetectorLabel;
  generator: string;
  variant: string;
  sha256: string;
  width: number;
  height: number;
  inferenceMs: number;
  regionLogits?: number[];
  regions?: CropRegion[];
  aggregation: Aggregation;
  rawLogit: number;
  probabilityRaw: number;
  probabilityCalibrated: number;
  assessment: DetectorAssessment;
  source?: string;
  provenance?: string;
  license?: string;
  originalImageGroup?: string;
}

export interface ConfusionMatrix {
  truePositive: number;
  falsePositive: number;
  trueNegative: number;
  falseNegative: number;
}

export interface CoreMetrics {
  samples: number;
  ai: number;
  real: number;
  confusionMatrix: ConfusionMatrix;
  balancedAccuracy: number | null;
  aiRecall: number | null;
  aiRecallInterval: WilsonInterval | null;
  genuineFalsePositiveRate: number | null;
  genuineFalsePositiveRateInterval: WilsonInterval | null;
  precision: number | null;
  accuracy: number;
}

export interface WilsonInterval {
  low: number;
  high: number;
  confidence: number;
  method: "wilson";
}

export interface InconclusiveMetrics {
  count: number;
  rate: number;
  ai: number;
  real: number;
}

export interface SelectiveMetrics {
  decided: number;
  coverage: number;
  correct: number;
  accuracy: number | null;
  aiRecall: number | null;
  genuineFalsePositiveRate: number | null;
}

export interface AbstentionBounds {
  note: string;
  aiRecall: { min: number | null; max: number | null };
  genuineFalsePositiveRate: { min: number | null; max: number | null };
}

export interface VariantSummary extends CoreMetrics {
  decisionRule: string;
  inconclusive: InconclusiveMetrics;
  selective: SelectiveMetrics;
  abstentionBounds: AbstentionBounds;
  latencyMs: { mean: number | null; median: number | null; max: number | null };
  byCategory: Record<string, CoreMetrics & { inconclusive: InconclusiveMetrics }>;
  byGenerator: Record<
    string,
    { samples: number; detected: number; recall: number; inconclusive: number }
  >;
}

export interface ProfileRuntime {
  node: string;
  platform: string;
  arch: string;
  onnxruntime: string;
  sharp: string;
  executionProvider: string;
  graphOptimizationLevel: string;
}

const VARIANT_POLICIES: VariantPolicy[] = ["center-crop", "global-resize", "five-region-mean"];
const AGGREGATIONS: Aggregation[] = ["single-logit", "mean-logit"];
const REGION_NAMES: RegionName[] = ["top-left", "top-right", "bottom-left", "bottom-right", "center"];

function fail(message: string): never {
  throw new Error(`Invalid detector profile: ${message}`);
}

function requireObject(value: unknown, path: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) fail(`${path} must be an object.`);
  return value as Record<string, unknown>;
}

function requireString(value: unknown, path: string): string {
  if (typeof value !== "string" || !value.trim()) fail(`${path} must be a non-empty string.`);
  return value;
}

function requireFinite(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) fail(`${path} must be a finite number.`);
  return value;
}

function requireInteger(value: unknown, path: string): number {
  if (!Number.isInteger(value) || (value as number) < 1) fail(`${path} must be a positive integer.`);
  return value as number;
}

function requireSha256(value: unknown, path: string): string {
  const text = requireString(value, path);
  if (!/^[0-9a-f]{64}$/i.test(text)) fail(`${path} must be a 64-character hex SHA-256.`);
  return text.toLowerCase();
}

function requireRevision(value: unknown, path: string): string {
  const text = requireString(value, path);
  if (!/^[0-9a-f]{40}$/i.test(text)) fail(`${path} must be a 40-character hex revision.`);
  return text.toLowerCase();
}

function requireTriplet(value: unknown, path: string): [number, number, number] {
  if (!Array.isArray(value) || value.length !== 3) fail(`${path} must contain exactly three numbers.`);
  return [
    requireFinite(value[0], `${path}[0]`),
    requireFinite(value[1], `${path}[1]`),
    requireFinite(value[2], `${path}[2]`),
  ];
}

/**
 * Validates a profile document and returns a normalized deep copy. Unknown
 * variants, malformed hashes and inconsistent thresholds are rejected before
 * any model bytes are read.
 */
export function validateDetectorProfile(value: unknown): DetectorProfile {
  const root = requireObject(value, "profile");
  if (root.schemaVersion !== 1) fail("schemaVersion must be 1.");

  const model = requireObject(root.model, "model");
  const onnx = requireObject(root.onnx, "onnx");
  const preprocessing = requireObject(root.preprocessing, "preprocessing");
  const resize = requireObject(preprocessing.resize, "preprocessing.resize");
  const crop = requireObject(preprocessing.crop, "preprocessing.crop");
  const normalization = requireObject(preprocessing.normalization, "preprocessing.normalization");
  const calibration = requireObject(root.calibration, "calibration");
  const thresholds = requireObject(root.thresholds, "thresholds");

  const inputSize = requireInteger(crop.size, "preprocessing.crop.size");
  const resizeMode = requireString(resize.mode, "preprocessing.resize.mode");
  if (resizeMode !== "shortest-edge" && resizeMode !== "none") {
    fail("preprocessing.resize.mode must be shortest-edge or none.");
  }
  if (resize.interpolation !== "bilinear") fail("preprocessing.resize.interpolation must be bilinear.");
  const cropMode = requireString(crop.mode, "preprocessing.crop.mode");
  if (cropMode !== "center" && cropMode !== "none") {
    fail("preprocessing.crop.mode must be center or none.");
  }
  if (resizeMode === "shortest-edge") {
    requireInteger(resize.edge, "preprocessing.resize.edge");
  }

  const mean = requireTriplet(normalization.mean, "preprocessing.normalization.mean");
  const std = requireTriplet(normalization.std, "preprocessing.normalization.std");
  if (std.some(channel => channel <= 0)) fail("preprocessing.normalization.std must be positive.");
  const divisor = requireFinite(normalization.divisor, "preprocessing.normalization.divisor");
  if (divisor <= 0) fail("preprocessing.normalization.divisor must be positive.");

  const slope = requireFinite(calibration.slope, "calibration.slope");
  const intercept = requireFinite(calibration.intercept, "calibration.intercept");
  if (calibration.method !== "sigmoid-linear") fail("calibration.method must be sigmoid-linear.");

  const low = requireFinite(thresholds.low, "thresholds.low");
  const high = requireFinite(thresholds.high, "thresholds.high");
  if (!(low > 0 && low < high && high < 1)) {
    fail("thresholds must satisfy 0 < low < high < 1.");
  }

  const inputShape = Array.isArray(onnx.inputShape) ? onnx.inputShape : fail("onnx.inputShape must be an array.");
  const outputShape = Array.isArray(onnx.outputShape) ? onnx.outputShape : fail("onnx.outputShape must be an array.");
  if (inputShape.length !== 4) fail("onnx.inputShape must be NCHW with four dimensions.");
  if (inputShape[1] !== 3) fail("onnx.inputShape must declare three channels.");
  if (inputShape[2] !== inputSize || inputShape[3] !== inputSize) {
    fail("onnx.inputShape spatial dimensions must match preprocessing.crop.size.");
  }
  if (onnx.inputType !== "float32") fail("onnx.inputType must be float32.");
  if (onnx.outputType !== "float32") fail("onnx.outputType must be float32.");
  for (const key of ["inputName", "outputName"] as const) {
    if (onnx[key] !== null && typeof onnx[key] !== "string") fail(`onnx.${key} must be a string or null.`);
  }

  const variants = Array.isArray(root.variants) ? root.variants : fail("variants must be an array.");
  if (variants.length === 0) fail("variants must not be empty.");
  const names = new Set<string>();
  const normalizedVariants = variants.map((item, index) => {
    const variant = requireObject(item, `variants[${index}]`);
    const name = requireString(variant.name, `variants[${index}].name`);
    if (names.has(name)) fail(`variants[${index}].name is duplicated: ${name}.`);
    names.add(name);
    const policy = requireString(variant.policy, `variants[${index}].policy`) as VariantPolicy;
    if (!VARIANT_POLICIES.includes(policy)) fail(`variants[${index}].policy is unsupported.`);
    const aggregation = requireString(variant.aggregation, `variants[${index}].aggregation`) as Aggregation;
    if (!AGGREGATIONS.includes(aggregation)) fail(`variants[${index}].aggregation is unsupported.`);
    if (policy === "five-region-mean" && aggregation !== "mean-logit") {
      fail(`variants[${index}] must use mean-logit aggregation.`);
    }
    if (policy !== "five-region-mean" && aggregation !== "single-logit") {
      fail(`variants[${index}] must use single-logit aggregation.`);
    }
    if (variant.experiment !== undefined) requireString(variant.experiment, `variants[${index}].experiment`);
    return {
      name,
      policy,
      aggregation,
      ...(variant.experiment !== undefined ? { experiment: variant.experiment as string } : {}),
    };
  });

  const experiments: DetectorProfile["experiments"] = {};
  if (root.experiments !== undefined) {
    const rawExperiments = requireObject(root.experiments, "experiments");
    for (const [key, raw] of Object.entries(rawExperiments)) {
      const experiment = requireObject(raw, `experiments.${key}`);
      const fraction = requireFinite(experiment.regionFraction, `experiments.${key}.regionFraction`);
      if (!(fraction > 0 && fraction <= 1)) fail(`experiments.${key}.regionFraction must be in (0, 1].`);
      const order = experiment.regionOrder;
      if (!Array.isArray(order) || order.length !== 5) {
        fail(`experiments.${key}.regionOrder must list five regions.`);
      }
      const seen = new Set<string>();
      for (const region of order) {
        if (typeof region !== "string" || !REGION_NAMES.includes(region as RegionName)) {
          fail(`experiments.${key}.regionOrder contains an unknown region.`);
        }
        if (seen.has(region)) fail(`experiments.${key}.regionOrder contains a duplicate region.`);
        seen.add(region);
      }
      if (experiment.resize !== "direct-to-input") fail(`experiments.${key}.resize must be direct-to-input.`);
      if (experiment.interpolation !== "bilinear") fail(`experiments.${key}.interpolation must be bilinear.`);
      experiments[key] = {
        ...(typeof experiment.description === "string" ? { description: experiment.description } : {}),
        regionFraction: fraction,
        regionOrder: order as RegionName[],
        resize: "direct-to-input",
        interpolation: "bilinear",
      };
    }
  }

  for (const [index, variant] of normalizedVariants.entries()) {
    if (variant.policy === "five-region-mean") {
      if (!variant.experiment) fail(`variants[${index}] requires an experiment name.`);
      if (!experiments?.[variant.experiment]) fail(`variants[${index}].experiment is not defined.`);
    }
  }

  const normalized: DetectorProfile = {
    schemaVersion: 1,
    id: requireString(root.id, "id"),
    ...(typeof root.description === "string" ? { description: root.description } : {}),
    model: {
      name: requireString(model.name, "model.name"),
      repository: requireString(model.repository, "model.repository"),
      revision: requireRevision(model.revision, "model.revision"),
      artifact: requireString(model.artifact, "model.artifact"),
      sha256: requireSha256(model.sha256, "model.sha256"),
      bytes: requireInteger(model.bytes, "model.bytes"),
    },
    onnx: {
      inputName: onnx.inputName === null ? null : requireString(onnx.inputName, "onnx.inputName"),
      outputName: onnx.outputName === null ? null : requireString(onnx.outputName, "onnx.outputName"),
      inputShape: inputShape.map((dimension, index) => {
        if (dimension === -1 || typeof dimension === "string") return dimension as number;
        return requireInteger(dimension, `onnx.inputShape[${index}]`);
      }),
      inputType: "float32",
      outputShape: outputShape.map((dimension, index) => {
        if (dimension === -1 || typeof dimension === "string") return dimension as number;
        return requireInteger(dimension, `onnx.outputShape[${index}]`);
      }),
      outputType: "float32",
    },
    preprocessing: {
      resize: {
        mode: resizeMode,
        ...(resizeMode === "shortest-edge" ? { edge: resize.edge as number } : {}),
        interpolation: "bilinear",
      },
      crop: { mode: cropMode, size: inputSize },
      normalization: { mean, std, divisor },
    },
    calibration: {
      method: "sigmoid-linear",
      slope,
      intercept,
      ...(calibration.rawLogitBoundary !== undefined
        ? { rawLogitBoundary: requireFinite(calibration.rawLogitBoundary, "calibration.rawLogitBoundary") }
        : {}),
    },
    thresholds: { low, high },
    variants: normalizedVariants,
    ...(Object.keys(experiments).length > 0 ? { experiments } : {}),
  };
  return normalized;
}

/** Deterministic JSON with sorted keys, used for the profile/config hash. */
export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, item]) => item !== undefined)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, item]) => `${JSON.stringify(key)}:${stableStringify(item)}`);
    return `{${entries.join(",")}}`;
  }
  return JSON.stringify(value);
}

export function sha256Hex(bytes: Uint8Array | string): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export function profileHash(profile: DetectorProfile): string {
  return sha256Hex(stableStringify(profile));
}

/**
 * Rejects a model file whose byte size or SHA-256 does not match the profile.
 * The size check runs first so a truncated download cannot be mistaken for a
 * checksum drift.
 */
export function verifyModelArtifact(bytes: Uint8Array, profile: DetectorProfile): void {
  if (bytes.byteLength !== profile.model.bytes) {
    throw new Error(
      `Model size mismatch: expected ${profile.model.bytes} bytes for ${profile.id}, received ${bytes.byteLength}.`,
    );
  }
  const digest = sha256Hex(bytes);
  if (digest !== profile.model.sha256) {
    throw new Error(
      `Model SHA-256 mismatch for ${profile.id}: expected ${profile.model.sha256}, received ${digest}.`,
    );
  }
}

export function parseManifest(value: unknown, resolvePath: (path: string) => string): ManifestEntry[] {
  const root = requireObject(value, "manifest");
  const entries = Array.isArray(value) ? value : root.images;
  if (!Array.isArray(entries) || entries.length === 0) {
    throw new Error("The manifest must contain a non-empty images array.");
  }
  return entries.map((item, index) => {
    const entry = requireObject(item, `images[${index}]`);
    // Identity and label are mandatory: without them the sample cannot be
    // scored. Attribution fields are not, because internal regression fixtures
    // do not carry licences; they are replaced with an explicit placeholder and
    // recorded in missingAuditFields so audit-sensitive runs stay visible.
    for (const field of ["filename", "label"]) {
      requireString(entry[field], `images[${index}].${field}`);
    }
    if (entry.label !== "ai" && entry.label !== "real") {
      throw new Error(`Manifest entry ${index + 1} label must be ai or real.`);
    }
    const missingAuditFields: string[] = [];
    const audit = (field: "source" | "provenance" | "license") => {
      const value = entry[field];
      if (typeof value === "string" && value.trim()) return value;
      missingAuditFields.push(field);
      return "unspecified";
    };
    const source = audit("source");
    const provenance = audit("provenance");
    const license = audit("license");
    const filename = entry.filename as string;
    let group: string;
    let groupSupplied = true;
    if (typeof entry.originalImageGroup === "string" && entry.originalImageGroup.trim()) {
      group = entry.originalImageGroup;
    } else {
      missingAuditFields.push("originalImageGroup");
      group = `file:${filename}`;
      groupSupplied = false;
    }
    const category =
      typeof entry.category === "string" && entry.category.trim()
        ? entry.category
        : groupSupplied && group.includes(":")
          ? group.split(":")[0]
          : "ungrouped";
    return {
      filename,
      path: resolvePath(filename),
      source,
      provenance,
      license,
      originalImageGroup: group,
      label: entry.label as DetectorLabel,
      generator:
        typeof entry.generator === "string" && entry.generator.trim() ? entry.generator : "unknown",
      category,
      missingAuditFields,
    };
  });
}

export function sigmoid(logit: number): number {
  return 1 / (1 + Math.exp(-logit));
}

export function calibrateLogit(logit: number, calibration: DetectorProfile["calibration"]): number {
  return sigmoid(calibration.slope * logit + calibration.intercept);
}

export function assessProbability(probability: number, thresholds: DetectorProfile["thresholds"]): DetectorAssessment {
  if (probability >= thresholds.high) return "ai-like";
  if (probability <= thresholds.low) return "real-like";
  return "inconclusive";
}

export function aggregateRegionLogits(logits: number[], aggregation: Aggregation): number {
  if (!Array.isArray(logits) || logits.length === 0) throw new Error("At least one region logit is required.");
  if (logits.some(value => typeof value !== "number" || !Number.isFinite(value))) {
    throw new Error("Region logits must be finite numbers.");
  }
  if (aggregation === "mean-logit") {
    return logits.reduce((sum, value) => sum + value, 0) / logits.length;
  }
  if (logits.length !== 1) throw new Error("single-logit aggregation requires exactly one logit.");
  return logits[0];
}

export interface CropRegion {
  name: RegionName;
  left: number;
  top: number;
  size: number;
}

/**
 * Geometry for the five-region experiment: square regions covering
 * `regionFraction` of the shorter image side. Regions are taken from the
 * original decoded image and resized directly to the model input.
 */
export function fiveRegionCrops(
  width: number,
  height: number,
  experiment: NonNullable<DetectorProfile["experiments"]>[string],
): CropRegion[] {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
    throw new Error("The image dimensions are not valid.");
  }
  const size = Math.max(1, Math.round(Math.min(width, height) * experiment.regionFraction));
  const maxLeft = Math.max(0, width - size);
  const maxTop = Math.max(0, height - size);
  const positions: Record<RegionName, { left: number; top: number }> = {
    "top-left": { left: 0, top: 0 },
    "top-right": { left: maxLeft, top: 0 },
    "bottom-left": { left: 0, top: maxTop },
    "bottom-right": { left: maxLeft, top: maxTop },
    center: { left: Math.round(maxLeft / 2), top: Math.round(maxTop / 2) },
  };
  return experiment.regionOrder.map(name => ({ name, ...positions[name], size }));
}

/** Shortest-edge resize plan, matching lib/ai-detector.ts exactly. */
export function shortestEdgeCropPlan(
  width: number,
  height: number,
  edge: number,
  inputSize: number,
): { width: number; height: number; left: number; top: number } {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
    throw new Error("The image dimensions are not valid.");
  }
  const scale = edge / Math.min(width, height);
  const resizedWidth = Math.max(inputSize, Math.round(width * scale));
  const resizedHeight = Math.max(inputSize, Math.round(height * scale));
  return {
    width: resizedWidth,
    height: resizedHeight,
    left: Math.floor((resizedWidth - inputSize) / 2),
    top: Math.floor((resizedHeight - inputSize) / 2),
  };
}

export function resizeBilinear(
  source: Uint8Array,
  sourceWidth: number,
  sourceHeight: number,
  targetWidth: number,
  targetHeight: number,
): Uint8Array {
  const output = new Uint8Array(targetWidth * targetHeight * 3);
  const xScale = sourceWidth / targetWidth;
  const yScale = sourceHeight / targetHeight;
  for (let y = 0; y < targetHeight; y += 1) {
    const sourceY = (y + 0.5) * yScale - 0.5;
    const y0 = Math.max(0, Math.floor(sourceY));
    const y1 = Math.min(sourceHeight - 1, y0 + 1);
    const fy = Math.max(0, Math.min(1, sourceY - y0));
    for (let x = 0; x < targetWidth; x += 1) {
      const sourceX = (x + 0.5) * xScale - 0.5;
      const x0 = Math.max(0, Math.floor(sourceX));
      const x1 = Math.min(sourceWidth - 1, x0 + 1);
      const fx = Math.max(0, Math.min(1, sourceX - x0));
      const target = (y * targetWidth + x) * 3;
      for (let channel = 0; channel < 3; channel += 1) {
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

export function cropAndResize(
  source: Uint8Array,
  sourceWidth: number,
  sourceHeight: number,
  left: number,
  top: number,
  size: number,
  inputSize: number,
): Uint8Array {
  const output = new Uint8Array(inputSize * inputSize * 3);
  const scale = size / inputSize;
  for (let y = 0; y < inputSize; y += 1) {
    const sourceY = top + (y + 0.5) * scale - 0.5;
    const y0 = Math.max(0, Math.floor(sourceY));
    const y1 = Math.min(sourceHeight - 1, y0 + 1);
    const fy = Math.max(0, Math.min(1, sourceY - y0));
    for (let x = 0; x < inputSize; x += 1) {
      const sourceX = left + (x + 0.5) * scale - 0.5;
      const x0 = Math.max(0, Math.floor(sourceX));
      const x1 = Math.min(sourceWidth - 1, x0 + 1);
      const fx = Math.max(0, Math.min(1, sourceX - x0));
      const targetOffset = (y * inputSize + x) * 3;
      for (let channel = 0; channel < 3; channel += 1) {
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

/** Planar NCHW float32 normalization; divisor defaults to 255 for 8-bit RGB. */
export function normalizeToTensorData(
  pixels: Uint8Array,
  width: number,
  height: number,
  normalization: DetectorProfile["preprocessing"]["normalization"],
): Float32Array {
  if (pixels.length !== width * height * 3) {
    throw new Error("The decoded image pixels are incomplete.");
  }
  const output = new Float32Array(width * height * 3);
  const plane = width * height;
  for (let index = 0; index < plane; index += 1) {
    for (let channel = 0; channel < 3; channel += 1) {
      output[channel * plane + index] =
        (pixels[index * 3 + channel] / normalization.divisor - normalization.mean[channel]) /
        normalization.std[channel];
    }
  }
  return output;
}

export interface VariantTensorPlan {
  tensors: Float32Array[];
  aggregation: Aggregation;
  regions?: CropRegion[];
}

/**
 * Builds the model input tensors for one variant. Model preprocessing
 * (shortest-edge resize, center crop, normalization) is kept separate from
 * the named five-region experiment.
 */
export function buildVariantTensors(
  pixels: Uint8Array,
  width: number,
  height: number,
  variant: DetectorProfile["variants"][number],
  profile: DetectorProfile,
): VariantTensorPlan {
  const inputSize = profile.preprocessing.crop.size;
  const normalization = profile.preprocessing.normalization;

  if (variant.policy === "global-resize") {
    const resized = resizeBilinear(pixels, width, height, inputSize, inputSize);
    return {
      tensors: [normalizeToTensorData(resized, inputSize, inputSize, normalization)],
      aggregation: "single-logit",
    };
  }

  if (variant.policy === "center-crop") {
    if (profile.preprocessing.resize.mode !== "shortest-edge" || profile.preprocessing.crop.mode !== "center") {
      throw new Error("center-crop policy requires shortest-edge resize and center crop in the profile.");
    }
    const plan = shortestEdgeCropPlan(width, height, profile.preprocessing.resize.edge as number, inputSize);
    const resized = resizeBilinear(pixels, width, height, plan.width, plan.height);
    const crop = cropAndResize(resized, plan.width, plan.height, plan.left, plan.top, inputSize, inputSize);
    return {
      tensors: [normalizeToTensorData(crop, inputSize, inputSize, normalization)],
      aggregation: "single-logit",
    };
  }

  const experimentName = variant.experiment;
  const experiment = experimentName ? profile.experiments?.[experimentName] : undefined;
  if (!experiment) throw new Error(`Variant ${variant.name} references an unknown experiment.`);
  const regions = fiveRegionCrops(width, height, experiment);
  return {
    tensors: regions.map(region => {
      const crop = cropAndResize(pixels, width, height, region.left, region.top, region.size, inputSize);
      return normalizeToTensorData(crop, inputSize, inputSize, normalization);
    }),
    aggregation: "mean-logit",
    regions,
  };
}

const WILSON_Z = 1.959963984540054; // two-sided 95%

/**
 * Wilson score interval for a binomial proportion. Used for per-category
 * false-positive rates so small categories are not reported as if their
 * point estimate were exact.
 */
export function wilsonInterval(successes: number, total: number): WilsonInterval | null {
  if (!Number.isInteger(successes) || !Number.isInteger(total) || total <= 0) return null;
  if (successes < 0 || successes > total) throw new Error("Successes must be between 0 and total.");
  const proportion = successes / total;
  const zSquared = WILSON_Z * WILSON_Z;
  const denominator = 1 + zSquared / total;
  const center = (proportion + zSquared / (2 * total)) / denominator;
  const margin =
    (WILSON_Z *
      Math.sqrt((proportion * (1 - proportion)) / total + zSquared / (4 * total * total))) /
    denominator;
  return {
    low: successes === 0 ? 0 : Math.max(0, center - margin),
    high: successes === total ? 1 : Math.min(1, center + margin),
    confidence: 0.95,
    method: "wilson",
  };
}

function coreMetrics(rows: BenchmarkRow[], thresholds: DetectorProfile["thresholds"]): CoreMetrics {
  const ai = rows.filter(row => row.label === "ai");
  const real = rows.filter(row => row.label === "real");
  const positive = (row: BenchmarkRow) => row.probabilityCalibrated >= thresholds.high;
  const truePositive = ai.filter(positive).length;
  const falseNegative = ai.length - truePositive;
  const falsePositive = real.filter(positive).length;
  const trueNegative = real.length - falsePositive;
  return {
    samples: rows.length,
    ai: ai.length,
    real: real.length,
    confusionMatrix: { truePositive, falsePositive, trueNegative, falseNegative },
    balancedAccuracy:
      ai.length && real.length ? (truePositive / ai.length + trueNegative / real.length) / 2 : null,
    aiRecall: ai.length ? truePositive / ai.length : null,
    aiRecallInterval: wilsonInterval(truePositive, ai.length),
    genuineFalsePositiveRate: real.length ? falsePositive / real.length : null,
    genuineFalsePositiveRateInterval: wilsonInterval(falsePositive, real.length),
    precision: truePositive + falsePositive > 0 ? truePositive / (truePositive + falsePositive) : null,
    accuracy: rows.length ? (truePositive + trueNegative) / rows.length : 0,
  };
}

function inconclusiveMetrics(rows: BenchmarkRow[], thresholds: DetectorProfile["thresholds"]): InconclusiveMetrics {
  const inconclusive = rows.filter(
    row => row.probabilityCalibrated > thresholds.low && row.probabilityCalibrated < thresholds.high,
  );
  return {
    count: inconclusive.length,
    rate: rows.length ? inconclusive.length / rows.length : 0,
    ai: inconclusive.filter(row => row.label === "ai").length,
    real: inconclusive.filter(row => row.label === "real").length,
  };
}

function latencyMetrics(rows: BenchmarkRow[]): { mean: number | null; median: number | null; max: number | null } {
  if (rows.length === 0) return { mean: null, median: null, max: null };
  const values = rows.map(row => row.inferenceMs).sort((left, right) => left - right);
  const middle = Math.floor(values.length / 2);
  return {
    mean: values.reduce((sum, value) => sum + value, 0) / values.length,
    median: values.length % 2 === 0 ? (values[middle - 1] + values[middle]) / 2 : values[middle],
    max: values[values.length - 1],
  };
}

/** Stable grouping helper; avoids relying on `Object.groupBy` typings. */
function groupBy<T>(items: T[], key: (item: T) => string): Record<string, T[]> {
  const groups: Record<string, T[]> = {};
  for (const item of items) {
    const name = key(item);
    (groups[name] ??= []).push(item);
  }
  return groups;
}

/**
 * Reports the binary confusion matrix (AI only at or above the high
 * threshold), plus abstention-aware views kept deliberately separate.
 */
export function summarizePredictions(
  rows: BenchmarkRow[],
  thresholds: DetectorProfile["thresholds"],
): VariantSummary {
  const ai = rows.filter(row => row.label === "ai");
  const real = rows.filter(row => row.label === "real");
  const positive = (row: BenchmarkRow) => row.probabilityCalibrated >= thresholds.high;
  const negative = (row: BenchmarkRow) => row.probabilityCalibrated <= thresholds.low;
  const decided = rows.filter(row => positive(row) || negative(row));
  const correct = decided.filter(
    row => (row.label === "ai" && positive(row)) || (row.label === "real" && negative(row)),
  );
  const decidedAi = decided.filter(row => row.label === "ai");
  const decidedReal = decided.filter(row => row.label === "real");
  const core = coreMetrics(rows, thresholds);
  const inconclusive = inconclusiveMetrics(rows, thresholds);

  const categories = groupBy(rows, item => item.category || "ungrouped");
  const generators = groupBy(ai, item => item.generator || "unknown");

  return {
    ...core,
    decisionRule: `AI only when calibrated probability >= ${thresholds.high}; ${thresholds.low} < probability < ${thresholds.high} is inconclusive and is not counted as positive`,
    inconclusive,
    selective: {
      decided: decided.length,
      coverage: rows.length ? decided.length / rows.length : 0,
      correct: correct.length,
      accuracy: decided.length ? correct.length / decided.length : null,
      aiRecall: decidedAi.length ? decidedAi.filter(positive).length / decidedAi.length : null,
      genuineFalsePositiveRate: decidedReal.length
        ? decidedReal.filter(positive).length / decidedReal.length
        : null,
    },
    abstentionBounds: {
      note: "Headline metrics count abstentions as negative. These bounds resolve every abstention to the opposite label.",
      aiRecall: {
        min: core.aiRecall,
        max: ai.length ? (core.confusionMatrix.truePositive + inconclusive.ai) / ai.length : null,
      },
      genuineFalsePositiveRate: {
        min: core.genuineFalsePositiveRate,
        max: real.length
          ? (core.confusionMatrix.falsePositive + inconclusive.real) / real.length
          : null,
      },
    },
    latencyMs: latencyMetrics(rows),
    byCategory: Object.fromEntries(
      Object.entries(categories).map(([category, items]) => [
        category,
        { ...coreMetrics(items, thresholds), inconclusive: inconclusiveMetrics(items, thresholds) },
      ]),
    ),
    byGenerator: Object.fromEntries(
      Object.entries(generators).map(([generator, items]) => [
        generator,
        {
          samples: items.length,
          detected: items.filter(positive).length,
          recall: items.filter(positive).length / items.length,
          inconclusive: items.filter(
            row => row.probabilityCalibrated > thresholds.low && row.probabilityCalibrated < thresholds.high,
          ).length,
        },
      ]),
    ),
  };
}

export interface RunMetadataInput {
  profile: DetectorProfile;
  profilePath: string;
  profileSha256: string;
  manifestPath: string;
  manifestSha256: string;
  manifest: ManifestEntry[];
  runtime: ProfileRuntime;
  timing: { sessionCreateMs: number; sessionWarmupMs: number; coldStartupMs: number };
  variantConfigs: Record<string, unknown>;
}

/** Metadata block sufficient for another developer to rerun the benchmark. */
export function buildRunMetadata(input: RunMetadataInput) {
  const groups = new Set(input.manifest.map(entry => entry.originalImageGroup));
  const categories: Record<string, number> = {};
  for (const entry of input.manifest) {
    categories[entry.category] = (categories[entry.category] ?? 0) + 1;
  }
  const incomplete = input.manifest.filter(entry => entry.missingAuditFields.length > 0);
  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    model: {
      id: input.profile.id,
      name: input.profile.model.name,
      version: `${input.profile.model.name}@${input.profile.model.revision}`,
      repository: input.profile.model.repository,
      revision: input.profile.model.revision,
      artifact: input.profile.model.artifact,
      sha256: input.profile.model.sha256,
      bytes: input.profile.model.bytes,
    },
    profile: {
      id: input.profile.id,
      path: input.profilePath,
      sha256: input.profileSha256,
    },
    configHash: input.profileSha256,
    manifest: {
      path: input.manifestPath,
      sha256: input.manifestSha256,
      samples: input.manifest.length,
      ai: input.manifest.filter(entry => entry.label === "ai").length,
      real: input.manifest.filter(entry => entry.label === "real").length,
      groups: groups.size,
      categories,
      audit: {
        complete: incomplete.length === 0,
        entriesMissingFields: incomplete.length,
        fields: [...new Set(incomplete.flatMap(entry => entry.missingAuditFields))].sort(),
      },
    },
    runtime: input.runtime,
    preprocessing: input.profile.preprocessing,
    calibration: input.profile.calibration,
    thresholds: input.profile.thresholds,
    variantConfigs: input.variantConfigs,
    timing: input.timing,
  };
}
