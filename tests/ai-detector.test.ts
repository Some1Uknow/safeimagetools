import assert from "node:assert/strict";
import test from "node:test";
import {
  AI_DETECTOR_HIGH_THRESHOLD,
  AI_DETECTOR_INPUT_SIZE,
  AI_DETECTOR_CALIBRATION_A,
  AI_DETECTOR_CALIBRATION_B,
  AI_DETECTOR_LOW_THRESHOLD,
  AI_DETECTOR_MAX_BYTES,
  AI_DETECTOR_MAX_RESIZED_PIXELS,
  AI_DETECTOR_MAX_SIDE,
  AI_DETECTOR_MODEL_BYTES,
  AI_DETECTOR_MODEL_SHA256,
  AI_DETECTOR_MODEL_SOURCE,
  AI_DETECTOR_MODEL_URL,
  assessProbability,
  calibrateProbability,
  getDetectorCropPlan,
  rgbPixelsToTensorData,
  sigmoid,
  validateDetectorDimensions,
} from "../lib/ai-detector.ts";

test("keeps Detectra model identity pinned and the input contract explicit", () => {
  assert.match(AI_DETECTOR_MODEL_URL, /^\/models\/detectra-v3-vits16-384-[0-9a-f]{40}\.onnx$/);
  assert.match(AI_DETECTOR_MODEL_SOURCE, /\/Vontra\/detectra-v1\/resolve\/[0-9a-f]{40}\/model\.onnx$/);
  assert.equal(AI_DETECTOR_MODEL_SHA256.length, 64);
  assert.equal(AI_DETECTOR_MODEL_BYTES, 43_684_258);
  assert.equal(AI_DETECTOR_INPUT_SIZE, 384);
});

test("plans a shortest-edge resize and centered 384px crop", () => {
  assert.deepEqual(getDetectorCropPlan(1600, 900), {
    width: 782,
    height: 440,
    left: 199,
    top: 28,
  });
  assert.deepEqual(getDetectorCropPlan(300, 900), {
    width: 440,
    height: 1320,
    left: 28,
    top: 468,
  });
  assert.throws(() => getDetectorCropPlan(0, 100), /dimensions are not valid/);
});

test("converts RGBA pixels to planar ImageNet-normalized RGB floats", () => {
  const output = rgbPixelsToTensorData(new Uint8Array([255, 0, 127, 255, 0, 255, 255, 10]), 2, 1);
  assert.equal(output.length, 6);
  assert.ok(Math.abs(output[0] - (1 - 0.485) / 0.229) < 0.00001);
  assert.ok(Math.abs(output[1] - (0 - 0.485) / 0.229) < 0.00001);
  assert.ok(Math.abs(output[2] - (0 - 0.456) / 0.224) < 0.00001);
  assert.ok(Math.abs(output[3] - (1 - 0.456) / 0.224) < 0.00001);
  assert.ok(Math.abs(output[4] - ((127 / 255) - 0.406) / 0.225) < 0.00001);
  assert.ok(Math.abs(output[5] - (1 - 0.406) / 0.225) < 0.00001);
  assert.throws(() => rgbPixelsToTensorData(new Uint8Array(2), 1, 1), /pixels are incomplete/);
});

test("maps logits and display bands without presenting them as certainty", () => {
  assert.equal(sigmoid(0), 0.5);
  assert.ok(sigmoid(20) > 0.999);
  assert.ok(sigmoid(-20) < 0.001);
  assert.equal(assessProbability(AI_DETECTOR_LOW_THRESHOLD), "real-like");
  assert.equal(assessProbability(AI_DETECTOR_HIGH_THRESHOLD), "ai-like");
  assert.equal(assessProbability(0.5), "inconclusive");
});

test("applies the published Detectra calibration separately from raw probability", () => {
  assert.equal(AI_DETECTOR_CALIBRATION_A, 1.121656);
  assert.equal(AI_DETECTOR_CALIBRATION_B, 0.506874);
  assert.ok(Math.abs(calibrateProbability(0) - 0.6240733816797612) < 1e-15);
  assert.equal(assessProbability(calibrateProbability(0)), "inconclusive");
});

test("rejects unsafe dimensions and byte sizes before model loading", () => {
  assert.equal(validateDetectorDimensions(AI_DETECTOR_MAX_BYTES, 4000, 4000), null);
  assert.match(validateDetectorDimensions(AI_DETECTOR_MAX_BYTES + 1, 100, 100)!, /25 MB/);
  assert.match(validateDetectorDimensions(1, AI_DETECTOR_MAX_SIDE + 1, 1)!, /12,000/);
  assert.match(validateDetectorDimensions(1, 5000, 5000)!, /24-megapixel/);
  assert.equal(validateDetectorDimensions(1, 12_000, 1), "This image has an aspect ratio too extreme for safe browser processing.");
  assert.ok(AI_DETECTOR_MAX_RESIZED_PIXELS > AI_DETECTOR_INPUT_SIZE ** 2);
});

test("keeps the Frontier ensemble model pinned with its official calibration", async () => {
  const detector = await import("../lib/ai-detector.ts");
  assert.match(detector.FRONTIER_MODEL_URL, /^\/models\/frontier-community-forensics-2026-08-[0-9a-f]{40}\.onnx$/);
  assert.equal(detector.FRONTIER_MODEL_SHA256, "d75791ba2fa59146025d342cfaafa9ddeab24af117642a94f752ee4c1619375d");
  assert.equal(detector.FRONTIER_MODEL_BYTES, 43_778_110);
  // Official Hub calibrator: sigmoid(1.359375 + intercept) must equal 0.65.
  assert.ok(Math.abs(detector.calibrateFrontierProbability(1.359375) - 0.65) < 1e-12);
});

test("plans the five-region grid exactly like the benchmark harness", async () => {
  const detector = await import("../lib/ai-detector.ts");
  const benchmark = await import("../lib/ai-detector-benchmark.ts");
  const experiment = { regionFraction: 0.5, regionOrder: [...detector.AI_DETECTOR_REGION_ORDER], resize: "direct-to-input" as const, interpolation: "bilinear" as const };
  for (const [width, height] of [[1408, 768], [768, 1408], [1024, 1024], [383, 999]]) {
    assert.deepEqual(
      detector.getDetectorFiveRegionPlan(width, height),
      benchmark.fiveRegionCrops(width, height, experiment),
    );
  }
  assert.throws(() => detector.getDetectorFiveRegionPlan(0, 100), /dimensions are not valid/);
});

test("fuses the ensemble mean and recovers the Gemini 0% incident as non-real-like", async () => {
  const detector = await import("../lib/ai-detector.ts");
  // Golden values measured on the incident fixture (Batch 4D.5/4D.7, Node onnxruntime + sharp):
  // Detectra region logits [TL,TR,BL,BR,C] = [-5.546875, -8.21875, -8.515625, -4.671875, -8.0078125],
  // three-region (TL,BR,C) mean logit -6.075520833333333, Frontier center logit 9.203125.
  const detectraProbability = detector.calibrateProbability(-6.075520833333333);
  const frontierProbability = detector.calibrateFrontierProbability(9.203125);
  const fused = detector.fuseEnsembleProbability(detectraProbability, frontierProbability);
  assert.ok(fused > 0.35 && fused < 0.65, `expected inconclusive band, got ${fused}`);
  assert.equal(detector.assessProbability(fused), "inconclusive");
  // The old production path scored this image real-like at 0%.
  assert.equal(detector.assessProbability(detector.calibrateProbability(-7.15)), "real-like");
  assert.ok(Math.abs(detector.logitOf(0.5)) < 1e-12);
});

test("three-region plan is the five-region diagonal plus center", async () => {
  const detector = await import("../lib/ai-detector.ts");
  for (const [width, height] of [[1408, 768], [1024, 1024], [999, 383]]) {
    const three = detector.getDetectorThreeRegionPlan(width, height);
    assert.deepEqual(three.map(region => region.name), ["top-left", "bottom-right", "center"]);
    const five = detector.getDetectorFiveRegionPlan(width, height);
    for (const region of three) {
      assert.deepEqual(region, five.find(candidate => candidate.name === region.name));
    }
  }
});

test("validates detector backend payloads and rejects malformed ones", async () => {
  const detector = await import("../lib/ai-detector.ts");
  const good = {
    rawLogit: 0.0032, probabilityRaw: 0.5011, probabilityCalibrated: 0.5008,
    probabilityAi: 0.5008, assessment: "inconclusive", provider: "backend",
    inferenceMs: 354, width: 1408, height: 768, format: "png",
  };
  const parsed = detector.parseBackendDetectorResult(good);
  assert.ok(parsed);
  assert.equal(parsed.provider, "backend");
  assert.equal(parsed.assessment, "inconclusive");
  // Golden Gemini values from the backend must round-trip unchanged.
  const gemini = { ...good, probabilityCalibrated: 0.500803819824505, probabilityAi: 0.500803819824505 };
  assert.equal(detector.parseBackendDetectorResult(gemini)?.assessment, "inconclusive");
  assert.equal(detector.parseBackendDetectorResult(null), null);
  assert.equal(detector.parseBackendDetectorResult({ ...good, probabilityAi: 0.9, assessment: "ai-like" }), null, "assessment must match score");
  assert.equal(detector.parseBackendDetectorResult({ ...good, format: "gif" }), null);
  assert.equal(detector.parseBackendDetectorResult({ ...good, width: "1408" }), null);
  assert.equal(detector.parseBackendDetectorResult({ ...good, probabilityAi: 1.5 }), null);
});
