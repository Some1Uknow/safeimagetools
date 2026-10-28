import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import test from "node:test";
import { convertImage } from "../lib/convert-image.ts";
import {
  PREMIUM_BATCH_MAX_FILES,
  isBatchItemPremiumLocked,
  FREE_BATCH_MAX_FILES,
  getBatchRetainedFileLimitError,
  getBatchZipBudgetError,
  getBatchFileLimit,
  getFreeSelectionError,
  getInputResourceError,
  getOutputResourceError,
  MAX_BATCH_INPUT_BYTES,
  MAX_BATCH_RETAINED_FILES,
  MAX_BATCH_OUTPUT_BYTES,
  MAX_BATCH_ZIP_INPUT_BYTES,
} from "../lib/batch/limits.ts";
import {
  calculateBatchResizeDimensions,
  processBatchItem,
  isBatchItemNoChange,
} from "../lib/batch/operations.ts";
import {
  detectBatchFileSignature,
  preflightBatchFile,
} from "../lib/batch/preflight.ts";
import { createUniqueBatchFilename, sanitizeBatchFilename } from "../lib/batch/filenames.ts";
import { createBatchArchive } from "../lib/batch/archive.ts";
import { runSequentialBatch } from "../lib/batch/queue.ts";
import { getBatchCreditPlan } from "../lib/batch/credit-tariff.ts";
import { createBatchFingerprint } from "../lib/batch/fingerprint.ts";
import type { BatchResizeSettings } from "../lib/batch/types.ts";

function makeFile(bytes: Uint8Array, name = "image.png", type = "image/png") {
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  return Object.assign(new Blob([copy], { type }), { name }) as File;
}

function fakeImage(width: number, height: number) {
  return { naturalWidth: width, naturalHeight: height, width, height } as HTMLImageElement;
}

function pngHeader(width: number, height: number) {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  bytes.set([0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52], 8);
  new DataView(bytes.buffer).setUint32(16, width, false);
  new DataView(bytes.buffer).setUint32(20, height, false);
  bytes.set([8, 6, 0, 0, 0], 24);
  return bytes;
}

function jpegHeader(width: number, height: number, metadataBytes = 0) {
  const frame = new Uint8Array([
    0xff, 0xd8,
    0xff, 0xc0, 0x00, 0x0b,
    8, height >> 8, height & 0xff, width >> 8, width & 0xff,
    1, 1, 0x11, 0,
  ]);
  if (metadataBytes === 0) return frame;
  const appLength = metadataBytes + 2;
  const bytes = new Uint8Array(frame.byteLength + metadataBytes + 4);
  bytes.set(frame.subarray(0, 2), 0);
  bytes.set([0xff, 0xe1, appLength >> 8, appLength & 0xff], 2);
  bytes.set(frame.subarray(2), metadataBytes + 6);
  return bytes;
}

function webpHeader(width: number, height: number) {
  const bytes = new Uint8Array(30);
  bytes.set([0x52, 0x49, 0x46, 0x46], 0);
  new DataView(bytes.buffer).setUint32(4, 22, true);
  bytes.set([0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x58], 8);
  new DataView(bytes.buffer).setUint32(16, 10, true);
  bytes[24] = (width - 1) & 0xff;
  bytes[25] = ((width - 1) >> 8) & 0xff;
  bytes[26] = ((width - 1) >> 16) & 0xff;
  bytes[27] = (height - 1) & 0xff;
  bytes[28] = ((height - 1) >> 8) & 0xff;
  bytes[29] = ((height - 1) >> 16) & 0xff;
  return bytes;
}

function simpleWebpHeader(chunk: "VP8 " | "VP8L", width: number, height: number) {
  const payload = chunk === "VP8 "
    ? new Uint8Array([0, 0, 0, 0x9d, 0x01, 0x2a, width & 0xff, (width >> 8) & 0x3f, height & 0xff, (height >> 8) & 0x3f])
    : new Uint8Array([
      0x2f,
      (width - 1) & 0xff,
      (((width - 1) >> 8) & 0x3f) | (((height - 1) & 0x03) << 6),
      ((height - 1) >> 2) & 0xff,
      ((height - 1) >> 10) & 0x0f,
    ]);
  const paddedSize = payload.byteLength + (payload.byteLength % 2);
  const bytes = new Uint8Array(12 + 8 + paddedSize);
  bytes.set([0x52, 0x49, 0x46, 0x46], 0);
  new DataView(bytes.buffer).setUint32(4, bytes.byteLength - 8, true);
  bytes.set([0x57, 0x45, 0x42, 0x50], 8);
  bytes.set(Array.from(chunk, (character) => character.charCodeAt(0)), 12);
  new DataView(bytes.buffer).setUint32(16, payload.byteLength, true);
  bytes.set(payload, 20);
  return bytes;
}

test("detects content signatures for supported image formats, regardless of filename", () => {
  assert.deepEqual(detectBatchFileSignature(new Uint8Array([0xff, 0xd8, 0xff, 0, 1])), { format: "jpeg", animated: false });
  assert.deepEqual(detectBatchFileSignature(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), { format: "png", animated: false });
  const webp = new Uint8Array(20);
  webp.set([82, 73, 70, 70], 0);
  webp.set([87, 69, 66, 80], 8);
  webp.set([86, 80, 56, 32], 12);
  assert.deepEqual(detectBatchFileSignature(webp), { format: "webp", animated: false });
  assert.deepEqual(detectBatchFileSignature(new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61])), { format: null, animated: false });
});

test("rejects animated WebP and APNG instead of silently processing a frame", () => {
  const extendedWebp = new Uint8Array(30);
  extendedWebp.set([82, 73, 70, 70], 0);
  extendedWebp.set([87, 69, 66, 80], 8);
  extendedWebp.set([86, 80, 56, 88], 12);
  extendedWebp[20] = 0x02;
  assert.deepEqual(detectBatchFileSignature(extendedWebp), { format: "webp", animated: true });

  const apng = new Uint8Array(40);
  apng.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  apng.set([0, 0, 0, 8], 8);
  apng.set([73, 72, 68, 82], 12);
  apng.set([0, 0, 0, 0], 20);
  apng.set([0, 0, 0, 0], 24);
  apng.set([97, 99, 84, 76], 32);
  assert.deepEqual(detectBatchFileSignature(apng), { format: "png", animated: true });
});

test("preflight keeps signature and decode errors isolated and always releases decoded images", async () => {
  let decodeCalls = 0;
  const unsupported = makeFile(new Uint8Array([1, 2, 3]), "bad.gif", "image/gif");
  await assert.rejects(
    preflightBatchFile(unsupported, { decode: async () => { decodeCalls += 1; throw new Error("must not decode"); } }),
    /static JPG, PNG, or WebP/,
  );
  assert.equal(decodeCalls, 0);

  const png = makeFile(pngHeader(240, 160));
  let released = 0;
  const result = await preflightBatchFile(png, {
    decode: async () => ({ image: fakeImage(240, 160), width: 240, height: 160, release: () => { released += 1; } }),
    createThumbnail: async (_image, width, height) => `${width}x${height}`,
  });
  assert.deepEqual(result, { format: "png", width: 240, height: 160, thumbnailUrl: "240x160" });
  assert.equal(released, 1);

  await assert.rejects(preflightBatchFile(makeFile(new Uint8Array(MAX_BATCH_INPUT_BYTES + 1))), /32 MB/);
  assert.equal(released, 1);

  await assert.rejects(
    preflightBatchFile(png, {
      decode: async () => ({ image: fakeImage(6001, 4000), width: 6001, height: 4000, release: () => { released += 1; } }),
      createThumbnail: async () => { throw new Error("not reached"); },
    }),
    /24-megapixel/,
  );
  assert.equal(released, 2);
});

test("oversized PNG, JPEG, and WebP headers are rejected before full decode", async () => {
  const cases = [
    { name: "oversized.png", bytes: pngHeader(6001, 4000), type: "image/png" },
    { name: "oversized.jpg", bytes: jpegHeader(6001, 4000, 60_000), type: "image/jpeg" },
    { name: "oversized.webp", bytes: webpHeader(6001, 4000), type: "image/webp" },
  ];
  for (const image of cases) {
    let decodeCalls = 0;
    await assert.rejects(
      preflightBatchFile(makeFile(image.bytes, image.name, image.type), {
        decode: async () => { decodeCalls += 1; throw new Error("full decoder must not run"); },
      }),
      /24-megapixel/,
      image.name,
    );
    assert.equal(decodeCalls, 0, `${image.name} must be rejected before decode`);
  }
});

test("normal validated PNG, JPEG, and WebP headers still reach the full decoder", async () => {
  const cases = [
    { name: "normal.png", bytes: pngHeader(640, 480), type: "image/png", format: "png" },
    { name: "normal.jpg", bytes: jpegHeader(640, 480), type: "image/jpeg", format: "jpeg" },
    { name: "normal.webp", bytes: webpHeader(640, 480), type: "image/webp", format: "webp" },
    { name: "lossy.webp", bytes: simpleWebpHeader("VP8 ", 640, 480), type: "image/webp", format: "webp" },
    { name: "lossless.webp", bytes: simpleWebpHeader("VP8L", 640, 480), type: "image/webp", format: "webp" },
  ] as const;
  for (const image of cases) {
    let decodeCalls = 0;
    const result = await preflightBatchFile(makeFile(image.bytes, image.name, image.type), {
      decode: async () => {
        decodeCalls += 1;
        return { image: fakeImage(640, 480), width: 640, height: 480, release() {} };
      },
      createThumbnail: async () => undefined,
    });
    assert.equal(decodeCalls, 1, `${image.name} should use the existing decoder`);
    assert.equal(result.format, image.format);
    assert.deepEqual([result.width, result.height], [640, 480]);
  }
});

test("malformed dimension headers fail safely without calling the full decoder", async () => {
  const cases = [
    { name: "truncated.png", bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), type: "image/png" },
    { name: "bad-segment.jpg", bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0xff, 0xff]), type: "image/jpeg" },
    { name: "bad-riff.webp", bytes: new Uint8Array([0x52, 0x49, 0x46, 0x46, 0xff, 0xff, 0xff, 0xff, 0x57, 0x45, 0x42, 0x50]), type: "image/webp" },
  ];
  for (const image of cases) {
    let decodeCalls = 0;
    await assert.rejects(
      preflightBatchFile(makeFile(image.bytes, image.name, image.type), {
        decode: async () => { decodeCalls += 1; throw new Error("malformed header must not reach decoder"); },
      }),
      /dimensions|header|structure/i,
      image.name,
    );
    assert.equal(decodeCalls, 0, `${image.name} must fail before decode`);
  }
});

test("resource limits cover input bytes, decoded pixels, output edges and accumulated outputs", () => {
  assert.equal(MAX_BATCH_INPUT_BYTES, 32 * 1024 * 1024);
  assert.equal(MAX_BATCH_OUTPUT_BYTES, 128 * 1024 * 1024);
  assert.equal(getInputResourceError(MAX_BATCH_INPUT_BYTES, 100, 100), null);
  assert.match(getInputResourceError(MAX_BATCH_INPUT_BYTES + 1, 100, 100) ?? "", /32 MB/);
  assert.equal(getInputResourceError(1, 6000, 4000), null);
  assert.match(getInputResourceError(1, 6001, 4000) ?? "", /24-megapixel/);
  assert.match(getInputResourceError(1, 16_385, 1) ?? "", /edge limit/);
  assert.equal(getOutputResourceError(6000, 4000), null);
  assert.match(getOutputResourceError(6001, 4000) ?? "", /24-megapixel/);
  assert.match(getOutputResourceError(16_385, 1) ?? "", /edge limit/);
});

test("the entitlement boundary stays explicit and free jobs have no daily quota state", () => {
  assert.equal(getBatchFileLimit({ state: "free" }), FREE_BATCH_MAX_FILES);
  assert.equal(getBatchFileLimit({ state: "unavailable" }), FREE_BATCH_MAX_FILES);
  assert.equal(getBatchFileLimit({ state: "active", product: "premium-subscription" }), PREMIUM_BATCH_MAX_FILES);
  assert.equal(getFreeSelectionError(5), null);
  assert.match(getFreeSelectionError(6) ?? "", /up to 5 eligible images/);
});

test("retained-list additions are all-or-nothing at 100, and a removal frees a slot", () => {
  assert.equal(MAX_BATCH_RETAINED_FILES, 100);
  assert.equal(getBatchRetainedFileLimitError(0, 100), null);
  assert.equal(getBatchRetainedFileLimitError(99, 1), null);
  assert.match(getBatchRetainedFileLimitError(100, 1) ?? "", /not added.*100.*remove/i);
  assert.match(getBatchRetainedFileLimitError(99, 2) ?? "", /not added.*100.*remove/i);
});

test("ZIP budget accepts in-budget outputs and blocks oversized archives before starting a worker", async () => {
  assert.equal(MAX_BATCH_ZIP_INPUT_BYTES, 16 * 1024 * 1024);
  assert.ok(MAX_BATCH_ZIP_INPUT_BYTES < MAX_BATCH_OUTPUT_BYTES);
  assert.equal(getBatchZipBudgetError(MAX_BATCH_ZIP_INPUT_BYTES), null);
  assert.match(getBatchZipBudgetError(MAX_BATCH_ZIP_INPUT_BYTES + 1) ?? "", /16 MB.*individually/i);

  const oversizedBlob = new Blob([new Uint8Array(MAX_BATCH_ZIP_INPUT_BYTES + 1)]);
  await assert.rejects(
    createBatchArchive([{ name: "large.png", blob: oversizedBlob }]),
    /16 MB.*individually/i,
  );
});

test("resize fit preserves mixed aspect ratios and never enlarges smaller sources", () => {
  const settings: BatchResizeSettings = { task: "resize", method: "fit", maxWidth: 1080, maxHeight: 1080, percentage: 50, format: "original" };
  assert.deepEqual(calculateBatchResizeDimensions(2400, 1200, { ...settings, maxWidth: 1000, maxHeight: 1000 }), { width: 1000, height: 500 });
  assert.deepEqual(calculateBatchResizeDimensions(800, 1600, { ...settings, maxWidth: 1000, maxHeight: 1000 }), { width: 500, height: 1000 });
  assert.deepEqual(calculateBatchResizeDimensions(240, 160, settings), { width: 240, height: 160 });
});

test("resize percentage applies the same scale to each image without square padding", () => {
  const settings: BatchResizeSettings = { task: "resize", method: "percentage", maxWidth: 1000, maxHeight: 1000, percentage: 50, format: "webp" };
  assert.deepEqual(calculateBatchResizeDimensions(240, 160, settings), { width: 120, height: 80 });
  assert.deepEqual(calculateBatchResizeDimensions(160, 240, settings), { width: 80, height: 120 });
  assert.throws(() => calculateBatchResizeDimensions(240, 160, { ...settings, percentage: 0 }), /greater than zero/);
});

test("conversion same-format files are identified as no-change and do not become work", () => {
  assert.equal(isBatchItemNoChange({ format: "webp" }, { task: "convert", format: "webp", quality: 90, background: "#ffffff" }), true);
  assert.equal(isBatchItemNoChange({ format: "png" }, { task: "convert", format: "webp", quality: 90, background: "#ffffff" }), false);
  assert.equal(isBatchItemNoChange({ format: "png" }, { task: "resize", method: "fit", maxWidth: 100, maxHeight: 100, percentage: 50, format: "original" }), false);
});

test("batch filenames strip paths and control characters and deduplicate case-insensitively", () => {
  assert.equal(sanitizeBatchFilename("../../holiday\\party\u0000.png"), "party.png");
  assert.equal(sanitizeBatchFilename("..."), "image");
  const used = new Set<string>();
  assert.equal(createUniqueBatchFilename("photo.webp", used), "photo.webp");
  assert.equal(createUniqueBatchFilename("PHOTO.WEBP", used), "PHOTO-2.WEBP");
  assert.equal(createUniqueBatchFilename("dir/photo.webp", used), "photo-3.webp");
  assert.equal(createUniqueBatchFilename("vacation.sunset.final.jpg", used), "vacation.sunset.final.jpg");
  assert.equal(createUniqueBatchFilename("vacation.sunset.final.jpg", used), "vacation.sunset.final-2.jpg");
});

test("the queue is sequential, keeps partial successes, and reports each failure independently", async () => {
  const updates = new Map<string, string>();
  let active = 0;
  let maxActive = 0;
  const result = await runSequentialBatch({
    items: [{ id: "a" }, { id: "b" }, { id: "c" }],
    settings: { task: "resize" },
    processItem: async (item) => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      await new Promise((resolve) => setTimeout(resolve, 1));
      active -= 1;
      if (item.id === "b") throw new Error("The image is corrupt.");
      return { blob: new Blob([item.id]), filename: "same.png" };
    },
    updateItem: (id, update) => updates.set(id, update.status),
  });
  assert.deepEqual(result, { completed: 2, failed: 1, cancelled: 0, stopped: false, outputBytes: 2 });
  assert.equal(maxActive, 1);
  assert.deepEqual([...updates.entries()], [["a", "done"], ["b", "failed"], ["c", "done"]]);
});

test("queue gives colliding output names deterministic suffixes", async () => {
  const filenames: string[] = [];
  await runSequentialBatch({
    items: [{ id: "1" }, { id: "2" }, { id: "3" }],
    settings: {},
    processItem: async () => ({ blob: new Blob(["x"]), filename: "../Photo.png" }),
    updateItem: (_id, update) => { if (update.status === "done") filenames.push(update.result.filename); },
  });
  assert.deepEqual(filenames, ["Photo.png", "Photo-2.png", "Photo-3.png"]);
});

test("stop takes effect after the active image and marks only unscheduled files cancelled", async () => {
  let stop = false;
  const updates: string[] = [];
  const result = await runSequentialBatch({
    items: [{ id: "a" }, { id: "b" }, { id: "c" }],
    settings: {},
    processItem: async (item) => {
      if (item.id === "a") stop = true;
      return { blob: new Blob([item.id]), filename: `${item.id}.png` };
    },
    shouldStop: () => stop,
    updateItem: (id, update) => updates.push(`${id}:${update.status}`),
  });
  assert.deepEqual(result, { completed: 1, failed: 0, cancelled: 2, stopped: true, outputBytes: 1 });
  assert.deepEqual(updates, ["a:processing", "a:done", "b:cancelled", "c:cancelled"]);
});

test("AbortSignal cancels the active image and queued files without counting them as failures", async () => {
  const controller = new AbortController();
  const updates: string[] = [];
  const result = await runSequentialBatch({
    items: [{ id: "a" }, { id: "b" }, { id: "c" }],
    settings: {},
    signal: controller.signal,
    processItem: async (_item, _settings, signal) => {
      await new Promise((resolve) => setTimeout(resolve, 0));
      controller.abort();
      signal?.throwIfAborted();
      return { blob: new Blob(["unreachable"]), filename: "cancelled.png" };
    },
    updateItem: (id, update) => updates.push(`${id}:${update.status}`),
  });
  assert.deepEqual(result, { completed: 0, failed: 0, cancelled: 3, stopped: true, outputBytes: 0 });
  assert.deepEqual(updates, ["a:processing", "a:cancelled", "b:cancelled", "c:cancelled"]);
});

test("output budget failure preserves completed outputs and cancels the remaining queue", async () => {
  const updates: string[] = [];
  const result = await runSequentialBatch({
    items: [{ id: "a" }, { id: "b" }, { id: "c" }],
    settings: {},
    maxOutputBytes: 5,
    processItem: async (item) => ({ blob: new Blob([item.id.repeat(3)]), filename: `${item.id}.png` }),
    updateItem: (id, update) => updates.push(`${id}:${update.status}`),
  });
  assert.deepEqual(result, { completed: 1, failed: 1, cancelled: 1, stopped: true, outputBytes: 3 });
  assert.deepEqual(updates, ["a:processing", "a:done", "b:processing", "b:failed", "c:cancelled"]);
});

test("retry queue processes only the failed subset and respects existing output budget", async () => {
  const processed: string[] = [];
  const updates = new Map<string, string>();
  const result = await runSequentialBatch({
    items: [{ id: "failed-one" }],
    settings: { task: "convert" },
    initialOutputBytes: 4,
    maxOutputBytes: 10,
    existingFilenames: ["image.png"],
    processItem: async (item) => {
      processed.push(item.id);
      return { blob: new Blob(["123456"]), filename: "IMAGE.PNG" };
    },
    updateItem: (id, update) => updates.set(id, update.status),
  });
  assert.deepEqual(processed, ["failed-one"]);
  assert.deepEqual(result, { completed: 1, failed: 0, cancelled: 0, stopped: false, outputBytes: 10 });
  assert.equal(updates.get("failed-one"), "done");
});

async function withCanvas<T>(toBlob: (canvas: HTMLCanvasElement, callback: BlobCallback, mime: string, quality?: number) => void, run: (calls: string[], canvas: HTMLCanvasElement, image: HTMLImageElement) => Promise<T>) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "document");
  const calls: string[] = [];
  const context = {
    fillStyle: "",
    fillRect: () => calls.push("fill"),
    clearRect: () => calls.push("clear"),
    drawImage: () => calls.push("draw"),
  } as unknown as CanvasRenderingContext2D;
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => context,
    toBlob: (callback: BlobCallback, mime = "image/png", quality?: number) => toBlob(canvas as unknown as HTMLCanvasElement, callback, mime, quality),
  } as unknown as HTMLCanvasElement;
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: { createElement: () => canvas },
  });
  try {
    return await run(calls, canvas, fakeImage(8, 6));
  } finally {
    if (previous) Object.defineProperty(globalThis, "document", previous);
    else Reflect.deleteProperty(globalThis, "document");
  }
}

test("conversion to JPG paints the requested transparency background before the source", async () => {
  await withCanvas((_canvas, callback, mime, quality) => {
    assert.equal(mime, "image/jpeg");
    assert.equal(quality, 0.75);
    callback(new Blob(["converted"], { type: mime }));
  }, async (calls, canvas, image) => {
    const file = makeFile(new Uint8Array([1]), "transparent.png");
    const result = await convertImage({ file, image, inputFormat: "png", outputFormat: "jpeg", quality: 75, background: "#fefefe" });
    assert.deepEqual(calls, ["fill", "draw"]);
    assert.equal(result.filename, "transparent-converted.jpg");
    assert.equal(result.width, 8);
    assert.equal(result.height, 6);
    assert.equal(canvas.width, 0);
    assert.equal(canvas.height, 0);
  });
});

test("conversion to PNG keeps transparency by clearing rather than painting a background", async () => {
  await withCanvas((_canvas, callback, mime, quality) => {
    assert.equal(mime, "image/png");
    assert.equal(quality, undefined);
    callback(new Blob(["converted"], { type: mime }));
  }, async (calls, _canvas, image) => {
    await convertImage({ file: makeFile(new Uint8Array([1]), "photo.jpg", "image/jpeg"), image, inputFormat: "jpeg", outputFormat: "png" });
    assert.deepEqual(calls, ["clear", "draw"]);
  });
});

test("conversion rejects same-format work and mismatched encoder output", async () => {
  await assert.rejects(
    convertImage({ file: { name: "same.png", type: "image/png" }, image: fakeImage(8, 6), inputFormat: "png", outputFormat: "png" }),
    /different output format/,
  );
  await withCanvas((_canvas, callback) => callback(new Blob(["wrong"], { type: "image/png" })), async (_calls, _canvas, image) => {
    await assert.rejects(
      convertImage({ file: makeFile(new Uint8Array([1]), "photo.png"), image, inputFormat: "png", outputFormat: "webp" }),
      /could not create a WebP/,
    );
  });
});


test("HEIC signature is content-based and preflight requires an explicit conversion opt-in", async () => {
  const bytes = new Uint8Array(await readFile("tests/fixtures/batch-guides/landscape.heic"));
  assert.equal(detectBatchFileSignature(bytes).format, "heic");
  const file = makeFile(bytes, "renamed.jpg", "image/jpeg");
  let decoded = 0;
  const decode = async () => { decoded++; return { image: fakeImage(1200, 800), width: 1200, height: 800, release() {} }; };
  await assert.rejects(preflightBatchFile(file, { decode }), /HEIC is supported in Batch Convert/);
  assert.equal(decoded, 0);
  const result = await preflightBatchFile(file, { allowHeic: true, decode, createThumbnail: async () => undefined });
  assert.equal(result.format, "heic"); assert.equal(decoded, 1);
  const oversized = new Uint8Array(20 * 1024 * 1024 + 1); oversized.set(bytes.subarray(0, 128));
  await assert.rejects(preflightBatchFile(makeFile(oversized), { allowHeic: true, decode }), /under 20 MB/);
  assert.equal(decoded, 1);
});


test("HEIC batch processing requires credits or Premium", async () => {
  for (const state of ["free", "checking", "unavailable"] as const) {
    assert.equal(isBatchItemPremiumLocked({ format: "heic" }, { state }), true);
    assert.equal(isBatchItemPremiumLocked({ format: "jpeg" }, { state }), false);
  }
  assert.equal(isBatchItemPremiumLocked({ format: "heic" }, { state: "active", product: "premium-subscription" }), false);
  assert.equal(isBatchItemPremiumLocked({ format: "heic" }, { state: "wallet", product: "credit-balance" }), false);
  const file = makeFile(new Uint8Array([1]), "photo.heic", "image/heic");
  await assert.rejects(processBatchItem({ id: "locked", name: file.name, file, format: "heic", width: 1200, height: 800, status: "ready", selected: true }, { task: "convert", format: "jpeg", quality: 90, background: "#ffffff" }), /needs credits/);
});

test("batch tariff keeps five ordinary images free and charges each HEIC conversion", () => {
  const items = [
    ...Array.from({ length: 7 }, (_, index) => ({ id: `ordinary-${index + 1}`, format: "jpeg" as const })),
    { id: "heic-one", format: "heic" as const },
    { id: "heic-two", format: "heic" as const },
  ];
  const plan = getBatchCreditPlan(items);
  assert.deepEqual(plan.billableItemIds, ["ordinary-6", "ordinary-7", "heic-one", "heic-two"]);
  assert.equal(plan.maxCredits, 4);
  assert.equal(plan.freeOrdinaryImages, 5);
  assert.deepEqual(getBatchCreditPlan(items.slice(0, 5)), { billableItemIds: [], maxCredits: 0, freeOrdinaryImages: 5 });
});

test("batch fingerprint is stable for a selection and changes with settings", async () => {
  const makeItem = (id: string, name: string) => ({
    id, name, status: "ready" as const, selected: true, format: "jpeg" as const, width: 24, height: 16,
    file: Object.assign(new Blob(["same bytes"], { type: "image/jpeg" }), { name, lastModified: 123 }) as File,
  });
  const items = [makeItem("a", "a.jpg"), makeItem("b", "b.jpg")];
  const settings = { task: "convert" as const, format: "webp" as const, quality: 90, background: "#ffffff" };
  const first = await createBatchFingerprint(items, settings);
  assert.match(first, /^[0-9a-f]{64}$/);
  assert.equal(await createBatchFingerprint([...items].reverse(), settings), first);
  assert.notEqual(await createBatchFingerprint(items, { ...settings, quality: 80 }), first);
});

test("paid queue items settle only after validation and never settle no-ops or failed results", async () => {
  const events: string[] = [];
  const summary = await runSequentialBatch({
    items: [
      { id: "success", billable: true },
      { id: "failure", billable: true },
      { id: "unchanged", billable: true },
      { id: "unchanged-resize", billable: true },
    ],
    settings: {},
    processItem: async (item) => {
      if (item.id === "failure") throw new Error("encode failed");
      return Object.assign({ blob: new Blob(["ok"]), filename: `${item.id}.png` }, item.id === "unchanged" ? { alreadyUnderTarget: true } : item.id === "unchanged-resize" ? { unchanged: true } : {});
    },
    confirmPaidResult: async (item) => { events.push(item.id); },
    updateItem: () => undefined,
  });
  assert.deepEqual(events, ["success"]);
  assert.deepEqual({ completed: summary.completed, failed: summary.failed, cancelled: summary.cancelled }, { completed: 3, failed: 1, cancelled: 0 });
});
