import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { unzipSync } from "fflate";
import type { Locator, Page } from "@playwright/test";
import { test, expect } from "./helpers";

type ImageFormat = "png" | "jpeg" | "webp";

async function imageFile(
  name: string,
  width: number,
  height: number,
  format: ImageFormat = "png",
  options: { transparent?: boolean; noise?: boolean; random?: boolean } = {},
) {
  const pixels = Buffer.alloc(width * height * 4);
  let randomState = 0x12345678;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = (y * width + x) * 4;
      if (options.random) {
        randomState ^= randomState << 13;
        randomState ^= randomState >>> 17;
        randomState ^= randomState << 5;
        pixels[offset] = randomState & 0xff;
        pixels[offset + 1] = (randomState >>> 8) & 0xff;
        pixels[offset + 2] = (randomState >>> 16) & 0xff;
      } else if (options.noise) {
        pixels[offset] = (x * 71 + y * 31 + x * y) % 256;
        pixels[offset + 1] = (x * 19 + y * 97 + x * y * 3) % 256;
        pixels[offset + 2] = (x * 43 + y * 53 + x * y * 7) % 256;
      } else {
        pixels[offset] = 210;
        pixels[offset + 1] = 70;
        pixels[offset + 2] = 90;
      }
      pixels[offset + 3] = options.transparent ? 0 : 255;
    }
  }
  const pipeline = sharp(pixels, { raw: { width, height, channels: 4 } });
  const buffer = await pipeline.toFormat(format).toBuffer();
  return {
    name,
    mimeType: `image/${format}`,
    buffer,
  };
}

async function downloadFrom(page: Page, button: Locator) {
  const pending = page.waitForEvent("download");
  await button.click();
  const download = await pending;
  const path = (await download.path())!;
  return { download, buffer: await readFile(path), path };
}

async function openBatch(page: Page, task: "resize" | "compress" | "convert" | "crop" | "watermark") {
  const route = task === "crop" ? "bulk-crop" : task === "watermark" ? "bulk-watermark" : `batch-${task}`;
  await page.goto(`/${route}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: "Choose images", exact: true })).toBeVisible();
}

function batchInput(task: "resize" | "compress" | "convert" | "crop" | "watermark") {
  const label = task === "crop" ? "crop" : task === "watermark" ? "watermark" : task;
  return `input[aria-label="Choose images to ${label}"]`;
}

test("batch resize keeps mixed proportions, isolates a corrupt image, and exports individual files and ZIP", async ({ page }) => {
  await openBatch(page, "resize");
  const wide = await imageFile("wide.png", 240, 160);
  const portrait = await imageFile("portrait.png", 160, 240);
  const corrupt = { name: "damaged.png", mimeType: "image/png", buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]) };
  await page.locator('input[aria-label="Choose images to resize"]').setInputFiles([wide, portrait, corrupt]);
  await page.getByLabel("Maximum width").fill("100");
  await page.getByLabel("Maximum height").fill("100");
  await expect(page.getByText("2 ready · 1 invalid · 2 selected")).toBeVisible();
  await expect(page.locator("[data-batch-item]").filter({ hasText: "damaged.png" })).toContainText("dimensions could not be read from a valid header");
  await page.getByRole("button", { name: "Resize 2 images", exact: true }).click();
  const results = page.locator('section[aria-labelledby="batch-results-heading"]');
  await expect(results.getByText("2 ready · 0 failed", { exact: true })).toBeVisible();
  const outputRows = results.locator("ul li");
  await expect(outputRows).toHaveCount(2);
  await expect(outputRows.nth(0)).toContainText("100 × 67");
  await expect(outputRows.nth(1)).toContainText("67 × 100");

  const single = await downloadFrom(page, outputRows.nth(0).getByRole("button", { name: "Download", exact: true }));
  const singleMetadata = await sharp(single.path).metadata();
  expect(singleMetadata.width).toBe(100);
  expect(singleMetadata.height).toBe(67);

  const zip = await downloadFrom(page, results.getByRole("button", { name: "Download ZIP (2 images)" }));
  expect(zip.download.suggestedFilename()).toBe("safeimagetools-batch-resize.zip");
  const entries = unzipSync(zip.buffer);
  expect(Object.keys(entries).sort()).toEqual(["portrait-67x100.png", "wide-100x67.png"]);
  expect((await sharp(Buffer.from(entries["wide-100x67.png"])).metadata()).width).toBe(100);

  await page.getByRole("button", { name: "Back to settings", exact: true }).click();
  await page.getByLabel("Maximum width").fill("50");
  await expect(results.getByText("Previous results used earlier settings.")).toBeVisible();
  await expect(outputRows.nth(0)).toContainText("100 × 67");
  const additional = await imageFile("additional.png", 32, 24);
  await page.locator('input[aria-label="Choose images to resize"]').setInputFiles(additional);
  await expect(page.getByRole("button", { name: "Save ZIP again" })).toHaveCount(0);
  await expect(outputRows).toHaveCount(2);
});

test("ZIP keeps only successful outputs when one image fails", async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.toBlob;
    let failed = false;
    HTMLCanvasElement.prototype.toBlob = function (callback, type, quality) {
      if (!failed && this.width === 900) {
        failed = true;
        callback(null);
        return;
      }
      original.call(this, callback, type, quality);
    };
  });
  await openBatch(page, "resize");
  const images = await Promise.all([
    imageFile("fails.png", 1200, 800),
    imageFile("succeeds.png", 1200, 800),
  ]);
  await page.locator('input[aria-label="Choose images to resize"]').setInputFiles(images);
  await page.getByLabel("Maximum width").fill("900");
  await page.getByLabel("Maximum height").fill("900");
  await expect(page.getByText("2 ready · 0 invalid · 2 selected")).toBeVisible();
  await page.getByRole("button", { name: "Resize 2 images", exact: true }).click();
  const results = page.locator('section[aria-labelledby="batch-results-heading"]');
  await expect(results.getByText("1 ready · 1 failed", { exact: true })).toBeVisible();
  const zip = await downloadFrom(page, results.getByRole("button", { name: "Download ZIP (1 image)" }));
  expect(Object.keys(unzipSync(zip.buffer))).toEqual(["succeeds-900x600.png"]);
});

test("files dropped or selected during ZIP creation are ignored and old archives clear after replacement", async ({ page }) => {
  await page.addInitScript(() => {
    const originalPostMessage = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (
      this: Worker,
      message: unknown,
      transferOrOptions?: Transferable[] | StructuredSerializeOptions,
    ) {
      const send = () => Reflect.apply(originalPostMessage, this, transferOrOptions === undefined ? [message] : [message, transferOrOptions]);
      if ((message as { type?: string })?.type === "finish") {
        window.setTimeout(send, 1000);
        return;
      }
      send();
    };
  });
  await openBatch(page, "resize");
  const source = await imageFile("source.png", 64, 48);
  await page.locator('input[aria-label="Choose images to resize"]').setInputFiles([source, { ...source, name: "source-copy.png" }]);
  await page.getByLabel("Maximum width").fill("20");
  await page.getByLabel("Maximum height").fill("20");
  await expect(page.getByText("2 ready · 0 invalid · 2 selected")).toBeVisible();
  await page.getByRole("button", { name: "Resize 2 images", exact: true }).click();
  const results = page.locator('section[aria-labelledby="batch-results-heading"]');
  await expect(results.getByText("2 ready · 0 failed", { exact: true })).toBeVisible();

  const zipDownload = page.waitForEvent("download");
  await results.getByRole("button", { name: "Download ZIP (2 images)" }).click();
  await expect(results.getByRole("status")).toContainText("Preparing ZIP");
  await expect(page.locator('input[aria-label="Choose images to resize"]')).toBeDisabled();

  const attemptedDrop = await imageFile("drop-during-zip.png", 20, 12);
  await page.getByText("Add images to resize").locator("..").evaluate((element, bytes) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([new Uint8Array(bytes)], "drop-during-zip.png", { type: "image/png" }));
    element.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: transfer }));
  }, Array.from(attemptedDrop.buffer));
  await page.locator('input[aria-label="Choose images to resize"]').evaluate((element, bytes) => {
    const input = element as HTMLInputElement;
    const transfer = new DataTransfer();
    transfer.items.add(new File([new Uint8Array(bytes)], "input-during-zip.png", { type: "image/png" }));
    Object.defineProperty(input, "files", { configurable: true, get: () => transfer.files });
    input.dispatchEvent(new Event("change", { bubbles: true }));
    Reflect.deleteProperty(input, "files");
  }, Array.from(attemptedDrop.buffer));
  await expect(page.getByText("Wait for ZIP creation to finish before adding images. The current batch was kept unchanged.")).toBeVisible();
  await expect(page.locator("[data-batch-item]")).toHaveCount(2);
  await zipDownload;
  await expect(results.getByRole("button", { name: "Save ZIP again" })).toBeVisible();

  const replacement = await imageFile("replacement.png", 20, 12);
  await page.locator('input[aria-label="Choose images to resize"]').setInputFiles(replacement);
  await expect(page.getByRole("button", { name: "Save ZIP again" })).toHaveCount(0);
  await expect(page.locator("[data-batch-item]")).toHaveCount(3);
});

test("unmount stops queued work after the active image's encode finishes", async ({ page }) => {
  const encodeEvents: string[] = [];
  await page.exposeFunction("reportBatchEncode", (event: string) => { encodeEvents.push(event); });
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (callback, type, quality) {
      if (this.width === 900) {
        const report = (window as unknown as { reportBatchEncode: (event: string) => Promise<void> }).reportBatchEncode;
        void report("started");
        window.setTimeout(() => {
          original.call(this, callback, type, quality);
          void report("finished");
        }, 300);
        return;
      }
      original.call(this, callback, type, quality);
    };
  });
  await openBatch(page, "resize");
  const images = await Promise.all([
    imageFile("one.png", 1200, 800),
    imageFile("two.png", 1200, 800),
    imageFile("three.png", 1200, 800),
  ]);
  await page.locator('input[aria-label="Choose images to resize"]').setInputFiles(images);
  await page.getByLabel("Maximum width").fill("900");
  await page.getByLabel("Maximum height").fill("900");
  await expect(page.getByText("3 ready · 0 invalid · 3 selected")).toBeVisible();
  await page.getByRole("button", { name: "Resize 3 images", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Processing 1 of 3");
  await expect.poll(() => encodeEvents[0]).toBe("started");
  await page.evaluate(() => {
    const island = document.querySelector('[aria-labelledby="batch-tool-heading"]')?.closest("astro-island");
    if (!island) throw new Error("Batch island was not mounted.");
    island.remove();
    document.dispatchEvent(new Event("astro:after-swap"));
  });
  await expect.poll(() => encodeEvents).toEqual(["started", "finished"]);
  await expect(page.locator('[aria-labelledby="batch-tool-heading"]')).toHaveCount(0);
});

for (const task of ["crop", "watermark"] as const) {
  test(`bulk ${task} reports an encoding failure per file and ZIP contains successful outputs only`, async ({ page }) => {
    const targetWidth = task === "crop" ? 192 : 240;
    await page.addInitScript((width) => {
      const original = HTMLCanvasElement.prototype.toBlob;
      let failed = false;
      HTMLCanvasElement.prototype.toBlob = function (callback, type, quality) {
        if (!failed && this.width === width) { failed = true; callback(null); return; }
        original.call(this, callback, type, quality);
      };
    }, targetWidth);
    await openBatch(page, task);
    const first = await imageFile(`first-${task}.png`, 240, 160);
    const second = await imageFile(`second-${task}.png`, 240, 160);
    await page.locator(batchInput(task)).setInputFiles([first, second]);
    const action = `${task === "crop" ? "Crop" : "Watermark"} 2 images`;
    await expect(page.getByRole("button", { name: action, exact: true })).toBeEnabled({ timeout: 15_000 });
    await page.getByRole("button", { name: action, exact: true }).click();
    const results = page.locator('section[aria-labelledby="batch-results-heading"]');
    await expect(results.getByText("1 ready · 1 failed", { exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(results.locator('[aria-label="Failed files"]')).toContainText(`first-${task}.png`);
    await expect(results.getByText(/could not create|could not encode|browser could not/i)).toBeVisible();
    const archive = await downloadFrom(page, results.getByRole("button", { name: "Download ZIP (1 image)" }));
    const entries = unzipSync(archive.buffer);
    expect(Object.keys(entries)).toEqual([`second-${task}-${task === "crop" ? "cropped" : "watermarked"}.png`]);
    expect((await sharp(Buffer.from(Object.values(entries)[0])).metadata()).format).toBe("png");
  });
}

test("bulk watermark shows the selected image and updates its live preview with the settings", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  await openBatch(page, "watermark");
  const image = await imageFile("watermark-preview.png", 480, 320);
  await page.locator(batchInput("watermark")).setInputFiles(image);

  const preview = page.locator("[data-watermark-preview]");
  const canvas = preview.locator('canvas[aria-label="Watermark preview on the first ready image"]');
  await expect(preview).toBeVisible({ timeout: 15_000 });
  await expect(canvas).toBeVisible();
  await expect(page.getByRole("heading", { name: "Live watermark preview" })).toBeVisible();
  await expect(page.getByText("1 image added", { exact: true })).toBeVisible();

  const bounds = await canvas.boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds!.width).toBeGreaterThan(350);
  expect(bounds!.height).toBeGreaterThan(220);
  await testInfo.attach("bulk-watermark-live-preview.png", { body: await page.screenshot({ fullPage: false }), contentType: "image/png" });

  const originalPreview = await canvas.evaluate((element: HTMLCanvasElement) => element.toDataURL());
  await page.getByLabel("Watermark text").fill("SafeImageTools");
  await expect.poll(() => canvas.evaluate((element: HTMLCanvasElement) => element.toDataURL())).not.toBe(originalPreview);

  const textPreview = await canvas.evaluate((element: HTMLCanvasElement) => element.toDataURL());
  await page.getByRole("button", { name: "Place watermark top left" }).click();
  await expect.poll(() => canvas.evaluate((element: HTMLCanvasElement) => element.toDataURL())).not.toBe(textPreview);
});

test("bulk batch cancellation finishes the active file, marks queued files, and preserves the result", async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.toBlob;
    let delayed = false;
    HTMLCanvasElement.prototype.toBlob = function (callback, type, quality) {
      if (!delayed && this.width === 192) {
        delayed = true;
        window.setTimeout(() => original.call(this, callback, type, quality), 500);
        return;
      }
      original.call(this, callback, type, quality);
    };
  });
  await openBatch(page, "crop");
  const images = await Promise.all([
    imageFile("first.png", 240, 160),
    imageFile("second.png", 240, 160),
    imageFile("third.png", 240, 160),
  ]);
  await page.locator(batchInput("crop")).setInputFiles(images);
  await expect(page.getByRole("button", { name: "Crop 3 images", exact: true })).toBeEnabled({ timeout: 15_000 });
  await page.getByRole("button", { name: "Crop 3 images", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Processing 1 of 3");
  await page.getByRole("button", { name: "Cancel this batch after the current image finishes" }).click();
  const results = page.locator('section[aria-labelledby="batch-results-heading"]');
  await expect(results.getByText("1 ready · 0 failed · 2 not processed", { exact: true })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("status")).toContainText("Completed results are preserved");
  const archive = await downloadFrom(page, results.getByRole("button", { name: "Download ZIP (1 image)" }));
  const entries = unzipSync(archive.buffer);
  expect(Object.keys(entries)).toEqual(["first-cropped.png"]);
});

test("bulk crop enforces the existing five-image free selection limit", async ({ page }) => {
  await openBatch(page, "crop");
  const source = await imageFile("batch.png", 24, 16);
  await page.locator(batchInput("crop")).setInputFiles(Array.from({ length: 6 }, (_, index) => ({ ...source, name: `batch-${index + 1}.png` })));
  await expect(page.getByText("6 ready · 0 invalid · 5 selected")).toBeVisible({ timeout: 15_000 });
  await expect(page.locator("[data-upload-limits]")).toContainText(/first 5 ordinary images are free/i);
  await expect(page.getByRole("button", { name: "Crop 5 images", exact: true })).toBeEnabled();
});

test("the retained file list rejects additions above 100 and removal frees a slot", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser is enough for the shared retained-list guard.");
  await openBatch(page, "resize");
  const invalidSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const initial = Array.from({ length: 100 }, (_, index) => ({
    name: `retained-${index}.png`,
    mimeType: "image/png",
    buffer: invalidSignature,
  }));
  const input = page.locator('input[aria-label="Choose images to resize"]');
  await input.setInputFiles(initial);
  await expect(page.getByText("0 ready · 100 invalid · 0 selected")).toBeVisible({ timeout: 30_000 });
  await expect(page.locator("[data-batch-item]")).toHaveCount(100);

  await input.setInputFiles({ name: "rejected.png", mimeType: "image/png", buffer: invalidSignature });
  await expect(page.getByRole("status").filter({ hasText: "not added" })).toContainText("up to 100 files");
  await expect(page.locator("[data-batch-item]")).toHaveCount(100);
  await expect(page.locator("[data-batch-item]").filter({ hasText: "retained-0.png" })).toHaveCount(1);

  await page.getByRole("button", { name: "Remove retained-0.png" }).click();
  await input.setInputFiles({ name: "replacement.png", mimeType: "image/png", buffer: invalidSignature });
  await expect(page.getByText("0 ready · 100 invalid · 0 selected")).toBeVisible({ timeout: 30_000 });
  await expect(page.locator("[data-batch-item]")).toHaveCount(100);
  await expect(page.locator("[data-batch-item]").filter({ hasText: "retained-0.png" })).toHaveCount(0);
  await expect(page.locator("[data-batch-item]").filter({ hasText: "replacement.png" })).toHaveCount(1);
});

test("outputs over the ZIP budget stay available as individual downloads", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "The large real-image fixture is run once to keep browser memory bounded.");
  await openBatch(page, "convert");
  const source = await imageFile("high-entropy.jpg", 3000, 2000, "jpeg", { random: true });
  expect(source.buffer.byteLength).toBeLessThan(32 * 1024 * 1024);
  await page.locator('input[aria-label="Choose images to convert"]').setInputFiles(source);
  await page.getByLabel("Convert all selected images to").selectOption("png");
  await expect(page.getByText("1 ready · 0 invalid · 1 selected")).toBeVisible();
  await page.getByRole("button", { name: "Convert 1 image", exact: true }).click();
  const results = page.locator('section[aria-labelledby="batch-results-heading"]');
  await expect(results.getByText("1 ready · 0 failed", { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(results.getByRole("status")).toContainText("too large to package into one ZIP");
  await expect(results.getByRole("button", { name: "Download ZIP (1 image)" })).toBeDisabled();
  const output = await downloadFrom(page, results.locator("ul li").getByRole("button", { name: "Download", exact: true }));
  expect(output.buffer.byteLength).toBeGreaterThan(16 * 1024 * 1024);
});

test("batch compression preserves already-under-target JPEGs without re-encoding", async ({ page }) => {
  await openBatch(page, "compress");
  const source = await imageFile("small.jpg", 240, 160, "jpeg");
  await page.locator('input[aria-label="Choose images to compress"]').setInputFiles(source);
  await expect(page.getByText("1 ready · 0 invalid · 1 selected")).toBeVisible();
  await page.getByRole("button", { name: "Compress 1 image", exact: true }).click();
  const results = page.locator('section[aria-labelledby="batch-results-heading"]');
  await expect(results.getByText("1 ready · 0 failed", { exact: true })).toBeVisible();
  await expect(page.locator("[data-batch-item]").filter({ hasText: "small.jpg" })).toContainText("Already under target. Original file kept.");
  const output = await downloadFrom(page, results.locator("ul li").getByRole("button", { name: "Download", exact: true }));
  expect(output.download.suggestedFilename()).toBe("small-compressed.jpg");
  assert.deepEqual(output.buffer, source.buffer);
});

test("free batches select at most five eligible images and can continue with the remaining files", async ({ page }) => {
  await openBatch(page, "resize");
  const images = await Promise.all(Array.from({ length: 7 }, (_, index) => imageFile(`free-${index + 1}.png`, 24, 16)));
  await page.locator('input[aria-label="Choose images to resize"]').setInputFiles(images);
  await page.getByLabel("Maximum width").fill("20");
  await page.getByLabel("Maximum height").fill("20");
  await expect(page.getByText("7 ready · 0 invalid · 5 selected")).toBeVisible();
  for (let index = 1; index <= 7; index += 1) {
    const checkbox = page.getByLabel(`Include free-${index}.png in this batch`);
    await expect(checkbox).toHaveJSProperty("checked", index <= 5);
    if (index > 5) await expect(checkbox).toBeDisabled();
  }

  await page.getByRole("button", { name: "Resize 5 images", exact: true }).click();
  let results = page.locator('section[aria-labelledby="batch-results-heading"]');
  await expect(results.getByText("5 ready · 0 failed", { exact: true })).toBeVisible();
  await expect(results.locator("ul li")).toHaveCount(5);

  await page.getByRole("button", { name: "Back to settings", exact: true }).click();
  await page.getByLabel("Include free-6.png in this batch").check();
  await page.getByLabel("Include free-7.png in this batch").check();
  await page.getByRole("button", { name: "Resize 2 images", exact: true }).click();
  await expect(page.getByRole("alertdialog", { name: "Replace previous results" })).toContainText("Download them first");
  await page.getByRole("button", { name: "Replace and continue" }).click();
  results = page.locator('section[aria-labelledby="batch-results-heading"]');
  await expect(results.getByText("2 ready · 0 failed", { exact: true })).toBeVisible();
  await expect(results.locator("ul li")).toHaveCount(2);
});

test("six free images show credit options and the free choice still processes only five", async ({ page }) => {
  const dodoRequests: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).hostname.endsWith("dodopayments.com")) dodoRequests.push(request.url());
  });
  await openBatch(page, "resize");
  const images = await Promise.all(Array.from({ length: 6 }, (_, index) => imageFile(`gated-${index + 1}.png`, 24, 16)));
  await page.locator('input[aria-label="Choose images to resize"]').setInputFiles(images);
  await page.getByLabel("Maximum width").fill("20");
  await page.getByLabel("Maximum height").fill("20");
  const premiumOptions = page.getByRole("region", { name: "Bulk credit options" });
  await expect(premiumOptions).toContainText(
    "6 images ready. The first 5 ordinary images are free; additional ordinary images and every HEIC conversion use 1 credit each.",
  );
  await premiumOptions.getByRole("button", { name: "Get credits" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Close plans" }).click();
  await expect(premiumOptions.getByRole("button", { name: "Choose up to 5 ordinary images free" })).toBeVisible();
  expect(dodoRequests).toEqual([]);
  await premiumOptions.getByRole("button", { name: "Choose up to 5 ordinary images free" }).click();
  for (let index = 1; index <= 6; index += 1) {
    const checkbox = page.getByLabel(`Include gated-${index}.png in this batch`);
    await expect(checkbox).toHaveJSProperty("checked", index <= 5);
  }
  await page.getByRole("button", { name: "Resize 5 images", exact: true }).click();
  const results = page.locator('section[aria-labelledby="batch-results-heading"]');
  await expect(results.getByText("5 ready · 0 failed", { exact: true })).toBeVisible();
  await expect(results.locator("ul li")).toHaveCount(5);
  await expect(page.locator("[data-batch-item]").filter({ hasText: "gated-6.png" })).toContainText("Ready");
  expect(dodoRequests).toEqual([]);
});

test("batch compression discloses when a target requires dimension reduction", async ({ page }) => {
  await openBatch(page, "compress");
  const noisy = await imageFile("high-detail.png", 600, 600, "png", { noise: true });
  await page.locator('input[aria-label="Choose images to compress"]').setInputFiles(noisy);
  await expect(page.getByText("1 ready · 0 invalid · 1 selected")).toBeVisible();
  await page.getByLabel("Target size per image (KB)").fill("10");
  await page.getByRole("button", { name: "Compress 1 image", exact: true }).click();
  const row = page.locator("[data-batch-item]").filter({ hasText: "high-detail.png" });
  await expect(row).toContainText("Dimensions were reduced to reach the selected file-size target.", { timeout: 30_000 });
  const results = page.locator('section[aria-labelledby="batch-results-heading"]');
  await expect(results.getByText("1 ready · 0 failed", { exact: true })).toBeVisible();
  const output = await downloadFrom(page, results.locator("ul li").getByRole("button", { name: "Download", exact: true }));
  const metadata = await sharp(output.path).metadata();
  expect(metadata.width).toBeLessThan(600);
  expect(metadata.height).toBeLessThan(600);
  expect(output.buffer.byteLength).toBeLessThanOrEqual(10 * 1024);
});

test("batch convert keeps same-format originals out of the conversion ZIP and preserves alpha", async ({ page }) => {
  await openBatch(page, "convert");
  const transparent = await imageFile("transparent.webp", 64, 48, "webp", { transparent: true });
  const existingPng = await imageFile("already.png", 64, 48, "png", { transparent: true });
  await page.locator('input[aria-label="Choose images to convert"]').setInputFiles([transparent, existingPng]);
  await page.getByLabel("Convert all selected images to").selectOption("png");
  await expect(page.getByText("2 ready · 0 invalid · 1 selected")).toBeVisible();
  await expect(page.locator("[data-batch-item]").filter({ hasText: "already.png" })).toContainText("Already PNG. No conversion needed.");
  await expect(page.getByLabel("Include already.png in this batch")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Convert 1 image", exact: true })).toBeEnabled();
  await page.getByRole("button", { name: "Convert 1 image", exact: true }).click();

  const results = page.locator('section[aria-labelledby="batch-results-heading"]');
  await expect(results.getByText("1 ready · 0 failed", { exact: true })).toBeVisible();
  const zip = await downloadFrom(page, results.getByRole("button", { name: "Download ZIP (1 image)" }));
  const entries = unzipSync(zip.buffer);
  expect(Object.keys(entries)).toEqual(["transparent-converted.png"]);
  expect((await sharp(Buffer.from(entries["transparent-converted.png"])).metadata()).hasAlpha).toBe(true);

  const original = await downloadFrom(page, page.locator("[data-batch-item]").filter({ hasText: "already.png" }).getByRole("button", { name: "Download original" }));
  assert.deepEqual(original.buffer, existingPng.buffer);
});

test("a batch with only same-format files offers original downloads and asks for another target", async ({ page }) => {
  await openBatch(page, "convert");
  const originalSource = await imageFile("already.webp", 48, 32, "webp", { transparent: true });
  await page.locator('input[aria-label="Choose images to convert"]').setInputFiles(originalSource);
  await expect(page.getByText("1 ready · 0 invalid · 0 selected")).toBeVisible();
  await expect(page.getByText("All ready images are already WebP. Choose a different output format to create converted files.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Convert 0 images", exact: true })).toBeDisabled();
  await expect(page.locator('section[aria-labelledby="batch-results-heading"]')).toHaveCount(0);
  const original = await downloadFrom(page, page.locator("[data-batch-item]").getByRole("button", { name: "Download original" }));
  assert.deepEqual(original.buffer, originalSource.buffer);
});

test("WebP conversion either succeeds or shows the browser encoder limitation", async ({ page }) => {
  await openBatch(page, "convert");
  const source = await imageFile("webp-check.png", 32, 24, "png", { transparent: true });
  const supportsWebpEncoding = await page.evaluate(() => new Promise<boolean>((resolve) => {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    canvas.toBlob((blob) => resolve(blob?.type === "image/webp"), "image/webp", 0.9);
  }));
  await page.locator('input[aria-label="Choose images to convert"]').setInputFiles(source);
  await expect(page.getByText("1 ready · 0 invalid · 1 selected")).toBeVisible();
  await page.getByRole("button", { name: "Convert 1 image", exact: true }).click();
  const row = page.locator("[data-batch-item]").filter({ hasText: "webp-check.png" });
  if (supportsWebpEncoding) {
    const results = page.locator('section[aria-labelledby="batch-results-heading"]');
    await expect(results.getByText("1 ready · 0 failed", { exact: true })).toBeVisible();
    const output = await downloadFrom(page, results.locator("ul li").getByRole("button", { name: "Download", exact: true }));
    expect(output.download.suggestedFilename()).toBe("webp-check-converted.webp");
    expect((await sharp(output.path).metadata()).format).toBe("webp");
  } else {
    await expect(row).toContainText("The browser could not create a WebP.");
    await expect(page.locator('section[aria-labelledby="batch-results-heading"]')).toContainText("0 ready · 1 failed");
  }
});

test("converting transparency to JPG uses the selected white background", async ({ page }) => {
  await openBatch(page, "convert");
  const transparent = await imageFile("clear.png", 32, 32, "png", { transparent: true });
  await page.locator('input[aria-label="Choose images to convert"]').setInputFiles(transparent);
  await expect(page.getByText("1 ready · 0 invalid · 1 selected")).toBeVisible();
  await page.getByLabel("Convert all selected images to").selectOption("jpeg");
  await expect(page.getByText("Background for transparent pixels")).toBeVisible();
  await page.getByRole("button", { name: "Convert 1 image", exact: true }).click();
  const results = page.locator('section[aria-labelledby="batch-results-heading"]');
  await expect(results.getByText("1 ready · 0 failed", { exact: true })).toBeVisible();
  const output = await downloadFrom(page, results.locator("ul li").getByRole("button", { name: "Download", exact: true }));
  const pixel = await sharp(output.path).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  expect(pixel.data[0]).toBeGreaterThanOrEqual(245);
  expect(pixel.data[1]).toBeGreaterThanOrEqual(245);
  expect(pixel.data[2]).toBeGreaterThanOrEqual(245);
  expect(pixel.data[3]).toBe(255);
});

test("retry reruns only failed images with the original settings and preserves successful outputs", async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.toBlob;
    let failed = false;
    HTMLCanvasElement.prototype.toBlob = function (callback, type, quality) {
      if (!failed && this.width > 500 && this.height > 500) {
        failed = true;
        callback(null);
        return;
      }
      original.call(this, callback, type, quality);
    };
  });
  await openBatch(page, "resize");
  const images = await Promise.all([
    imageFile("first.png", 1200, 800),
    imageFile("second.png", 1200, 800),
    imageFile("third.png", 1200, 800),
  ]);
  await page.locator('input[aria-label="Choose images to resize"]').setInputFiles(images);
  await expect(page.getByText("3 ready · 0 invalid · 3 selected")).toBeVisible();
  await page.getByRole("button", { name: "Resize 3 images", exact: true }).click();
  let results = page.locator('section[aria-labelledby="batch-results-heading"]');
  await expect(results.getByText("2 ready · 1 failed", { exact: true })).toBeVisible();
  await expect(results.getByRole("region", { name: "Failed files" }).locator("li")).toHaveCount(1);
  await expect(results.locator(":scope > ul > li")).toHaveCount(2);
  await page.getByRole("button", { name: "Retry 1 failed image with original settings" }).click();
  results = page.locator('section[aria-labelledby="batch-results-heading"]');
  await expect(results.getByText("3 ready · 0 failed", { exact: true })).toBeVisible();
  await expect(results.locator("ul li")).toHaveCount(3);
});

test("Stop waits for the current encode and preserves completed images", async ({ page }) => {
  await page.addInitScript(() => {
    type BatchTestWindow = Window & {
      __batchEncodeStarted?: boolean;
      __releaseBatchEncode?: () => void;
    };
    const batchWindow = window as BatchTestWindow;
    let releaseEncode: () => void = () => {};
    const encodeGate = new Promise<void>((resolve) => { releaseEncode = resolve; });
    batchWindow.__batchEncodeStarted = false;
    batchWindow.__releaseBatchEncode = () => releaseEncode();
    const original = HTMLCanvasElement.prototype.toBlob;
    let heldFirstEncode = false;
    HTMLCanvasElement.prototype.toBlob = function (callback, type, quality) {
      if (!heldFirstEncode && this.width > 500 && this.height > 500) {
        heldFirstEncode = true;
        batchWindow.__batchEncodeStarted = true;
        const encode = original.bind(this);
        void encodeGate.then(() => encode(callback, type, quality));
        return;
      }
      original.call(this, callback, type, quality);
    };
  });
  await openBatch(page, "resize");
  const images = await Promise.all([
    imageFile("one.png", 1200, 800),
    imageFile("two.png", 1200, 800),
    imageFile("three.png", 1200, 800),
  ]);
  await page.locator('input[aria-label="Choose images to resize"]').setInputFiles(images);
  await expect(page.getByText("3 ready · 0 invalid · 3 selected")).toBeVisible();
  await page.getByRole("button", { name: "Resize 3 images", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Processing 1 of 3");
  await page.waitForFunction(() => (window as Window & { __batchEncodeStarted?: boolean }).__batchEncodeStarted === true);
  const cancel = page.getByRole("button", { name: "Cancel this batch after the current image finishes" });
  await cancel.click();
  await expect(cancel).toBeDisabled();
  await expect(cancel).toHaveText("Canceling after current image…");
  await page.evaluate(() => (window as Window & { __releaseBatchEncode?: () => void }).__releaseBatchEncode?.());
  await expect(page.getByText(/Stopped after the current image/)).toBeVisible();
  const results = page.locator('section[aria-labelledby="batch-results-heading"]');
  await expect(results.getByText("1 ready · 0 failed · 2 not processed", { exact: true })).toBeVisible();
  await expect(results.locator("ul li")).toHaveCount(1);
  await expect(page.locator("[data-batch-item]").filter({ hasText: "two.png" })).toContainText("Not processed");

  await page.getByRole("button", { name: "Back to settings", exact: true }).click();
  await page.getByLabel("Include two.png in this batch").check();
  await page.getByLabel("Include three.png in this batch").check();
  await page.getByRole("button", { name: "Resize 2 images", exact: true }).click();
  await expect(page.getByRole("alertdialog", { name: "Replace previous results" })).toContainText("Download them first");
  await page.getByRole("button", { name: "Replace and continue" }).click();
  const resumedResults = page.locator('section[aria-labelledby="batch-results-heading"]');
  await expect(resumedResults.getByText("2 ready · 0 failed", { exact: true })).toBeVisible();
  await expect(resumedResults.locator("ul li")).toHaveCount(2);
});

test("batch layout works on a narrow mobile viewport without horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openBatch(page, "convert");
  const source = await imageFile("mobile.jpg", 240, 160, "jpeg");
  await page.locator('input[aria-label="Choose images to convert"]').setInputFiles(source);
  await page.getByLabel("Convert all selected images to").selectOption("png");
  await expect(page.getByText("1 ready · 0 invalid · 1 selected")).toBeVisible();
  await page.getByRole("button", { name: "Convert 1 image", exact: true }).click();
  const results = page.locator('section[aria-labelledby="batch-results-heading"]');
  await expect(results.getByText("1 ready · 0 failed", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  expect(await page.evaluate(() => document.documentElement.clientWidth)).toBe(320);
  await expect(results.getByRole("button", { name: "Download ZIP (1 image)" })).toBeVisible();
});

for (const entitlement of ["free", "wallet", "premium"] as const) test(`signed-in ${entitlement} batch entitlement settles without legacy license checks`,async({page})=>{
 const user={id:'batch-signed-test',name:'Batch test',email:'batch@example.test',emailVerified:true,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};
 await page.route('**/api/auth/get-session',r=>r.fulfill({json:{user,session:{id:'batch-test-session',userId:user.id,expiresAt:new Date(Date.now()+86400000).toISOString(),token:'local-test-session'}}}));
 const premiumActive=entitlement==='premium',wallet=entitlement==='wallet';let consumed=0;
 await page.route('**/api/billing/status',r=>r.fulfill({json:{data:{userId:user.id,purchasedCredits:wallet?75:0,aiCreditsRemaining:wallet?75:premiumActive?100:0,premiumActive,plan:premiumActive?'monthly':null,checkoutBlocked:premiumActive,checkoutEnabled:true,usage:{total:premiumActive?100:0,used:0,reserved:0,remaining:premiumActive?100:0}}}}));
 await page.route('**/api/batch/credits',async route=>{const body=route.request().postDataJSON() as {action:string;operationId:string;billableItemIds?:string[];success?:boolean};if(body.action==='reserve')return route.fulfill({json:{data:{operationId:body.operationId,state:'reserved',maxCredits:body.billableItemIds!.length,reservedCredits:body.billableItemIds!.length,consumedCredits:0,reused:false}}});if(body.action==='settle-item'){if(body.success)consumed++;return route.fulfill({json:{data:{operationId:body.operationId,itemId:'settled',state:body.success?'consumed':'released',consumed:body.success,reused:false}}});}return route.fulfill({json:{data:{operationId:body.operationId,state:'settled',releasedCredits:0,reused:false}}});});
 await openBatch(page,'resize');
 const images=await Promise.all(Array.from({length:6},(_,i)=>imageFile(`signed-${i}.png`,40,30)));
 await page.locator('input[aria-label="Choose images to resize"]').setInputFiles(images);
 await page.getByLabel('Maximum width').fill('20');
 await page.getByLabel('Maximum height').fill('20');
 if(premiumActive||wallet)await expect(page.getByText(/Up to 100 images per paid batch/)).toBeVisible();
 if(premiumActive||wallet){
  await page.getByRole('button',{name:'Resize 6 images',exact:true}).click();
  await expect(page.getByRole('alertdialog',{name:'Confirm credit use'})).toContainText('up to 1 credit');
  await page.getByRole('button',{name:'Confirm and process'}).click();
  await expect(page.locator('section[aria-labelledby="batch-results-heading"]').getByText('6 ready · 0 failed',{exact:true})).toBeVisible();
  expect(consumed).toBe(1);
 }else{
  await page.getByRole('button',{name:'Get credits'}).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button',{name:'Close plans'}).click();
  await expect(page.getByRole('button',{name:'Resize 5 images',exact:true})).toBeEnabled();
  expect(consumed).toBe(0);
 }
 await expect(page.getByText('Restore a previous Batch Pass')).toHaveCount(0);
});

test("a Premium account with zero Credits sees the maximum cost and reserves nothing",async({page})=>{
 const user={id:'zero-credit-batch',name:'Zero balance',email:'zero@example.test',emailVerified:true,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};let reservations=0;
 await page.route('**/api/auth/get-session',r=>r.fulfill({json:{user,session:{id:'zero-credit-session',userId:user.id,expiresAt:new Date(Date.now()+86400000).toISOString(),token:'local-test-session'}}}));
 await page.route('**/api/billing/status',r=>r.fulfill({json:{data:{userId:user.id,purchasedCredits:0,aiCreditsRemaining:0,premiumActive:true,plan:'monthly',checkoutBlocked:true,checkoutEnabled:true,usage:{total:100,used:100,reserved:0,remaining:0}}}}));
 await page.route('**/api/batch/credits',async route=>{reservations++;return route.fulfill({status:500,json:{error:{message:'unexpected reservation'}}});});
 await openBatch(page,'resize');
 const images=await Promise.all(Array.from({length:6},(_,i)=>imageFile(`zero-${i}.png`,40,30)));
 await page.locator('input[aria-label="Choose images to resize"]').setInputFiles(images);
 await page.getByLabel('Maximum width').fill('20');
 await page.getByLabel('Maximum height').fill('20');
 await expect(page.getByText('6 ready · 0 invalid · 6 selected')).toBeVisible();
 await expect(page.getByText(/Maximum cost for this selection: 1 credit/)).toBeVisible();
 await page.getByRole('button',{name:'Resize 6 images',exact:true}).click();
 await expect(page.getByRole('dialog',{name:'Finish your batch.'})).toBeVisible();
 await expect(page.getByRole('alert')).toContainText('Your balance is 0');
 await expect(page.locator('section[aria-labelledby="batch-results-heading"]')).toHaveCount(0);
 expect(reservations).toBe(0);
});
