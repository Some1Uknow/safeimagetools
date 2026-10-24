import assert from "node:assert/strict";
import test from "node:test";
import { getCoverRect } from "../lib/image-composite.ts";

test("background photo cover geometry fills a landscape canvas and crops vertical overflow", () => {
  assert.deepEqual(getCoverRect(100, 200, 300, 100), { x: 0, y: -250, width: 300, height: 600 });
});

test("background photo cover geometry fills a portrait canvas and crops horizontal overflow", () => {
  assert.deepEqual(getCoverRect(200, 100, 100, 200), { x: -150, y: 0, width: 400, height: 200 });
});

test("background photo cover geometry leaves matching aspect ratios unchanged", () => {
  assert.deepEqual(getCoverRect(1600, 900, 640, 360), { x: 0, y: 0, width: 640, height: 360 });
});

test("background photo cover geometry rejects invalid dimensions", () => {
  assert.throws(() => getCoverRect(0, 200, 100, 100), RangeError);
  assert.throws(() => getCoverRect(100, Number.NaN, 100, 100), RangeError);
});
