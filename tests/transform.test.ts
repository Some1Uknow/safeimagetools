import assert from "node:assert/strict";
import test from "node:test";
import {
  getDefaultOutputFormat,
  getOutputFilename,
  getTransformedDimensions,
  hasTransform,
  normalizeRotation,
} from "../lib/transform.ts";

const file = (name: string, type: string) => ({ name, type }) as File;

test("normalizes rotation angles to quarter turns", () => {
  assert.equal(normalizeRotation(0), 0);
  assert.equal(normalizeRotation(90), 90);
  assert.equal(normalizeRotation(450), 90);
  assert.equal(normalizeRotation(-90), 270);
  assert.equal(normalizeRotation(45), 0);
});

test("swaps dimensions for quarter turns only", () => {
  assert.deepEqual(getTransformedDimensions(120, 80, 90), { width: 80, height: 120 });
  assert.deepEqual(getTransformedDimensions(120, 80, 270), { width: 80, height: 120 });
  assert.deepEqual(getTransformedDimensions(120, 80, 180), { width: 120, height: 80 });
});

test("detects a selected rotation or flip", () => {
  assert.equal(hasTransform({ rotation: 0, flipX: false, flipY: false }), false);
  assert.equal(hasTransform({ rotation: 90, flipX: false, flipY: false }), true);
  assert.equal(hasTransform({ rotation: 0, flipX: true, flipY: false }), true);
  assert.equal(hasTransform({ rotation: 0, flipX: false, flipY: true }), true);
});

test("uses route-specific output filenames", () => {
  assert.equal(getOutputFilename("portrait.photo.png", "rotate", "png"), "portrait.photo-rotated.png");
  assert.equal(getOutputFilename("portrait.photo.png", "flip", "jpeg"), "portrait.photo-flipped.jpg");
  assert.equal(getOutputFilename("", "flip", "webp"), "image-flipped.webp");
});

test("chooses a safe default output format", () => {
  assert.equal(getDefaultOutputFormat(file("graphic.png", "image/png")), "png");
  assert.equal(getDefaultOutputFormat(file("photo.jpg", "image/jpeg")), "jpeg");
  assert.equal(getDefaultOutputFormat(file("photo.webp", "image/webp")), "webp");
  assert.equal(getDefaultOutputFormat(file("animated.gif", "image/gif")), "png");
});
