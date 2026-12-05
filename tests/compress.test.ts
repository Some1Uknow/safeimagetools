import assert from "node:assert/strict";
import test from "node:test";
import {
  COMPRESSION_PRESETS_KB,
  compressImageToTarget,
  CompressionError,
  getDefaultCompressionFormat,
  getInitialCompressionTargetKb,
  isValidCompressionTargetKb,
  MAX_RESIZE_ROUNDS,
  MAX_QUALITY_SEARCH_ITERATIONS,
  MIN_COMPRESSION_TARGET_KB,
  parseCompressionTargetKb,
} from "../lib/compress.ts";

const image = {
  naturalWidth: 1200,
  naturalHeight: 800,
} as HTMLImageElement;

test("keeps the small compression presets and adds larger upload targets", () => {
  assert.deepEqual(COMPRESSION_PRESETS_KB, [20, 50, 100, 200, 500, 1024, 5120, 8192, 10240, 20480]);
});

function makeFile(size: number, type: string, name: string) {
  return Object.assign(
    new Blob([new Uint8Array(size)], { type }),
    { name },
  ) as File;
}

function makeEncodedBlob(size: number, type: string) {
  return new Blob([new Uint8Array(size)], { type });
}

test("keeps full dimensions and maximum quality when the first encode fits", async () => {
  const sourceFile = makeFile(500_000, "image/jpeg", "portrait.jpg");
  const calls: Array<{ width: number; height: number; quality: number }> = [];

  const result = await compressImageToTarget({
    image,
    sourceFile,
    targetBytes: 100 * 1024,
    format: "jpeg",
    encoder: async ({ width, height, quality }) => {
      calls.push({ width, height, quality });
      return makeEncodedBlob(80 * 1024, "image/jpeg");
    },
  });

  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0], { width: 1200, height: 800, quality: 1 });
  assert.equal(result.blob.size, 80 * 1024);
  assert.equal(result.width, 1200);
  assert.equal(result.height, 800);
  assert.equal(result.filename, "portrait-compressed.jpg");
  assert.equal(result.compression.resized, false);
  assert.equal(result.compression.quality, 1);
  assert.equal(result.compression.alreadyUnderTarget, false);
  assert.ok(result.blob.size <= result.compression.targetBytes);
});

test("keeps a focused compression target fixed regardless of source file size", () => {
  assert.equal(
    getInitialCompressionTargetKb(makeFile(2_000_000, "image/jpeg", "large.jpg"), 50),
    50,
  );
  assert.equal(
    getInitialCompressionTargetKb(makeFile(10_000, "image/jpeg", "small.jpg"), 50),
    50,
  );
  assert.equal(
    getInitialCompressionTargetKb(makeFile(160 * 1024, "image/jpeg", "large.jpg")),
    100,
  );
});

test("keeps a 50,000-byte upload ceiling", async () => {
  const sourceFile = makeFile(600_000, "image/jpeg", "photo.jpg");
  const targetKb = getInitialCompressionTargetKb(sourceFile, 50);
  const targetBytes = 50_000;

  const result = await compressImageToTarget({
    image,
    sourceFile,
    targetBytes,
    format: "jpeg",
    encoder: async ({ quality }) =>
      makeEncodedBlob(
        Math.ceil(10 * 1024 + quality * 50 * 1024),
        "image/jpeg",
      ),
  });

  assert.equal(targetKb, 50);
  assert.equal(result.compression.targetBytes, 50_000);
  assert.ok(result.blob.size <= targetBytes);
  assert.equal(result.format, "jpeg");
});

test("returns the original same-format file when it is already below the target", async () => {
  const sourceFile = makeFile(70 * 1024, "image/jpeg", "portrait.jpg");
  let encodeCalls = 0;

  const result = await compressImageToTarget({
    image,
    sourceFile,
    targetBytes: 100 * 1024,
    format: "jpeg",
    encoder: async () => {
      encodeCalls += 1;
      return makeEncodedBlob(1, "image/jpeg");
    },
  });

  assert.equal(encodeCalls, 0);
  assert.equal(result.blob, sourceFile);
  assert.equal(result.compression.outputBytes, 70 * 1024);
  assert.equal(result.compression.quality, null);
  assert.equal(result.compression.alreadyUnderTarget, true);
  assert.equal(result.filename, "portrait-compressed.jpg");
});

test("does not trust a misleading extension over an image MIME type", async () => {
  let encodeCalls = 0;

  const result = await compressImageToTarget({
    image,
    sourceFile: makeFile(70 * 1024, "image/png", "portrait.jpg"),
    targetBytes: 100 * 1024,
    format: "jpeg",
    encoder: async () => {
      encodeCalls += 1;
      return makeEncodedBlob(80 * 1024, "image/jpeg");
    },
  });

  assert.equal(encodeCalls, 1);
  assert.equal(result.compression.alreadyUnderTarget, false);
  assert.equal(result.filename, "portrait-compressed.jpg");
});

test("binary-searches for the highest quality that stays within the target", async () => {
  const sourceFile = makeFile(500_000, "image/jpeg", "portrait.jpg");
  const calls: number[] = [];

  const result = await compressImageToTarget({
    image,
    sourceFile,
    targetBytes: 100 * 1024,
    format: "jpeg",
    encoder: async ({ quality }) => {
      calls.push(quality);
      return makeEncodedBlob(
        Math.ceil(40 * 1024 + quality * 100 * 1024),
        "image/jpeg",
      );
    },
  });

  assert.equal(calls.length, 2 + MAX_QUALITY_SEARCH_ITERATIONS);
  assert.ok(result.compression.quality !== null);
  assert.ok(result.compression.quality > 0.59);
  assert.ok(result.compression.quality < 0.62);
  assert.ok(result.blob.size <= 100 * 1024);
  assert.equal(result.compression.resized, false);
});

test("reduces dimensions only after minimum quality cannot meet the target", async () => {
  const sourceFile = makeFile(4_000_000, "image/jpeg", "phone-photo.jpg");

  const result = await compressImageToTarget({
    image: {
      naturalWidth: 4000,
      naturalHeight: 3000,
    } as HTMLImageElement,
    sourceFile,
    targetBytes: 20 * 1024,
    format: "jpeg",
    encoder: async ({ width, height, quality }) => {
      const estimatedBytes = Math.ceil(width * height * (0.0016 + quality * 0.002));
      return makeEncodedBlob(estimatedBytes, "image/jpeg");
    },
  });

  assert.ok(result.blob.size <= 20 * 1024);
  assert.equal(result.compression.resized, true);
  assert.ok(result.width < 4000);
  assert.ok(result.height < 3000);
  assert.equal(Math.round((result.width / result.height) * 1000), 1333);
  assert.equal(result.compression.originalWidth, 4000);
  assert.equal(result.compression.originalHeight, 3000);
});

test("parses and validates mobile target-size field values", () => {
  assert.equal(parseCompressionTargetKb(""), null);
  assert.equal(parseCompressionTargetKb("   "), null);
  assert.equal(parseCompressionTargetKb("abc"), null);
  assert.equal(parseCompressionTargetKb("12,5"), null);
  assert.equal(parseCompressionTargetKb("50"), 50);
  assert.equal(parseCompressionTargetKb("3"), 3);
  assert.equal(isValidCompressionTargetKb(Number.NaN), false);
  assert.equal(isValidCompressionTargetKb(0), false);
  assert.equal(isValidCompressionTargetKb(4), false);
  assert.equal(isValidCompressionTargetKb(MIN_COMPRESSION_TARGET_KB), true);
  assert.equal(isValidCompressionTargetKb(100), true);
});

test("rejects invalid target sizes before encoding", async () => {
  const sourceFile = makeFile(100_000, "image/jpeg", "portrait.jpg");
  let encodeCalls = 0;

  for (const targetBytes of [0, -1, Number.NaN, 4 * 1024]) {
    await assert.rejects(
      () =>
        compressImageToTarget({
          image,
          sourceFile,
          targetBytes,
          format: "jpeg",
          encoder: async () => {
            encodeCalls += 1;
            return makeEncodedBlob(1, "image/jpeg");
          },
        }),
      (error: unknown) =>
        error instanceof CompressionError && error.code === "invalid-target",
    );
  }

  assert.equal(encodeCalls, 0);
});

test("surfaces encoder failures as controlled compression errors", async () => {
  await assert.rejects(
    () =>
      compressImageToTarget({
        image,
        sourceFile: makeFile(200_000, "image/jpeg", "portrait.jpg"),
        targetBytes: 100 * 1024,
        format: "jpeg",
        encoder: async () => {
          throw new Error("canvas failed");
        },
      }),
    (error: unknown) =>
      error instanceof CompressionError && error.code === "encoding-failure",
  );
});

test("rejects an encoder that silently falls back to another format", async () => {
  await assert.rejects(
    () =>
      compressImageToTarget({
        image,
        sourceFile: makeFile(200_000, "image/png", "portrait.png"),
        targetBytes: 100 * 1024,
        format: "webp",
        encoder: async () => makeEncodedBlob(80 * 1024, "image/png"),
      }),
    (error: unknown) =>
      error instanceof CompressionError && error.code === "unsupported-format",
  );
});

test("rejects images without usable dimensions", async () => {
  await assert.rejects(
    () =>
      compressImageToTarget({
        image: { naturalWidth: 0, naturalHeight: 0 } as HTMLImageElement,
        sourceFile: makeFile(200_000, "image/jpeg", "portrait.jpg"),
        targetBytes: 100 * 1024,
        format: "jpeg",
        encoder: async () => makeEncodedBlob(80 * 1024, "image/jpeg"),
      }),
    (error: unknown) =>
      error instanceof CompressionError && error.code === "invalid-image",
  );
});

test("never reports success above the target and exits impossible searches", async () => {
  let encodeCalls = 0;

  await assert.rejects(
    () =>
      compressImageToTarget({
        image,
        sourceFile: makeFile(4_000_000, "image/jpeg", "phone-photo.jpg"),
        targetBytes: 5 * 1024,
        format: "jpeg",
        encoder: async () => {
          encodeCalls += 1;
          return makeEncodedBlob(7000, "image/jpeg");
        },
      }),
    (error: unknown) =>
      error instanceof CompressionError && error.code === "impossible-target",
  );

  assert.ok(
    encodeCalls <= (2 + MAX_QUALITY_SEARCH_ITERATIONS) * (MAX_RESIZE_ROUNDS + 1),
  );
});

test("uses the selected WebP format and source basename", async () => {
  const result = await compressImageToTarget({
    image,
    sourceFile: makeFile(500_000, "image/png", "portrait.png"),
    targetBytes: 100 * 1024,
    format: "webp",
    encoder: async () => makeEncodedBlob(80 * 1024, "image/webp"),
  });

  assert.equal(result.format, "webp");
  assert.equal(result.mimeType, "image/webp");
  assert.equal(result.filename, "portrait-compressed.webp");
  assert.ok(result.blob.size <= result.compression.targetBytes);
});

test("keeps dimensions close to the original for a minimum-quality near miss", async () => {
  const sourceFile = makeFile(500_000, "image/jpeg", "portrait.jpg");
  const targetBytes = 100 * 1024;

  const result = await compressImageToTarget({
    image,
    sourceFile,
    targetBytes,
    format: "jpeg",
    encoder: async ({ width, height, quality }) => {
      const areaRatio = (width * height) / (1200 * 800);
      const estimatedBytes = Math.ceil(
        101 * 1024 * areaRatio + (quality - 0.1) * 50 * 1024,
      );
      return makeEncodedBlob(estimatedBytes, "image/jpeg");
    },
  });

  assert.ok(result.blob.size <= targetBytes);
  assert.equal(result.compression.resized, true);
  assert.ok(result.width >= 1180, `width fell too far: ${result.width}`);
  assert.ok(result.height >= 786, `height fell too far: ${result.height}`);
  assert.equal(Math.round((result.width / result.height) * 1000), 1500);
});

test("never reduces below a 64px short-edge floor", async () => {
  for (const { label, width, height } of [
    { label: "landscape", width: 4000, height: 2250 },
    { label: "portrait", width: 2250, height: 4000 },
    { label: "extreme landscape", width: 10000, height: 100 },
  ]) {
    const dimensions: Array<{ width: number; height: number }> = [];

    await assert.rejects(
      () =>
        compressImageToTarget({
          image: { naturalWidth: width, naturalHeight: height } as HTMLImageElement,
          sourceFile: makeFile(4_000_000, "image/jpeg", `${label}.jpg`),
          targetBytes: 5 * 1024,
          format: "jpeg",
          encoder: async ({ width: encodedWidth, height: encodedHeight }) => {
            dimensions.push({ width: encodedWidth, height: encodedHeight });
            return makeEncodedBlob(7000, "image/jpeg");
          },
        }),
      (error: unknown) =>
        error instanceof CompressionError && error.code === "impossible-target",
    );

    assert.ok(dimensions.length > 0, `${label} did not attempt an encode`);
    assert.ok(
      dimensions.every(({ width: encodedWidth, height: encodedHeight }) =>
        Math.min(encodedWidth, encodedHeight) >= 64,
      ),
      `${label} dropped below the short-edge floor`,
    );
    const finalDimensions = dimensions.at(-1);
    assert.ok(finalDimensions, `${label} did not record a final encode`);
    assert.equal(Math.min(finalDimensions.width, finalDimensions.height), 64, label);
    assert.ok(
      Math.abs(
        finalDimensions.width / finalDimensions.height - width / height,
      ) < 0.03,
      `${label} changed the aspect ratio too much`,
    );
  }
});

test("preserves JPEG, PNG and WebP compression defaults", () => {
  assert.equal(
    getDefaultCompressionFormat(makeFile(10, "image/jpeg", "photo.jpg")),
    "jpeg",
  );
  assert.equal(
    getDefaultCompressionFormat(makeFile(10, "image/webp", "photo.webp")),
    "webp",
  );
  assert.equal(
    getDefaultCompressionFormat(makeFile(10, "image/png", "transparent.png")),
    "png",
  );
  assert.equal(
    getDefaultCompressionFormat(makeFile(10, "image/avif", "photo.avif")),
    "png",
  );
});

 test("PNG compression resizes instead of converting or searching lossy quality", async () => {
  const sourceFile = makeFile(500_000, "image/png", "transparent.png");
  const calls: number[] = [];
  const result = await compressImageToTarget({ image, sourceFile, targetBytes: 50 * 1024, format: "png", encoder: async ({ width, height, format }) => {
    assert.equal(format, "png"); calls.push(width);
    return makeEncodedBlob(Math.ceil(width * height / 4), "image/png");
  }});
  assert.equal(result.mimeType, "image/png");
  assert.equal(result.filename, "transparent-compressed.png");
  assert.ok(result.blob.size <= 50 * 1024);
  assert.ok(result.compression.resized);
  assert.equal(new Set(calls).size, calls.length);
});

test("finds the largest feasible dimensions instead of dropping to the floor", async () => {
  const sourceFile = makeFile(1_441_214, "image/png", "detail.png");

  const result = await compressImageToTarget({
    image: { naturalWidth: 800, naturalHeight: 600 } as HTMLImageElement,
    sourceFile,
    targetBytes: 100 * 1024,
    format: "jpeg",
    encoder: async ({ width, height, quality }) => {
      const areaRatio = (width * height) / (800 * 600);
      const estimatedBytes = Math.ceil(
        800 * 600 * areaRatio * (0.35 + quality * 0.65),
      );
      return makeEncodedBlob(estimatedBytes, "image/jpeg");
    },
  });

  assert.ok(result.blob.size <= 100 * 1024);
  assert.equal(result.compression.resized, true);
  assert.ok(
    Math.min(result.width, result.height) > 64,
    `short edge fell to the floor: ${result.width}x${result.height}`,
  );
  assert.ok(
    result.width >= 540,
    `width fell too far: ${result.width}x${result.height}`,
  );
  assert.ok(
    result.height >= 400,
    `height fell too far: ${result.width}x${result.height}`,
  );
  assert.ok(result.blob.size >= 90 * 1024, "did not use the available budget");
});

 test("quality search uses nearly all available target bytes without exceeding it", async () => {
  const result = await compressImageToTarget({ image, sourceFile: makeFile(500_000, "image/jpeg", "photo.jpg"), targetBytes: 50 * 1024, format: "jpeg", encoder: async ({ quality }) => makeEncodedBlob(Math.ceil(quality * 100 * 1024), "image/jpeg") });
  assert.ok(result.blob.size <= 50 * 1024);
  assert.ok(result.blob.size >= 49.8 * 1024);
  assert.equal(result.compression.resized, false);
});
