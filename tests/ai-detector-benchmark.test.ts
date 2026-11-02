import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  AI_DETECTOR_CALIBRATION_A,
  AI_DETECTOR_CALIBRATION_B,
  AI_DETECTOR_HIGH_THRESHOLD,
  AI_DETECTOR_INPUT_SIZE,
  AI_DETECTOR_LOW_THRESHOLD,
  AI_DETECTOR_MODEL_BYTES,
  AI_DETECTOR_MODEL_SHA256,
  getDetectorCropPlan,
  rgbPixelsToTensorData,
} from "../lib/ai-detector.ts";
import {
  aggregateRegionLogits,
  buildRunMetadata,
  calibrateLogit,
  fiveRegionCrops,
  normalizeToTensorData,
  parseManifest,
  profileHash,
  shortestEdgeCropPlan,
  sha256Hex,
  summarizePredictions,
  validateDetectorProfile,
  verifyModelArtifact,
  wilsonInterval,
  type BenchmarkRow,
  type DetectorProfile,
  type ManifestEntry,
} from "../lib/ai-detector-benchmark.ts";

const PROFILE_DIRECTORY = new URL("../scripts/detector-profiles/", import.meta.url);

function readProfile(filename: string): DetectorProfile {
  return validateDetectorProfile(
    JSON.parse(readFileSync(new URL(filename, PROFILE_DIRECTORY), "utf8")),
  );
}

function testProfile(overrides: Record<string, unknown> = {}): DetectorProfile {
  const base = readProfile("detectra-v3-vits16-384.json");
  return validateDetectorProfile({ ...base, ...overrides });
}

function row(overrides: Partial<BenchmarkRow> & { probabilityCalibrated: number }): BenchmarkRow {
  const { probabilityCalibrated: probability, ...rest } = overrides;
  const assessment =
    probability >= 0.65 ? "ai-like" : probability <= 0.35 ? "real-like" : "inconclusive";
  return {
    filename: "fixture.jpg",
    category: "test",
    label: "real",
    generator: "human-authored/unknown",
    variant: "center",
    sha256: "0".repeat(64),
    width: 100,
    height: 100,
    inferenceMs: 10,
    aggregation: "single-logit",
    rawLogit: 0,
    probabilityRaw: probability,
    assessment,
    ...rest,
    probabilityCalibrated: probability,
  };
}

test("Detectra profile preserves the pinned production metadata", () => {
  const profile = readProfile("detectra-v3-vits16-384.json");
  assert.equal(profile.model.sha256, AI_DETECTOR_MODEL_SHA256);
  assert.equal(profile.model.bytes, AI_DETECTOR_MODEL_BYTES);
  assert.equal(profile.model.repository, "Vontra/detectra-v1");
  assert.equal(profile.model.revision, "d8709d3c39aa69ab862748badce0d4a06e90bf4c");
  assert.equal(profile.calibration.slope, AI_DETECTOR_CALIBRATION_A);
  assert.equal(profile.calibration.intercept, AI_DETECTOR_CALIBRATION_B);
  assert.equal(profile.thresholds.low, AI_DETECTOR_LOW_THRESHOLD);
  assert.equal(profile.thresholds.high, AI_DETECTOR_HIGH_THRESHOLD);
  assert.equal(profile.preprocessing.crop.size, AI_DETECTOR_INPUT_SIZE);
  assert.equal(profile.preprocessing.resize.edge, 440);
  assert.deepEqual(profile.preprocessing.normalization.mean, [0.485, 0.456, 0.406]);
  assert.deepEqual(profile.preprocessing.normalization.std, [0.229, 0.224, 0.225]);
  assert.equal(profile.preprocessing.normalization.divisor, 255);
  assert.deepEqual(
    profile.variants.map(variant => variant.name),
    ["center", "global", "multi-crop"],
  );
});

test("Frontier profile uses the verified official artifact and calibration", () => {
  const profile = readProfile("community-forensics-frontier-2026-08.json");
  assert.equal(profile.model.sha256, "d75791ba2fa59146025d342cfaafa9ddeab24af117642a94f752ee4c1619375d");
  assert.equal(profile.model.bytes, 43_778_110);
  assert.equal(profile.model.repository, "Thermostatic/community-forensics-frontier-detector-2026-08");
  assert.equal(profile.model.revision, "16db135220b318d811b207db576d90368980b595");
  assert.equal(profile.calibration.slope, 1.0);
  assert.equal(profile.calibration.intercept, -0.7403357915937764);
  assert.equal(profile.calibration.rawLogitBoundary, 1.359375);
  assert.ok(
    Math.abs(calibrateLogit(profile.calibration.rawLogitBoundary!, profile.calibration) - 0.65) < 1e-15,
  );
  assert.equal(profile.preprocessing.resize.edge, 440);
  assert.equal(profile.preprocessing.crop.size, 384);
  assert.equal(profile.thresholds.high, 0.65);
});

test("rejects a model whose SHA-256 does not match the profile", () => {
  const profile = testProfile({
    model: {
      ...readProfile("detectra-v3-vits16-384.json").model,
      bytes: 3,
      sha256: sha256Hex("abc"),
    },
  });
  assert.doesNotThrow(() => verifyModelArtifact(Buffer.from("abc"), profile));
  assert.throws(() => verifyModelArtifact(Buffer.from("abd"), profile), /SHA-256 mismatch/);
});

test("rejects a model whose byte size does not match the profile", () => {
  const profile = testProfile({
    model: {
      ...readProfile("detectra-v3-vits16-384.json").model,
      bytes: 3,
      sha256: sha256Hex("abc"),
    },
  });
  assert.throws(() => verifyModelArtifact(Buffer.from("abcd"), profile), /size mismatch/);
});

test("rejects invalid configurations before any model is loaded", () => {
  assert.throws(() => validateDetectorProfile({}), /Invalid detector profile/);
  assert.throws(
    () => testProfile({ thresholds: { low: 0.8, high: 0.65 } }),
    /0 < low < high < 1/,
  );
  assert.throws(
    () => testProfile({ model: { ...readProfile("detectra-v3-vits16-384.json").model, sha256: "abc" } }),
    /64-character hex SHA-256/,
  );
  assert.throws(
    () => testProfile({ model: { ...readProfile("detectra-v3-vits16-384.json").model, revision: "main" } }),
    /40-character hex revision/,
  );
  assert.throws(
    () =>
      testProfile({
        variants: [
          { name: "center", policy: "center-crop", aggregation: "single-logit" },
          { name: "center", policy: "global-resize", aggregation: "single-logit" },
        ],
      }),
    /duplicated/,
  );
  assert.throws(
    () => testProfile({ variants: [{ name: "x", policy: "nonsense", aggregation: "single-logit" }] }),
    /policy is unsupported/,
  );
  assert.throws(
    () =>
      testProfile({
        variants: [{ name: "x", policy: "five-region-mean", aggregation: "mean-logit" }],
      }),
    /requires an experiment/,
  );
  assert.throws(
    () => testProfile({ onnx: { ...readProfile("detectra-v3-vits16-384.json").onnx, inputShape: [1, 4, 384, 384] } }),
    /three channels/,
  );
});

test("all 85 images are accounted for in the binary confusion matrix", () => {
  const rows: BenchmarkRow[] = [
    ...Array.from({ length: 29 }, () => row({ label: "ai", probabilityCalibrated: 0.9 })),
    ...Array.from({ length: 56 }, () => row({ label: "real", probabilityCalibrated: 0.1 })),
  ];
  const summary = summarizePredictions(rows, { low: 0.35, high: 0.65 });
  const matrix = summary.confusionMatrix;
  assert.equal(summary.samples, 85);
  assert.equal(summary.ai + summary.real, 85);
  assert.equal(
    matrix.truePositive + matrix.falsePositive + matrix.trueNegative + matrix.falseNegative,
    85,
  );
  assert.equal(matrix.truePositive + matrix.falseNegative, 29);
  assert.equal(matrix.falsePositive + matrix.trueNegative, 56);
});

test("keeps inconclusive outcomes visible and separate from headline accuracy", () => {
  const rows: BenchmarkRow[] = [
    row({ label: "ai", probabilityCalibrated: 0.9 }),
    row({ label: "ai", probabilityCalibrated: 0.9 }),
    row({ label: "ai", probabilityCalibrated: 0.5 }),
    row({ label: "ai", probabilityCalibrated: 0.2 }),
    row({ label: "real", probabilityCalibrated: 0.1 }),
    row({ label: "real", probabilityCalibrated: 0.1 }),
    row({ label: "real", probabilityCalibrated: 0.1 }),
    row({ label: "real", probabilityCalibrated: 0.5 }),
    row({ label: "real", probabilityCalibrated: 0.5 }),
    row({ label: "real", probabilityCalibrated: 0.8 }),
  ];
  const summary = summarizePredictions(rows, { low: 0.35, high: 0.65 });
  assert.deepEqual(summary.confusionMatrix, {
    truePositive: 2,
    falsePositive: 1,
    trueNegative: 5,
    falseNegative: 2,
  });
  assert.equal(summary.inconclusive.count, 3);
  assert.equal(summary.inconclusive.ai, 1);
  assert.equal(summary.inconclusive.real, 2);
  assert.equal(summary.inconclusive.rate, 0.3);
  assert.equal(summary.selective.decided, 7);
  assert.equal(summary.selective.coverage, 0.7);
  assert.equal(summary.selective.correct, 5);
  assert.equal(summary.selective.accuracy, 5 / 7);
  assert.equal(summary.abstentionBounds.aiRecall.min, 0.5);
  assert.equal(summary.abstentionBounds.aiRecall.max, 0.75);
  assert.equal(summary.abstentionBounds.genuineFalsePositiveRate.min, 1 / 6);
  assert.equal(summary.abstentionBounds.genuineFalsePositiveRate.max, 3 / 6);
});

test("reports per-category false-positive rates with Wilson 95% intervals", () => {
  const rows: BenchmarkRow[] = [
    ...Array.from({ length: 25 }, () => row({ category: "camera-photographs", probabilityCalibrated: 0.9 })),
    ...Array.from({ length: 25 }, () => row({ category: "logos-icons", probabilityCalibrated: 0.1 })),
  ];
  const summary = summarizePredictions(rows, { low: 0.35, high: 0.65 });
  const camera = summary.byCategory["camera-photographs"];
  assert.equal(camera.samples, 25);
  assert.equal(camera.genuineFalsePositiveRate, 1);
  assert.ok(camera.genuineFalsePositiveRateInterval);
  assert.ok(camera.genuineFalsePositiveRateInterval.high <= 1);
  assert.ok(camera.genuineFalsePositiveRateInterval.low > 0.8);
  assert.equal(camera.genuineFalsePositiveRateInterval.method, "wilson");

  const logos = summary.byCategory["logos-icons"];
  assert.equal(logos.genuineFalsePositiveRate, 0);
  assert.ok(logos.genuineFalsePositiveRateInterval);
  assert.equal(logos.genuineFalsePositiveRateInterval.low, 0);
  assert.ok(logos.genuineFalsePositiveRateInterval.high > 0.1);
  assert.ok(logos.genuineFalsePositiveRateInterval.high < 0.15);

  // Zero false positives out of 25 still has a non-zero upper bound.
  const interval = wilsonInterval(0, 25);
  assert.ok(interval);
  assert.equal(interval.low, 0);
  assert.ok(Math.abs(interval.high - 0.1332) < 0.001);
  assert.equal(wilsonInterval(0, 0), null);
  assert.throws(() => wilsonInterval(3, 2), /between 0 and total/);
});

test("benchmark runtime dependencies are pinned, not floating", () => {
  const root = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  assert.match(root.dependencies["onnxruntime-node"], /^\d+\.\d+\.\d+$/);
  assert.match(root.devDependencies.sharp, /^\d+\.\d+\.\d+$/);
});

test("five-region aggregation is the documented mean of logits", () => {  assert.equal(aggregateRegionLogits([1, 2, 3, 4, 5], "mean-logit"), 3);
  assert.notEqual(aggregateRegionLogits([1, 2, 3, 4, 100], "mean-logit"), 100);
  assert.throws(() => aggregateRegionLogits([], "mean-logit"), /At least one region/);
  const experiment = readProfile("detectra-v3-vits16-384.json").experiments!["five-region-mean"];
  assert.deepEqual(fiveRegionCrops(1000, 800, experiment), [
    { name: "top-left", left: 0, top: 0, size: 400 },
    { name: "top-right", left: 600, top: 0, size: 400 },
    { name: "bottom-left", left: 0, top: 400, size: 400 },
    { name: "bottom-right", left: 600, top: 400, size: 400 },
    { name: "center", left: 300, top: 200, size: 400 },
  ]);
});

test("benchmark preprocessing reproduces the deployed detector exactly", () => {
  const profile = readProfile("detectra-v3-vits16-384.json");
  const pixels = new Uint8Array([255, 0, 127, 0, 255, 255, 10, 20, 30]);
  const benchmark = normalizeToTensorData(pixels, 3, 1, profile.preprocessing.normalization);
  const deployed = rgbPixelsToTensorData(pixels, 3, 1);
  assert.deepEqual(Array.from(benchmark), Array.from(deployed));
  for (const [width, height] of [
    [1600, 900],
    [300, 900],
    [384, 384],
    [4000, 2000],
  ]) {
    assert.deepEqual(
      shortestEdgeCropPlan(width, height, 440, 384),
      getDetectorCropPlan(width, height),
    );
  }
});

test("accepts unattributed regression fixtures but marks missing audit fields", () => {
  const entries = parseManifest(
    {
      images: [
        { filename: "fixtures/a.jpg", label: "real", fixtureCase: "orientation-6" },
        {
          filename: "fixtures/b.jpg",
          label: "ai",
          source: "https://example.test/b",
          provenance: "fixture",
          license: "CC0",
          originalImageGroup: "fixture:b",
        },
      ],
    },
    path => `/resolved/${path}`,
  );
  assert.equal(entries.length, 2);
  assert.deepEqual(entries[0].missingAuditFields, [
    "source",
    "provenance",
    "license",
    "originalImageGroup",
  ]);
  assert.equal(entries[0].source, "unspecified");
  assert.equal(entries[0].license, "unspecified");
  assert.equal(entries[0].originalImageGroup, "file:fixtures/a.jpg");
  assert.equal(entries[0].category, "ungrouped");
  assert.equal(entries[0].path, "/resolved/fixtures/a.jpg");
  assert.deepEqual(entries[1].missingAuditFields, []);
  assert.equal(entries[1].source, "https://example.test/b");

  // Identity and a binary label remain mandatory.
  assert.throws(
    () => parseManifest({ images: [{ filename: "x.jpg" }] }, path => path),
    /label/,
  );
  assert.throws(
    () => parseManifest({ images: [{ label: "real" }] }, path => path),
    /filename/,
  );
  assert.throws(
    () => parseManifest({ images: [{ filename: "x.jpg", label: "maybe" }] }, path => path),
    /must be ai or real/,
  );
});

test("run metadata is sufficient to rerun and audit the benchmark", () => {
  const profile = readProfile("community-forensics-frontier-2026-08.json");
  const manifest: ManifestEntry[] = [
    {
      filename: "/tmp/a.jpg",
      path: "/tmp/a.jpg",
      source: "https://example.test/a",
      provenance: "fixture",
      license: "CC0",
      originalImageGroup: "group:a",
      label: "real",
      generator: "human-authored/unknown",
      category: "camera-photographs",
      missingAuditFields: [],
    },
    {
      filename: "/tmp/b.jpg",
      path: "/tmp/b.jpg",
      source: "https://example.test/b",
      provenance: "fixture",
      license: "CC0",
      originalImageGroup: "group:b",
      label: "ai",
      generator: "unknown",
      category: "ai-generated",
      missingAuditFields: [],
    },
  ];
  const metadata = buildRunMetadata({
    profile,
    profilePath: "scripts/detector-profiles/community-forensics-frontier-2026-08.json",
    profileSha256: profileHash(profile),
    manifestPath: "/tmp/manifest.json",
    manifestSha256: sha256Hex("manifest"),
    manifest,
    runtime: {
      node: process.version,
      platform: process.platform,
      arch: process.arch,
      onnxruntime: "1.30.0",
      sharp: "0.35.5",
      executionProvider: "cpu",
      graphOptimizationLevel: "all",
    },
    timing: { sessionCreateMs: 1, sessionWarmupMs: 1, coldStartupMs: 2 },
    variantConfigs: { center: { policy: "center-crop", aggregation: "single-logit" } },
  });
  assert.equal(metadata.model.revision, "16db135220b318d811b207db576d90368980b595");
  assert.equal(metadata.model.sha256, profile.model.sha256);
  assert.equal(metadata.model.bytes, 43_778_110);
  assert.equal(metadata.configHash, profileHash(profile));
  assert.equal(metadata.manifest.sha256, sha256Hex("manifest"));
  assert.equal(metadata.manifest.samples, 2);
  assert.deepEqual(metadata.manifest.categories, { "camera-photographs": 1, "ai-generated": 1 });
  assert.deepEqual(metadata.manifest.audit, {
    complete: true,
    entriesMissingFields: 0,
    fields: [],
  });
  assert.equal(metadata.preprocessing.resize.edge, 440);
  assert.equal(metadata.calibration.intercept, -0.7403357915937764);
  assert.equal(metadata.thresholds.high, 0.65);
  assert.ok(metadata.runtime.node);
  assert.ok(metadata.variantConfigs.center);
});
