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
