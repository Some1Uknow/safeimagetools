import assert from "node:assert/strict";
import test from "node:test";
import { boxBlurRgba, blurRadiusForStrength } from "../lib/image-preview.ts";

test("the blur fallback softens detail while preserving constant color and opacity", () => {
  const width = 7;
  const height = 7;
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let offset = 0; offset < pixels.length; offset += 4) {
    pixels[offset] = 18;
    pixels[offset + 1] = 90;
    pixels[offset + 2] = 180;
    pixels[offset + 3] = 255;
  }
  const softened = boxBlurRgba(pixels, width, height, 2);
  for (let offset = 0; offset < softened.length; offset += 4) {
    assert.deepEqual(Array.from(softened.slice(offset, offset + 4)), [18, 90, 180, 255]);
  }

  const impulse = new Uint8ClampedArray(width * height * 4);
  for (let offset = 3; offset < impulse.length; offset += 4) impulse[offset] = 255;
  const center = (3 * width + 3) * 4;
  impulse[center] = 255;
  const spread = boxBlurRgba(impulse, width, height, 1);
  assert.ok(spread[center] > 0 && spread[center] < 255);
  assert.ok(spread[(3 * width + 2) * 4] > 0, "neighboring pixels receive a blurred contribution");
  assert.equal(spread[center + 3], 255);
  assert.equal(spread[(3 * width + 2) * 4 + 3], 255);
});

test("blur strengths and pixel buffers reject invalid dimensions and radii", () => {
  assert.equal(blurRadiusForStrength(0, 100, 80), 0);
  assert.equal(blurRadiusForStrength(40, 100, 80), 3);
  assert.throws(() => blurRadiusForStrength(41, 100, 80), RangeError);
  assert.throws(() => boxBlurRgba(new Uint8ClampedArray(3), 1, 1, 1), RangeError);
  assert.throws(() => boxBlurRgba(new Uint8ClampedArray(4), 1, 1, -1), RangeError);
});
