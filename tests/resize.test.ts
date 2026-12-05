import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateAspectLockedDimensions,
  calculateResizeDrawPlan,
  getResizeCanvasBackground,
  getDefaultResizeFormat,
  MAX_RESIZE_DIMENSION,
  RESIZE_PRESETS,
  resizeImage,
  ResizeError,
} from "../lib/resize.ts";

const image = {
  naturalWidth: 1600,
  naturalHeight: 1200,
} as HTMLImageElement;

function makeFile(type: string, name: string) {
  return Object.assign(new Blob([new Uint8Array(1024)], { type }), { name }) as File;
}

function makeEncodedBlob(type: string) {
  return new Blob([new Uint8Array(256)], { type });
}

test("keeps the original aspect ratio when width changes", () => {
  assert.deepEqual(
    calculateAspectLockedDimensions(1600, 1200, "width", 800),
    { width: 800, height: 600 },
  );
});

test("keeps the original aspect ratio when height changes", () => {
  assert.deepEqual(
    calculateAspectLockedDimensions(1600, 1200, "height", 300),
    { width: 400, height: 300 },
  );
});

test("rounds aspect-locked dimensions to whole pixels", () => {
  assert.deepEqual(
    calculateAspectLockedDimensions(4032, 3024, "width", 1080),
    { width: 1080, height: 810 },
  );
});

test("rejects invalid aspect-lock inputs", () => {
  for (const value of [0, -1, Number.NaN, MAX_RESIZE_DIMENSION + 1]) {
    assert.throws(
      () => calculateAspectLockedDimensions(1600, 1200, "width", value),
      (error: unknown) =>
        error instanceof ResizeError && error.code === "invalid-dimensions",
    );
  }

  assert.throws(
    () => calculateAspectLockedDimensions(0, 1200, "width", 800),
    (error: unknown) =>
      error instanceof ResizeError && error.code === "invalid-image",
  );
});

test("uses the exact requested dimensions and output format", async () => {
  const calls: Array<{ width: number; height: number; format: string }> = [];
  const result = await resizeImage({
    image,
    sourceFile: makeFile("image/png", "portrait.png"),
    width: 1080,
    height: 1080,
    format: "png",
    encoder: async ({ width, height, format }) => {
      calls.push({ width, height, format });
      return makeEncodedBlob("image/png");
    },
  });

  assert.deepEqual(calls, [{ width: 1080, height: 1080, format: "png" }]);
  assert.equal(result.width, 1080);
  assert.equal(result.height, 1080);
  assert.equal(result.format, "png");
  assert.equal(result.mimeType, "image/png");
  assert.equal(result.filename, "portrait-1080x1080.png");
  assert.deepEqual(result.resize, {
    originalWidth: 1600,
    originalHeight: 1200,
    outputWidth: 1080,
    outputHeight: 1080,
  });
});

test("calculates a centered crop plan when target proportions differ", () => {
  assert.deepEqual(
    calculateResizeDrawPlan(1600, 1200, 1000, 1000, "crop"),
    {
      sourceX: 200,
      sourceY: 0,
      sourceWidth: 1200,
      sourceHeight: 1200,
      destinationX: 0,
      destinationY: 0,
      destinationWidth: 1000,
      destinationHeight: 1000,
    },
  );
});

test("calculates a centered fit plan that preserves the complete image", () => {
  assert.deepEqual(
    calculateResizeDrawPlan(1600, 1200, 1000, 1000, "fit"),
    {
      sourceX: 0,
      sourceY: 0,
      sourceWidth: 1600,
      sourceHeight: 1200,
      destinationX: 0,
      destinationY: 125,
      destinationWidth: 1000,
      destinationHeight: 750,
    },
  );
});

test("calculates a stretch plan only when stretch is explicitly selected", () => {
  assert.deepEqual(
    calculateResizeDrawPlan(1600, 1200, 1000, 1000, "stretch"),
    {
      sourceX: 0,
      sourceY: 0,
      sourceWidth: 1600,
      sourceHeight: 1200,
      destinationX: 0,
      destinationY: 0,
      destinationWidth: 1000,
      destinationHeight: 1000,
    },
  );
});

test("passes the selected resize mode and fit background to the encoder", async () => {
  const calls: Array<{ mode: string; background: string }> = [];

  await resizeImage({
    image,
    sourceFile: makeFile("image/png", "portrait.png"),
    width: 1000,
    height: 1000,
    format: "png",
    mode: "fit",
    background: "transparent",
    encoder: async ({ mode, background }) => {
      calls.push({ mode, background });
      return makeEncodedBlob("image/png");
    },
  });

  assert.deepEqual(calls, [{ mode: "fit", background: "transparent" }]);
});

test("uses transparent fit padding only for formats that can store transparency", () => {
  assert.equal(getResizeCanvasBackground("png", "transparent"), "transparent");
  assert.equal(getResizeCanvasBackground("webp", "transparent"), "transparent");
  assert.equal(getResizeCanvasBackground("jpeg", "transparent"), "white");
  assert.equal(getResizeCanvasBackground("png", "white"), "white");
});

test("supports exact portrait and widescreen targets without preserving source ratio", async () => {
  for (const [width, height] of [
    [1080, 1920],
    [1920, 1080],
    [512, 512],
  ] as const) {
    const result = await resizeImage({
      image,
      sourceFile: makeFile("image/jpeg", "photo.jpg"),
      width,
      height,
      format: "jpeg",
      encoder: async (options) => {
        assert.equal(options.width, width);
        assert.equal(options.height, height);
        return makeEncodedBlob("image/jpeg");
      },
    });

    assert.equal(result.width, width);
    assert.equal(result.height, height);
    assert.equal(result.filename, `photo-${width}x${height}.jpg`);
  }
});

test("chooses a sensible default output format from MIME type first", () => {
  assert.equal(getDefaultResizeFormat(makeFile("image/jpeg", "photo.png")), "jpeg");
  assert.equal(getDefaultResizeFormat(makeFile("image/webp", "photo.jpg")), "webp");
  assert.equal(getDefaultResizeFormat(makeFile("image/png", "photo.webp")), "png");
  assert.equal(getDefaultResizeFormat(makeFile("", "photo.jpeg")), "jpeg");
  assert.equal(getDefaultResizeFormat(makeFile("", "photo.webp")), "webp");
  assert.equal(getDefaultResizeFormat(makeFile("", "photo.gif")), "png");
});

test("rejects invalid target dimensions before encoding", async () => {
  let encodeCalls = 0;

  for (const [width, height] of [
    [0, 100],
    [-1, 100],
    [100, 0],
    [Number.NaN, 100],
    [MAX_RESIZE_DIMENSION + 1, 100],
  ]) {
    await assert.rejects(
      () =>
        resizeImage({
          image,
          sourceFile: makeFile("image/png", "photo.png"),
          width,
          height,
          format: "png",
          encoder: async () => {
            encodeCalls += 1;
            return makeEncodedBlob("image/png");
          },
        }),
      (error: unknown) =>
        error instanceof ResizeError && error.code === "invalid-dimensions",
    );
  }

  assert.equal(encodeCalls, 0);
});

test("rejects images without usable source dimensions", async () => {
  await assert.rejects(
    () =>
      resizeImage({
        image: { naturalWidth: 0, naturalHeight: 0 } as HTMLImageElement,
        sourceFile: makeFile("image/png", "photo.png"),
        width: 512,
        height: 512,
        format: "png",
        encoder: async () => makeEncodedBlob("image/png"),
      }),
    (error: unknown) =>
      error instanceof ResizeError && error.code === "invalid-image",
  );
});

test("surfaces encoder failures as controlled resize errors", async () => {
  await assert.rejects(
    () =>
      resizeImage({
        image,
        sourceFile: makeFile("image/png", "photo.png"),
        width: 512,
        height: 512,
        format: "png",
        encoder: async () => {
          throw new Error("canvas failed");
        },
      }),
    (error: unknown) =>
      error instanceof ResizeError && error.code === "encoding-failure",
  );
});

test("rejects an encoder that silently falls back to another format", async () => {
  await assert.rejects(
    () =>
      resizeImage({
        image,
        sourceFile: makeFile("image/png", "photo.png"),
        width: 512,
        height: 512,
        format: "webp",
        encoder: async () => makeEncodedBlob("image/png"),
      }),
    (error: unknown) =>
      error instanceof ResizeError && error.code === "unsupported-format",
  );
});

test("ships the intended common-size preset set", () => {
  assert.deepEqual(
    RESIZE_PRESETS.map(({ width, height }) => [width, height]),
    [
      [512, 512],
      [1080, 1080],
      [1080, 1350],
      [1080, 1920],
      [1920, 1080],
      [2560, 1440],
      [3440, 1440],
      [3840, 2160],
      [1200, 628],
    ],
  );
});
