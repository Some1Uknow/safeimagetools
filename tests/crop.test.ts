import assert from "node:assert/strict";
import test from "node:test";
import {
  createCropRectFromDrag,
  resizeCropRect,
} from "../lib/crop.ts";

const bounds = { width: 1000, height: 800 };

test("creates a freeform crop inside the image bounds", () => {
  const rect = createCropRectFromDrag({ x: 900, y: 700 }, { x: 200, y: 100 }, null, bounds);

  assert.deepEqual(rect, {
    x: 200,
    y: 100,
    width: 700,
    height: 600,
  });
});

test("creates a ratio-locked crop without exceeding the image", () => {
  const rect = createCropRectFromDrag({ x: 100, y: 100 }, { x: 980, y: 760 }, 1, bounds);

  assert.equal(rect.x, 100);
  assert.equal(rect.y, 100);
  assert.equal(rect.width, 700);
  assert.equal(rect.height, 700);
  assert.equal(rect.x + rect.width <= bounds.width, true);
  assert.equal(rect.y + rect.height <= bounds.height, true);
});

test("moves a crop frame while keeping it inside the image", () => {
  const rect = resizeCropRect(
    { x: 100, y: 120, width: 400, height: 300 },
    "move",
    { x: 700, y: 500 },
    null,
    bounds,
  );

  assert.deepEqual(rect, {
    x: 600,
    y: 500,
    width: 400,
    height: 300,
  });
});

test("resizes a corner with a locked aspect ratio from the opposite anchor", () => {
  const rect = resizeCropRect(
    { x: 200, y: 150, width: 400, height: 300 },
    "se",
    { x: 100, y: 40 },
    4 / 3,
    bounds,
  );

  assert.equal(rect.x, 200);
  assert.equal(rect.y, 150);
  assert.equal(rect.width, 500);
  assert.equal(rect.height, 375);
  assert.equal(rect.width / rect.height, 4 / 3);
});

test("clamps an edge resize and preserves the ratio", () => {
  const rect = resizeCropRect(
    { x: 100, y: 100, width: 400, height: 300 },
    "e",
    { x: 900, y: 0 },
    4 / 3,
    bounds,
  );

  assert.equal(rect.x, 100);
  assert.equal(rect.x + rect.width <= bounds.width, true);
  assert.equal(rect.y >= 0, true);
  assert.equal(rect.y + rect.height <= bounds.height, true);
  assert.equal(Math.round((rect.width / rect.height) * 1000), 1333);
});
