import assert from "node:assert/strict";
import test from "node:test";
import {
  createInitialCropRect,
  createCropRectFromDrag,
  getAspectRatioValue,
  hitTestCropHandle,
  resizeCropRect,
} from "../lib/crop.ts";

const bounds = { width: 1000, height: 800 };

test("small mobile crop frames retain a center move target", () => {
  const rect = { x: 1116, y: 16, width: 168, height: 168 };
  assert.equal(hitTestCropHandle(rect, { x: 1200, y: 100 }, 2400 / 342), "move");
});

test("overlapping mobile resize targets choose the nearest corner", () => {
  const rect = { x: 1116, y: 16, width: 168, height: 168 };
  assert.equal(hitTestCropHandle(rect, { x: 1285, y: 185 }, 2400 / 342), "se");
  assert.equal(hitTestCropHandle(rect, { x: 1115, y: 15 }, 2400 / 342), "nw");
});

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

test("resolves 4:5 as a portrait ratio and initializes a bounded frame", () => {
  assert.equal(getAspectRatioValue("4:5"), 4 / 5);

  const rect = createInitialCropRect(
    { naturalWidth: 1600, naturalHeight: 1200, width: 0, height: 0 },
    "4:5",
  );

  assert.ok(rect);
  assert.equal(Math.round((rect.width / rect.height) * 1000), 800);
  assert.ok(rect.x >= 0 && rect.y >= 0);
  assert.ok(rect.x + rect.width <= 1600);
  assert.ok(rect.y + rect.height <= 1200);
});

test("creates and resizes a 4:5 crop without escaping the image bounds", () => {
  const created = createCropRectFromDrag(
    { x: 100, y: 80 },
    { x: 900, y: 780 },
    4 / 5,
    bounds,
  );

  assert.equal(Math.round((created.width / created.height) * 1000), 800);
  assert.ok(created.x + created.width <= bounds.width);
  assert.ok(created.y + created.height <= bounds.height);

  const resized = resizeCropRect(
    { x: 160, y: 100, width: 320, height: 400 },
    "se",
    { x: 80, y: 0 },
    4 / 5,
    bounds,
  );

  assert.equal(resized.x, 160);
  assert.equal(resized.y, 100);
  assert.equal(resized.width, 400);
  assert.equal(resized.height, 500);
  assert.equal(resized.width / resized.height, 4 / 5);
});
