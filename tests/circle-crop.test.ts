import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_CIRCLE_CROP,
  getCircleCropOutputSize,
  getCircleCropSourceRect,
  getCircleCropValues,
  getMinimumCircleDiameterPercent,
  MAX_CIRCLE_ZOOM,
  MIN_CIRCLE_DIAMETER_PX,
  MIN_CIRCLE_ZOOM,
} from "../lib/circle-crop.ts";

test("circle crop defaults use a centred square from the shorter side", () => {
  const values = getCircleCropValues({}, 240, 160);
  assert.deepEqual(values, DEFAULT_CIRCLE_CROP);
  assert.deepEqual(getCircleCropSourceRect(values, 240, 160), {
    size: 160,
    sourceX: 40,
    sourceY: 0,
    sourceSize: 160,
  });
  assert.equal(getCircleCropOutputSize(values, 240, 160), 160);
});

test("diameter changes the output size and the sampled square", () => {
  const values = getCircleCropValues({ diameter: 50 }, 240, 160);
  assert.equal(values.diameter, 50);
  assert.equal(getCircleCropOutputSize(values, 240, 160), 80);
  assert.deepEqual(getCircleCropSourceRect(values, 240, 160), {
    size: 80,
    sourceX: 80,
    sourceY: 40,
    sourceSize: 80,
  });
});

test("zoom samples a smaller source region without shrinking the output", () => {
  const values = getCircleCropValues({ diameter: 50, zoom: 2 }, 240, 160);
  assert.equal(getCircleCropOutputSize(values, 240, 160), 80);
  assert.deepEqual(getCircleCropSourceRect(values, 240, 160), {
    size: 80,
    sourceX: 100,
    sourceY: 60,
    sourceSize: 40,
  });
});

test("repositioning clamps the circle inside the source image", () => {
  const close = (actual: number, expected: number) => {
    assert.ok(
      Math.abs(actual - expected) < 1e-9,
      `${actual} was not close to ${expected}`,
    );
  };
  const values = getCircleCropValues(
    { centerX: 0, centerY: 0, diameter: 100 },
    240,
    160,
  );
  close(values.centerX, 100 / 3);
  close(values.centerY, 50);
  assert.deepEqual(getCircleCropSourceRect(values, 240, 160), {
    size: 160,
    sourceX: 0,
    sourceY: 0,
    sourceSize: 160,
  });

  const bottomRight = getCircleCropValues(
    { centerX: 100, centerY: 100, diameter: 50, zoom: 2 },
    240,
    160,
  );
  close(bottomRight.centerX, 100 - 100 / 6);
  close(bottomRight.centerY, 75);
  const bottomRightRect = getCircleCropSourceRect(bottomRight, 240, 160);
  assert.equal(bottomRightRect.size, 80);
  assert.equal(bottomRightRect.sourceSize, 40);
  close(bottomRightRect.sourceX, 180);
  close(bottomRightRect.sourceY, 100);
});

test("keeps the circle at least 32 pixels across on small images", () => {
  assert.equal(getMinimumCircleDiameterPercent(120, 80), 40);
  assert.equal(getMinimumCircleDiameterPercent(4000, 3000), 10);
  const values = getCircleCropValues({ diameter: 1 }, 120, 80);
  assert.equal(values.diameter, 40);
  assert.equal(getCircleCropOutputSize(values, 120, 80), MIN_CIRCLE_DIAMETER_PX);
});

test("clamps persisted settings to valid ranges", () => {
  const values = getCircleCropValues(
    { centerX: "abc", centerY: null, diameter: 500, zoom: 99 },
    400,
    300,
  );
  assert.equal(values.centerX, DEFAULT_CIRCLE_CROP.centerX);
  assert.equal(values.centerY, DEFAULT_CIRCLE_CROP.centerY);
  assert.equal(values.diameter, 100);
  assert.equal(values.zoom, MAX_CIRCLE_ZOOM);

  const tooSmall = getCircleCropValues({ zoom: 0, diameter: -20 }, 400, 300);
  assert.equal(tooSmall.zoom, MIN_CIRCLE_ZOOM);
  assert.equal(tooSmall.diameter, (MIN_CIRCLE_DIAMETER_PX / 300) * 100);
});

test("never samples outside the image for any supported position", () => {
  for (const [width, height] of [
    [1, 1],
    [33, 97],
    [240, 160],
    [4000, 3000],
    [3000, 4000],
  ]) {
    const minimumDiameter = getMinimumCircleDiameterPercent(width, height);
    for (const centerX of [0, 25, 50, 75, 100]) {
      for (const centerY of [0, 25, 50, 75, 100]) {
        for (const diameter of [minimumDiameter, 50, 100]) {
          for (const zoom of [MIN_CIRCLE_ZOOM, 2, MAX_CIRCLE_ZOOM]) {
            const values = getCircleCropValues(
              { centerX, centerY, diameter, zoom },
              width,
              height,
            );
            const rect = getCircleCropSourceRect(values, width, height);
            assert.ok(rect.sourceX >= 0, `${width}x${height} x underflow`);
            assert.ok(rect.sourceY >= 0, `${width}x${height} y underflow`);
            assert.ok(
              rect.sourceX + rect.sourceSize <= width + 1e-9,
              `${width}x${height} x overflow`,
            );
            assert.ok(
              rect.sourceY + rect.sourceSize <= height + 1e-9,
              `${width}x${height} y overflow`,
            );
            assert.ok(rect.sourceSize >= 1);
            assert.ok(rect.size >= 1);
            assert.ok(rect.size <= Math.min(width, height));
          }
        }
      }
    }
  }
});

test("rounds the square output to whole pixels", () => {
  assert.equal(getCircleCropOutputSize(DEFAULT_CIRCLE_CROP, 101, 67), 67);
  assert.equal(
    getCircleCropOutputSize({ ...DEFAULT_CIRCLE_CROP, diameter: 33 }, 101, 67),
    22,
  );
  assert.equal(
    getCircleCropOutputSize({ ...DEFAULT_CIRCLE_CROP, diameter: 100 }, 1, 1000),
    1,
  );
});
