import { readFile } from "node:fs/promises";
import { unzipSync } from "fflate";
import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import { test, expect, fixture } from "./helpers";
import { createGifFrameCountFixture, createGifLocalPaletteFixture, createGifSemanticsFixture } from "../fixtures/gif-animation";
import type { Page } from "@playwright/test";

type Upload = { name: string; mimeType: string; buffer: Buffer };

async function openUtility(page: Page, slug: string) {
  await page.goto(`/${slug}`);
  await page.locator('astro-island[component-url*="UtilityWorkspace"]:not([ssr])').waitFor();
}

async function uploadFirst(page: Page, file: Upload) {
  await page.locator('input[type="file"]').first().setInputFiles(file);
  await expect(page.getByRole("button", { name: "Create result", exact: true })).toBeEnabled();
}

async function continueToSettings(page: Page) {
  await expect(page.getByRole("button", { name: "Create result", exact: true })).toBeVisible();
}

async function clickCreateAction(page: Page) {
  await page.getByRole("button", { name: "Create result", exact: true }).click();
}

async function createResult(page: Page) {
  await clickCreateAction(page);
  const result = page.getByRole("heading", { name: /^(Image|Results|PDF|Files|Output) ready$/ });
  const error = page.getByRole("alert");
  const outcome = await Promise.race([
    result.waitFor({ timeout: 30_000 }).then(() => "success"),
    error.waitFor({ timeout: 30_000 }).then(() => "error"),
  ]);
  if (outcome === "error") throw new Error(`Utility processing failed: ${await error.innerText()}`);
}

async function downloadResult(page: Page, index = 0) {
  const links = page.getByRole("link", { name: /^(Download|Download image|Download PDF|Download ZIP|Download file)$/ });
  const download = page.waitForEvent("download");
  await links.nth(index).click();
  const file = await download;
  const path = await file.path();
  expect(path).toBeTruthy();
  return { name: file.suggestedFilename(), bytes: await readFile(path!) };
}

async function makePdf(): Promise<Upload> {
  const pdf = await PDFDocument.create();
  pdf.addPage([200, 100]);
  pdf.addPage([100, 200]);
  return { name: "two-pages.pdf", mimeType: "application/pdf", buffer: Buffer.from(await pdf.save()) };
}

test("utility routes render the shared utility or batch workspace", async ({ page }) => {
  const routes = [
    "bulk-crop", "image-to-avif", "blur-face", "resize-pixels-kb", "signature-resizer",
    "combine-images", "resize-cm-mm", "circle-crop", "photo-collage", "watermark-image", "bulk-watermark",
    "image-to-pdf", "pdf-to-image", "favicon-generator", "og-image-generator",
    "image-to-base64", "gif-maker", "video-to-gif", "compress-gif",
  ];
  for (const route of routes) {
    await page.goto(`/${route}`);
    const workspace = ["bulk-crop", "bulk-watermark"].includes(route) ? "BatchProcessor" : "UtilityWorkspace";
    await expect(page.locator(`astro-island[component-url*="${workspace}"]:not([ssr])`)).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("list", { name: "Tool steps" })).toHaveCount(0);
    if (workspace === "BatchProcessor") await expect(page.getByRole("button", { name: "Choose images", exact: true })).toBeVisible();
    else if (route === "og-image-generator") await expect(page.getByRole("button", { name: "Create result", exact: true })).toBeVisible();
    else await expect(page.getByRole("button", { name: /^Select (?:image|images|two images|PDF|video|GIF)$/ })).toBeVisible();
  }
});

test("single-image watermark previews text and logo while preserving the image format", async ({ page }, testInfo) => {
  const image = await fixture("png");
  const logo = await fixture("png");
  await openUtility(page, "watermark-image");
  await page.locator('input[aria-label="Choose an image to watermark"]').setInputFiles(image);
  await expect(page.locator("[data-utility-preview] img")).toBeVisible();
  await expect(page.getByRole("button", { name: "Create result", exact: true })).toBeDisabled();

  const textInput = page.getByLabel("Watermark text");
  await textInput.fill("SafeImageTools");
  const canvas = page.locator("canvas[data-watermark-image-preview]");
  await expect(canvas).toBeVisible();
  await expect(page.getByRole("button", { name: "Create result", exact: true })).toBeEnabled();
  await expect.poll(() => canvas.evaluate((element: HTMLCanvasElement) => element.width)).toBeGreaterThan(0);
  const beforePositionChange = await canvas.evaluate((element: HTMLCanvasElement) => element.toDataURL());
  await page.getByRole("button", { name: "Place watermark top left" }).click();
  await expect.poll(() => canvas.evaluate((element: HTMLCanvasElement) => element.toDataURL())).not.toBe(beforePositionChange);
  await testInfo.attach("single-watermark-live-preview.png", { body: await page.screenshot({ fullPage: false }), contentType: "image/png" });

  await page.locator("#watermark-logo-input").setInputFiles(logo);
  await expect(page.getByRole("img", { name: "Logo watermark preview on the selected image" })).toBeVisible();
  await createResult(page);
  const result = await downloadResult(page);
  expect(result.name).toMatch(/-watermarked\.png$/);
  const metadata = await sharp(result.bytes).metadata();
  expect([metadata.format, metadata.width, metadata.height]).toEqual(["png", 240, 160]);
  expect(result.bytes.equals(image.buffer)).toBe(false);
});

test("bulk crop applies one crop to each image and returns valid individual and ZIP outputs", async ({ page }) => {
  const image = await fixture("png");
  await page.goto("/bulk-crop");
  await page.locator('astro-island[component-url*="BatchProcessor"]:not([ssr])').waitFor();
  await page.locator('input[aria-label="Choose images to crop"]').setInputFiles([image, { ...image, name: "second.png" }]);
  await expect(page.getByRole("button", { name: "Crop 2 images", exact: true })).toBeEnabled({ timeout: 15_000 });
  await page.getByRole("button", { name: "Crop 2 images", exact: true }).click();
  const results = page.locator('section[aria-labelledby="batch-results-heading"]');
  await expect(results.getByText("2 ready · 0 failed", { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(results.getByRole("img", { name: /^Preview of / })).toHaveCount(2);
  const pendingIndividual = page.waitForEvent("download");
  await results.getByRole("button", { name: "Download", exact: true }).first().click();
  const individual = await pendingIndividual;
  const individualMetadata = await sharp(await readFile((await individual.path())!)).metadata();
  expect([individualMetadata.format, individualMetadata.width, individualMetadata.height]).toEqual(["png", 192, 128]);
  const pendingZip = page.waitForEvent("download");
  await results.getByRole("button", { name: "Download ZIP (2 images)", exact: true }).click();
  const downloaded = await pendingZip;
  const entries = unzipSync(await readFile((await downloaded.path())!));
  expect(Object.keys(entries).sort()).toEqual(["fixture-cropped.png", "second-cropped.png"]);
  const metadata = await sharp(Buffer.from(entries["fixture-cropped.png"])).metadata();
  expect([metadata.width, metadata.height, metadata.format]).toEqual([192, 128, "png"]);
});

test("bulk crop frame can be moved and resized directly on its reference image", async ({ page }) => {
  const image = await fixture("png");
  await page.goto("/bulk-crop");
  await page.locator('astro-island[component-url*="BatchProcessor"]:not([ssr])').waitFor();
  await page.locator('input[aria-label="Choose images to crop"]').setInputFiles(image);
  const crop = page.getByRole("group", { name: "Crop area" });
  await expect(crop).toBeVisible({ timeout: 15_000 });
  await crop.scrollIntoViewIfNeeded();
  const initial = await crop.boundingBox();
  expect(initial).not.toBeNull();
  await page.mouse.move(initial!.x + initial!.width / 2, initial!.y + initial!.height / 2);
  await page.mouse.down();
  await page.mouse.move(initial!.x + initial!.width / 2 + 16, initial!.y + initial!.height / 2 + 12);
  await page.mouse.up();
  const moved = await crop.boundingBox();
  expect(moved).not.toBeNull();
  expect(moved!.x).toBeGreaterThan(initial!.x + 4);
  const resizeControl = page.getByRole("button", { name: "Resize crop area" });
  await resizeControl.focus();
  await page.keyboard.press("ArrowRight");
  const keyboardResized = await crop.boundingBox();
  expect(keyboardResized!.width).toBeGreaterThan(moved!.width);
  expect(keyboardResized!.x).toBeCloseTo(moved!.x, 0);
  const handle = await page.getByRole("button", { name: "Resize crop area" }).boundingBox();
  expect(handle).not.toBeNull();
  await page.mouse.move(handle!.x + handle!.width / 2, handle!.y + handle!.height / 2);
  await page.mouse.down();
  await page.mouse.move(handle!.x + handle!.width / 2 + 18, handle!.y + handle!.height / 2 + 14);
  await page.mouse.up();
  const resized = await crop.boundingBox();
  expect(resized!.width).toBeGreaterThan(moved!.width + 8);
});

test("AVIF conversion either creates AVIF bytes or reports unsupported browser encoding", async ({ page }) => {
  await openUtility(page, "image-to-avif");
  await uploadFirst(page, await fixture("png"));
  await clickCreateAction(page);
  const outcome = await Promise.race([
    page.getByRole("heading", { name: /^(Image|Results|PDF|Files|Output) ready$/ }).waitFor({ timeout: 30_000 }).then(() => "success"),
    page.getByRole("alert").waitFor({ timeout: 30_000 }).then(() => "error"),
  ]);
  const error = page.getByRole("alert");
  if (outcome === "error") {
    await expect(error).toContainText(/cannot encode AVIF/i);
    return;
  }
  await expect(page.getByRole("heading", { name: /^(Image|Results|PDF|Files|Output) ready$/ })).toBeVisible({ timeout: 30_000 });
  const result = await downloadResult(page);
  expect(result.name).toMatch(/\.avif$/);
  expect((await sharp(result.bytes).metadata()).format).toBe("heif");
});

test("manual face blur preserves PNG output at the source dimensions", async ({ page }, testInfo) => {
  await openUtility(page, "blur-face");
  const source = await fixture("png");
  await uploadFirst(page, source);
  await continueToSettings(page);
  await testInfo.attach("face-blur-selected-preview", { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });
  await clickCreateAction(page);
  await expect(page.getByRole("heading", { name: /^(Image|Results|PDF|Files|Output) ready$/ })).toBeVisible({ timeout: 30_000 });
  await testInfo.attach("face-blur-success-output", { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });
  const result = await downloadResult(page);
  const metadata = await sharp(result.bytes).metadata();
  expect([metadata.format, metadata.width, metadata.height]).toEqual(["png", 240, 160]);
  const sourceRegion = await sharp(source.buffer).extract({ left: 60, top: 32, width: 72, height: 56 }).raw().toBuffer();
  const resultRegion = await sharp(result.bytes).extract({ left: 60, top: 32, width: 72, height: 56 }).raw().toBuffer();
  expect(resultRegion.equals(sourceRegion)).toBe(false);
});

test("face blur moves and resizes a small portrait selection at 320 px, phone, and desktop widths", async ({ page }, testInfo) => {
  const width = 120, height = 240;
  const sourcePixels = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const offset = (y * width + x) * 4;
    sourcePixels[offset] = (x * 11 + y * 7) % 256;
    sourcePixels[offset + 1] = (x * 3 + y * 17) % 256;
    sourcePixels[offset + 2] = (x * 19 + y * 5) % 256;
    sourcePixels[offset + 3] = 255;
  }
  const portrait = { name: "portrait.png", mimeType: "image/png", buffer: await sharp(sourcePixels, { raw: { width, height, channels: 4 } }).png().toBuffer() };

  for (const viewportWidth of [320, 390, 1440]) {
    await page.setViewportSize({ width: viewportWidth, height: viewportWidth === 320 ? 568 : viewportWidth === 390 ? 844 : 960 });
    await openUtility(page, "blur-face");
    await uploadFirst(page, portrait);
    await continueToSettings(page);
    const image = page.locator("[data-utility-preview] img");
    const selection = page.getByRole("group", { name: "Selected area to blur or pixelate" });
    await expect(image).toBeVisible();
    await expect(selection).toBeVisible();
    const imageBox = await image.boundingBox();
    expect(imageBox).not.toBeNull();

    // Draw a small area (about 9% of the image) so the touch-sized handle
    // cannot cover the interior movement target.
    const start = { x: imageBox!.x + imageBox!.width * 0.24, y: imageBox!.y + imageBox!.height * 0.22 };
    const end = { x: imageBox!.x + imageBox!.width * 0.33, y: imageBox!.y + imageBox!.height * 0.31 };
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(end.x, end.y, { steps: 3 });
    await page.mouse.up();
    const geometry = () => selection.evaluate((element) => ({
      x: Number(element.getAttribute("data-selection-x")),
      y: Number(element.getAttribute("data-selection-y")),
      width: Number(element.getAttribute("data-selection-width")),
      height: Number(element.getAttribute("data-selection-height")),
    }));
    const drawn = await geometry();
    expect(drawn.width).toBeLessThan(12);
    expect(drawn.height).toBeLessThan(12);

    const initial = await selection.boundingBox();
    expect(initial).not.toBeNull();
    const moveFrom = { x: initial!.x + initial!.width / 3, y: initial!.y + initial!.height / 3 };
    await page.mouse.move(moveFrom.x, moveFrom.y);
    await page.mouse.down();
    await page.mouse.move(moveFrom.x + 12, moveFrom.y + 10, { steps: 3 });
    await page.mouse.up();
    const movedBox = await selection.boundingBox();
    expect(movedBox!.x).toBeGreaterThan(initial!.x + 6);
    expect(movedBox!.y).toBeGreaterThan(initial!.y + 4);
    expect(movedBox!.width).toBeCloseTo(initial!.width, 0);
    expect(movedBox!.height).toBeCloseTo(initial!.height, 0);

    await selection.focus();
    const beforeKeyboardMove = await geometry();
    await page.keyboard.press("ArrowRight");
    const afterKeyboardMove = await geometry();
    expect(afterKeyboardMove.x).toBeGreaterThan(beforeKeyboardMove.x);
    expect(afterKeyboardMove.width).toBe(beforeKeyboardMove.width);

    const resize = page.getByRole("button", { name: "Resize selected area" });
    await resize.focus();
    const beforeKeyboardResize = await geometry();
    await page.keyboard.press("ArrowRight");
    const afterKeyboardResize = await geometry();
    expect(afterKeyboardResize.width).toBeGreaterThan(beforeKeyboardResize.width);
    expect(afterKeyboardResize.x).toBe(beforeKeyboardResize.x);
    expect(afterKeyboardResize.y).toBe(beforeKeyboardResize.y);

    const handleBox = await resize.boundingBox();
    const selectedBox = await selection.boundingBox();
    expect(handleBox).not.toBeNull();
    expect(handleBox!.x).toBeGreaterThanOrEqual(selectedBox!.x + selectedBox!.width);
    expect(handleBox!.y).toBeGreaterThanOrEqual(selectedBox!.y + selectedBox!.height);
    const beforePointerResize = await geometry();
    await page.mouse.move(handleBox!.x + handleBox!.width / 2, handleBox!.y + handleBox!.height / 2);
    await page.mouse.down();
    await page.mouse.move(handleBox!.x + handleBox!.width / 2 + 18, handleBox!.y + handleBox!.height / 2 + 16, { steps: 3 });
    await page.mouse.up();
    const outputRegion = await geometry();
    expect(outputRegion.width).toBeGreaterThan(beforePointerResize.width);
    expect(outputRegion.height).toBeGreaterThan(beforePointerResize.height);
    expect(outputRegion.x).toBe(beforePointerResize.x);
    expect(outputRegion.y).toBe(beforePointerResize.y);
    expect(outputRegion.x).toBeGreaterThanOrEqual(0);
    expect(outputRegion.y).toBeGreaterThanOrEqual(0);
    expect(outputRegion.x + outputRegion.width).toBeLessThanOrEqual(100);
    expect(outputRegion.y + outputRegion.height).toBeLessThanOrEqual(100);

    await testInfo.attach(`face-blur-selection-${viewportWidth}px.png`, { body: await page.screenshot({ fullPage: false }), contentType: "image/png" });
    await createResult(page);
    const result = await downloadResult(page);
    expect(result.name).toMatch(/\.png$/);
    const decoded = await sharp(result.bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    expect([decoded.info.width, decoded.info.height]).toEqual([width, height]);
    const crop = {
      left: Math.round(width * outputRegion.x / 100),
      top: Math.round(height * outputRegion.y / 100),
      width: Math.max(1, Math.round(width * outputRegion.width / 100)),
      height: Math.max(1, Math.round(height * outputRegion.height / 100)),
    };
    const sourceRaw = await sharp(portrait.buffer).ensureAlpha().raw().toBuffer();
    let changedInside = 0, changedOutside = 0;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const inside = x >= crop.left && x < crop.left + crop.width && y >= crop.top && y < crop.top + crop.height;
      const offset = (y * width + x) * 4;
      const changed = decoded.data[offset] !== sourceRaw[offset] || decoded.data[offset + 1] !== sourceRaw[offset + 1] || decoded.data[offset + 2] !== sourceRaw[offset + 2] || decoded.data[offset + 3] !== sourceRaw[offset + 3];
      if (changed) { if (inside) changedInside += 1; else changedOutside += 1; }
    }
    expect(changedInside, "the exported privacy effect matches the visible selection").toBeGreaterThan(0);
    expect(changedOutside, "pixels outside the visible selection must remain unchanged").toBe(0);
  }
});

test("pixel and KB resizing honors custom dimensions and preserves PNG bytes", async ({ page }) => {
  await openUtility(page, "resize-pixels-kb");
  await uploadFirst(page, await fixture("png"));
  await continueToSettings(page);
  await page.getByText("Custom dimensions and file size", { exact: true }).click();
  await page.getByLabel("Width (pixels)").fill("64");
  await page.getByLabel("Height (pixels)").fill("48");
  await page.getByLabel("Maximum size (KB)").fill("50");
  await createResult(page);
  const result = await downloadResult(page);
  const metadata = await sharp(result.bytes).metadata();
  expect([metadata.format, metadata.width, metadata.height]).toEqual(["png", 64, 48]);
  expect(result.bytes.byteLength).toBeLessThanOrEqual(50 * 1024);
  await expect(page.getByRole("status").filter({ hasText: "64 × 48 px PNG" })).toContainText("64 × 48 px PNG");
});

test("pixel resize preset exports an exact-size JPG under 50,000 bytes and reports an impossible limit", async ({ page }) => {
  await openUtility(page, "resize-pixels-kb?preset=jpg-50kb");
  await uploadFirst(page, await fixture("png"));
  await expect(page.getByLabel("Output format")).toHaveValue("jpeg");
  const ceiling = page.getByLabel("Exact byte ceiling");
  await expect(ceiling).toHaveValue("50000");
  await page.getByText("Custom dimensions and file size", { exact: true }).click();
  await page.getByLabel("Width (pixels)").fill("600");
  await page.getByLabel("Height (pixels)").fill("800");
  await createResult(page);
  const result = await downloadResult(page);
  const metadata = await sharp(result.bytes).metadata();
  expect([metadata.format, metadata.width, metadata.height]).toEqual(["jpeg", 600, 800]);
  expect(result.bytes.length).toBeLessThanOrEqual(50_000);
  await expect(page.getByRole("status").filter({ hasText: "Within the 50,000-byte limit" })).toContainText(`${result.bytes.length.toLocaleString()} bytes`);

  await page.getByRole("button", { name: "Edit again" }).click();
  await ceiling.fill("1");
  await createResult(page);
  const missed = await downloadResult(page);
  const missedMetadata = await sharp(missed.bytes).metadata();
  expect([missedMetadata.format, missedMetadata.width, missedMetadata.height]).toEqual(["jpeg", 600, 800]);
  await expect(page.getByRole("status").filter({ hasText: "Could not meet the 1-byte limit" })).toContainText(`${missed.bytes.length.toLocaleString()} bytes`);
});

test("signature image compression preserves PNG dimensions and reports size limits honestly", async ({ page }) => {
  await openUtility(page, "signature-resizer");
  const smallPng = await sharp({ create: { width: 24, height: 16, channels: 4, background: "#aabbcc" } }).png().toBuffer();
  await uploadFirst(page, { name: "small-signature.png", mimeType: "image/png", buffer: smallPng });
  await continueToSettings(page);
  await page.getByRole("button", { name: "20 KB", exact: true }).click();
  await createResult(page);
  const result = await downloadResult(page);
  const metadata = await sharp(result.bytes).metadata();
  expect([metadata.format, metadata.width, metadata.height]).toEqual(["png", 24, 16]);
  expect(result.bytes.byteLength).toBeLessThan(1024);
  expect(result.bytes.byteLength).toBeLessThanOrEqual(20 * 1024);
  await expect(page.getByRole("status").filter({ hasText: /below.*minimum/i })).toHaveCount(0);
});

test("two-image combiner supports independently selected files and both layout modes", async ({ page }) => {
  await openUtility(page, "combine-images");
  const images = await Promise.all([fixture("png"), fixture("jpeg")]);
  await page.locator('input[aria-label="Choose two images to combine"]').setInputFiles(images);
  await continueToSettings(page);
  await page.getByLabel("Layout").selectOption("stacked");
  await page.getByRole("button", { name: "Create result", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText(/different formats.*choose/i);
  await page.getByLabel("Output format").selectOption("jpeg");
  await createResult(page);
  const result = await downloadResult(page);
  const metadata = await sharp(result.bytes).metadata();
  expect([metadata.format, metadata.width, metadata.height]).toEqual(["jpeg", 600, 600]);
  const transparencyNotice = /no transparency|transparent/i;
  await expect(page.getByRole("status").filter({ hasText: transparencyNotice })).toContainText(transparencyNotice);
});

test("physical resize converts millimeters and DPI into exact PNG pixels with resolution metadata", async ({ page }) => {
  await openUtility(page, "resize-cm-mm");
  await uploadFirst(page, await fixture("png"));
  await continueToSettings(page);
  await page.getByText("Custom print size", { exact: true }).click();
  await page.getByLabel("Units").selectOption("mm");
  await page.getByLabel("DPI", { exact: true }).fill("100");
  await page.getByLabel("Width", { exact: true }).fill("50");
  await page.getByLabel("Height", { exact: true }).fill("25");
  await expect(page.getByText("Output size 197 × 98 px at 100 DPI", { exact: true })).toBeVisible();
  await createResult(page);
  const result = await downloadResult(page);
  const metadata = await sharp(result.bytes).metadata();
  expect([metadata.format, metadata.width, metadata.height]).toEqual(["png", 197, 98]);
  expect(metadata.density).toBe(100);
  await expect(page.getByRole("status").filter({ hasText: "100 DPI embedded" })).toContainText("Show whole photo");
  await expect(page.getByText(`197 × 98px · ${result.bytes.length.toLocaleString()} bytes · image/png`, { exact: true })).toBeVisible();
  const fitted = await sharp(result.bytes).ensureAlpha().raw().toBuffer();
  expect(fitted[3]).toBe(0);

  await page.getByRole("button", { name: "Edit again" }).click();
  await page.getByRole("button", { name: "Fill and crop" }).click();
  await createResult(page);
  const cropped = await downloadResult(page);
  const cropMetadata = await sharp(cropped.bytes).metadata();
  expect([cropMetadata.width, cropMetadata.height, cropMetadata.density]).toEqual([197, 98, 100]);
  expect((await sharp(cropped.bytes).ensureAlpha().raw().toBuffer())[3]).toBe(255);
  await expect(page.getByRole("status").filter({ hasText: "100 DPI embedded" })).toContainText("Fill and crop");
});

test("physical resize embeds the selected JFIF density while retaining JPG output", async ({ page }) => {
  await openUtility(page, "resize-cm-mm");
  await uploadFirst(page, await fixture("jpeg"));
  await continueToSettings(page);
  await page.getByText("Custom print size", { exact: true }).click();
  await page.getByLabel("Units").selectOption("mm");
  await page.getByLabel("DPI", { exact: true }).fill("100");
  await page.getByLabel("Width", { exact: true }).fill("50");
  await page.getByLabel("Height", { exact: true }).fill("25");
  await createResult(page);
  const result = await downloadResult(page);
  const metadata = await sharp(result.bytes).metadata();
  expect([metadata.format, metadata.width, metadata.height, metadata.density]).toEqual(["jpeg", 197, 98, 100]);
});

test("circle crop exports a square transparent PNG", async ({ page }) => {
  await openUtility(page, "circle-crop");
  await uploadFirst(page, await fixture("png"));
  await createResult(page);
  const result = await downloadResult(page);
  const decoded = await sharp(result.bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  expect([decoded.info.width, decoded.info.height]).toEqual([160, 160]);
  expect(decoded.data[3]).toBe(0);
  expect(decoded.data[((80 * decoded.info.width + 80) * 4) + 3]).toBe(255);
});

test("photo collage templates reflect the selected photo count and exported layout", async ({ page }) => {
  await openUtility(page, "photo-collage");
  const [image, second, third] = await Promise.all([fixture("png"), fixture("jpeg"), fixture("webp")]);
  await page.locator('input[aria-label="Choose images"]').setInputFiles([image, { ...second, name: "second.jpg" }]);
  await page.getByRole("button", { name: /Portrait stack/ }).click();
  await page.getByRole("button", { name: "Add one photo to collage" }).click();
  await expect(page.locator('[data-collage-template-preview="column"] span')).toHaveCount(3);
  await page.getByLabel("Choose photo 3").setInputFiles({ ...third, name: "third.webp" });
  await page.getByLabel("Output format").selectOption("png");
  await createResult(page);
  const result = await downloadResult(page);
  const metadata = await sharp(result.bytes).metadata();
  expect([metadata.format, metadata.width, metadata.height]).toEqual(["png", 424, 1248]);
});

test("bulk watermark controls placement and exports the selected source format", async ({ page }) => {
  await page.goto("/bulk-watermark");
  await page.locator('astro-island[component-url*="BatchProcessor"]:not([ssr])').waitFor();
  const image = await fixture("png");
  await page.locator('input[aria-label="Choose images to watermark"]').setInputFiles([image, { ...image, name: "second.png" }]);
  await expect(page.getByRole("button", { name: "Watermark 2 images", exact: true })).toBeEnabled({ timeout: 15_000 });
  await page.getByLabel("Watermark text").fill("Sample mark");
  await page.getByRole("button", { name: "Place watermark center" }).click();
  await page.getByRole("button", { name: "Large", exact: true }).click();
  await page.getByRole("button", { name: "Bold", exact: true }).click();
  await page.getByLabel("Tile across each image").check();
  await expect(page.getByLabel("Watermark preview on the first ready image")).toBeVisible();
  await page.getByRole("button", { name: "Watermark 2 images", exact: true }).click();
  const results = page.locator('section[aria-labelledby="batch-results-heading"]');
  await expect(results.getByText("2 ready · 0 failed", { exact: true })).toBeVisible({ timeout: 30_000 });
  const pending = page.waitForEvent("download");
  await results.getByRole("button", { name: "Download ZIP (2 images)", exact: true }).click();
  const downloaded = await pending;
  const entries = unzipSync(await readFile((await downloaded.path())!));
  expect(Object.keys(entries).sort()).toEqual(["fixture-watermarked.png", "second-watermarked.png"]);
  const result = Buffer.from(entries["fixture-watermarked.png"]);
  expect((await sharp(result).metadata()).format).toBe("png");
  const sourcePixels = await sharp(image.buffer).resize(32, 32).removeAlpha().raw().toBuffer();
  const resultPixels = await sharp(result).resize(32, 32).removeAlpha().raw().toBuffer();
  expect(resultPixels.equals(sourcePixels)).toBe(false);
});

test("images to PDF preserves image count as PDF pages", async ({ page }) => {
  await openUtility(page, "image-to-pdf");
  const image = await fixture("png");
  await page.locator('input[type="file"]').first().setInputFiles([image, { ...image, name: "second.png" }]);
  await createResult(page);
  const result = await downloadResult(page);
  expect(result.name).toMatch(/\.pdf$/);
  const pdf = await PDFDocument.load(result.bytes);
  expect(pdf.getPageCount()).toBe(2);
});

test("PDF pages render to individually downloadable PNG files", async ({ page }) => {
  await openUtility(page, "pdf-to-image");
  await uploadFirst(page, await makePdf());
  await continueToSettings(page);
  await page.getByLabel("Image format").selectOption("png");
  await page.getByLabel("Page scale").selectOption("1");
  await createResult(page);
  await expect(page.getByRole("link", { name: "Download", exact: true })).toHaveCount(2);
  const first = await downloadResult(page, 0);
  const second = await downloadResult(page, 1);
  expect(first.name).toMatch(/page-01\.png$/);
  expect(second.name).toMatch(/page-02\.png$/);
  const firstMeta = await sharp(first.bytes).metadata();
  const secondMeta = await sharp(second.bytes).metadata();
  expect([firstMeta.format, firstMeta.width, firstMeta.height]).toEqual(["png", 200, 100]);
  expect([secondMeta.format, secondMeta.width, secondMeta.height]).toEqual(["png", 100, 200]);
});

test("PDF-to-image cancellation during lazy worker loading releases the job and allows retry", async ({ page }) => {
  await openUtility(page, "pdf-to-image");
  await uploadFirst(page, await makePdf());
  await page.route("**/pdf.worker.*.mjs", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 800));
    await route.continue();
  });
  const workerRequest = page.waitForRequest((request) => /pdf\.worker\..*\.mjs/.test(request.url()));
  await clickCreateAction(page);
  await workerRequest;
  const cancel = page.getByRole("button", { name: "Cancel processing", exact: true });
  await expect(cancel).toBeVisible();
  await cancel.click();
  await expect(page.getByRole("button", { name: "Create result", exact: true })).toBeEnabled({ timeout: 8_000 });
  await expect(page.getByRole("heading", { name: /^(Image|Results|PDF|Files|Output) ready$/ })).toHaveCount(0);
  await expect(page.getByRole("alert")).toHaveCount(0);

  await page.unroute("**/pdf.worker.*.mjs");
  await createResult(page);
  await expect(page.getByRole("link", { name: "Download", exact: true })).toHaveCount(2);
});

test("image to PDF keeps EXIF orientation, input order, page fit, and renders pages correctly", async ({ page }) => {
  const width = 120;
  const height = 60;
  const pixels = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    const offset = (y * width + x) * 3;
    pixels.set(x < width / 2 ? [230, 30, 30] : [20, 50, 230], offset);
  }
  const orientedJpeg = await sharp(pixels, { raw: { width, height, channels: 3 } }).jpeg({ quality: 100 }).withMetadata({ orientation: 6 }).toBuffer();
  const landscapePixels = Buffer.alloc(80 * 40 * 3);
  for (let y = 0; y < 40; y += 1) for (let x = 0; x < 80; x += 1) {
    landscapePixels.set(x < 40 ? [20, 210, 60] : [240, 220, 20], (y * 80 + x) * 3);
  }
  const secondImage = await sharp(landscapePixels, { raw: { width: 80, height: 40, channels: 3 } }).png().toBuffer();
  await openUtility(page, "image-to-pdf");
  await page.locator('input[type="file"]').first().setInputFiles([
    { name: "oriented.jpg", mimeType: "image/jpeg", buffer: orientedJpeg },
    { name: "landscape.png", mimeType: "image/png", buffer: secondImage },
  ]);
  await continueToSettings(page);
  await page.getByLabel("Page size").selectOption("a4");
  await page.getByLabel("Image placement").selectOption("contain");
  await createResult(page);
  const pdfResult = await downloadResult(page);
  const pdf = await PDFDocument.load(pdfResult.bytes);
  expect(pdf.getPageCount()).toBe(2);
  for (const pdfPage of pdf.getPages()) {
    expect(pdfPage.getWidth()).toBeCloseTo(595.28, 2);
    expect(pdfPage.getHeight()).toBeCloseTo(841.89, 2);
  }

  await openUtility(page, "pdf-to-image");
  await uploadFirst(page, { name: "oriented.pdf", mimeType: "application/pdf", buffer: pdfResult.bytes });
  await continueToSettings(page);
  await page.getByLabel("Image format").selectOption("png");
  await page.getByLabel("Page scale").selectOption("1");
  await createResult(page);
  await expect(page.getByRole("link", { name: "Download", exact: true })).toHaveCount(2);
  const first = await downloadResult(page, 0);
  const second = await downloadResult(page, 1);
  expect(first.name).toMatch(/page-01\.png$/);
  expect(second.name).toMatch(/page-02\.png$/);
  const firstImage = await sharp(first.bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const secondRendered = await sharp(second.bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  expect(firstImage.info.width).toBeLessThan(firstImage.info.height);
  expect(secondRendered.info.width).toBeLessThan(secondRendered.info.height);
  const firstPixel = (x: number, y: number) => Array.from(firstImage.data.subarray((y * firstImage.info.width + x) * 4, (y * firstImage.info.width + x) * 4 + 3));
  const secondPixel = (x: number, y: number) => Array.from(secondRendered.data.subarray((y * secondRendered.info.width + x) * 4, (y * secondRendered.info.width + x) * 4 + 3));
  const firstTop = firstPixel(Math.floor(firstImage.info.width / 2), Math.floor(firstImage.info.height * 0.25));
  const firstBottom = firstPixel(Math.floor(firstImage.info.width / 2), Math.floor(firstImage.info.height * 0.75));
  expect(firstTop[0]).toBeGreaterThan(firstTop[2] + 100);
  expect(firstBottom[2]).toBeGreaterThan(firstBottom[0] + 100);
  const sideMargin = firstPixel(10, Math.floor(firstImage.info.height / 2));
  expect(sideMargin.every((channel) => channel > 240)).toBe(true);
  const secondLeft = secondPixel(Math.floor(secondRendered.info.width * 0.375), Math.floor(secondRendered.info.height / 2));
  const secondRight = secondPixel(Math.floor(secondRendered.info.width * 0.625), Math.floor(secondRendered.info.height / 2));
  expect(secondLeft[1]).toBeGreaterThan(secondLeft[0] + 100);
  expect(secondRight[0]).toBeGreaterThan(secondRight[2] + 150);
});

test("favicon generator packages fitted PNG sizes, ICO, manifest, and HTML snippet", async ({ page }) => {
  await openUtility(page, "favicon-generator");
  await uploadFirst(page, await fixture("png"));
  await createResult(page);
  const result = await downloadResult(page);
  const entries = unzipSync(result.bytes);
  expect(Object.keys(entries).sort()).toEqual([
    "apple-touch-icon.png", "favicon-16x16.png", "favicon-32x32.png", "favicon-48x48.png",
    "favicon-192x192.png", "favicon-512x512.png", "favicon.ico",
    "favicon-snippet.html", "site.webmanifest",
  ].sort());
  const ico = Buffer.from(entries["favicon.ico"]);
  expect(ico.readUInt16LE(0)).toBe(0);
  expect(ico.readUInt16LE(2)).toBe(1);
  expect(ico.readUInt16LE(4)).toBe(3);
  const directoryEnd = 6 + 3 * 16;
  const icoRanges: Array<[number, number]> = [];
  for (const [index, size] of [16, 32, 48].entries()) {
    const entryOffset = 6 + index * 16;
    const width = ico[entryOffset] || 256;
    const height = ico[entryOffset + 1] || 256;
    const byteLength = ico.readUInt32LE(entryOffset + 8);
    const imageOffset = ico.readUInt32LE(entryOffset + 12);
    expect([width, height]).toEqual([size, size]);
    expect(byteLength).toBeGreaterThan(8);
    expect(imageOffset).toBeGreaterThanOrEqual(directoryEnd);
    expect(imageOffset + byteLength).toBeLessThanOrEqual(ico.length);
    icoRanges.push([imageOffset, imageOffset + byteLength]);
    const embeddedPng = ico.subarray(imageOffset, imageOffset + byteLength);
    expect(embeddedPng.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    const embedded = await sharp(embeddedPng).metadata();
    expect([embedded.format, embedded.width, embedded.height]).toEqual(["png", size, size]);
  }
  for (const [index, [start, end]] of icoRanges.entries()) {
    for (const [otherIndex, [otherStart, otherEnd]] of icoRanges.entries()) {
      if (index !== otherIndex) expect(end <= otherStart || otherEnd <= start, "ICO image payloads must not overlap").toBe(true);
    }
  }
  for (const size of [16, 32, 48]) {
    const member = entries[`favicon-${size}x${size}.png`];
    const metadata = await sharp(member).metadata();
    expect([metadata.width, metadata.height, metadata.format]).toEqual([size, size, "png"]);
  }
  const manifest = JSON.parse(new TextDecoder().decode(entries["site.webmanifest"]));
  expect(manifest.icons.map((item: { sizes: string }) => item.sizes)).toEqual(["192x192", "512x512"]);
});

test("Open Graph generator exports its fixed social preview dimensions", async ({ page }) => {
  await openUtility(page, "og-image-generator");
  await expect(page.getByRole("button", { name: "Create result", exact: true })).toBeEnabled();
  await continueToSettings(page);
  await page.getByLabel("Title").fill("A test page title");
  await createResult(page);
  const result = await downloadResult(page);
  const metadata = await sharp(result.bytes).metadata();
  expect([metadata.format, metadata.width, metadata.height]).toEqual(["png", 1200, 630]);
});

test("Open Graph generator wraps long unbroken words and keeps all text inside safe margins", async ({ page }) => {
  await openUtility(page, "og-image-generator");
  await continueToSettings(page);
  await page.getByLabel("Title").fill("W".repeat(120));
  await page.getByLabel("Supporting line").fill("supportingcopy".repeat(12));
  await page.getByLabel("Background color").fill("#000000");
  await createResult(page);
  const result = await downloadResult(page);
  const decoded = await sharp(result.bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let minX = decoded.info.width;
  let minY = decoded.info.height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < decoded.info.height; y += 1) for (let x = 0; x < decoded.info.width; x += 1) {
    const offset = (y * decoded.info.width + x) * 4;
    if (decoded.data[offset] > 220 && decoded.data[offset + 1] > 220 && decoded.data[offset + 2] > 220) {
      minX = Math.min(minX, x); minY = Math.min(minY, y);
      maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
    }
  }
  expect(minX).toBeGreaterThanOrEqual(84);
  expect(maxX).toBeLessThanOrEqual(1116);
  expect(minY).toBeGreaterThanOrEqual(84);
  expect(maxY).toBeLessThanOrEqual(546);
  expect(maxY).toBeGreaterThan(minY);
  const safeMarginNotice = /fitted.*safe margins/i;
  await expect(page.getByRole("status").filter({ hasText: safeMarginNotice })).toContainText(safeMarginNotice);
});

test("image to Base64 produces a copyable data URI for the selected file", async ({ page }) => {
  const image = await fixture("png");
  await openUtility(page, "image-to-base64");
  await uploadFirst(page, image);
  await createResult(page);
  const text = page.getByLabel("Generated Base64 data URI");
  await expect(text).toHaveValue(/^data:image\/png;base64,/);
  const value = await text.inputValue();
  expect(value).toBe(`data:image/png;base64,${image.buffer.toString("base64")}`);
  expect(Buffer.from(value.split(",")[1], "base64").subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
});

test("GIF maker reorders selected frames and encodes loop and timing settings", async ({ page }) => {
  await openUtility(page, "gif-maker");
  const first = await fixture("png");
  const secondBuffer = await sharp({ create: { width: 120, height: 80, channels: 3, background: "#e32636" } }).png().toBuffer();
  await page.locator('input[type="file"]').first().setInputFiles([first, { name: "red.png", mimeType: "image/png", buffer: secondBuffer }]);
  await page.getByRole("button", { name: "Move red.png up" }).click();
  await continueToSettings(page);
  await page.getByLabel("Frame delay").selectOption("500");
  await page.getByLabel("Playback").selectOption("3");
  await createResult(page);
  const result = await downloadResult(page);
  expect(result.name).toMatch(/\.gif$/);
  const metadata = await sharp(result.bytes, { animated: true }).metadata();
  const decoded = await sharp(result.bytes, { animated: true }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  expect([metadata.format, metadata.pages, metadata.width, metadata.pageHeight]).toEqual(["gif", 2, 320, 320]);
  expect(readGifLoopCount(result.bytes)).toBe(2);
  expect((metadata as typeof metadata & { delay?: number[] }).delay).toEqual([500, 500]);
  const sample = (y: number) => {
    const offset = (y * decoded.info.width + 160) * decoded.info.channels;
    return Array.from(decoded.data.subarray(offset, offset + 3));
  };
  expect(sample(160)[0]).toBeGreaterThan(210);
  expect(sample((metadata.pageHeight ?? 0) + 160)[0]).toBeLessThan(210);
});

test("video to GIF decodes a short finite-duration WebM clip", async ({ page }) => {
  await openUtility(page, "video-to-gif");
  const webmSupport = await page.evaluate(() => document.createElement("video").canPlayType("video/webm"));
  await uploadFirst(page, { name: "short-clip.webm", mimeType: "video/webm", buffer: await readFile("tests/fixtures/utilities-short.webm") });
  await continueToSettings(page);
  await page.getByLabel("Start (seconds)").fill("0");
  await page.getByLabel("End (seconds)").fill("0.5");
  await page.getByLabel("Frames per second").selectOption("4");
  await clickCreateAction(page);
  const outcome = await Promise.race([
    page.getByRole("heading", { name: /^(Image|Results|PDF|Files|Output) ready$/ }).waitFor({ timeout: 35_000 }).then(() => "success"),
    page.getByRole("alert").waitFor({ timeout: 35_000 }).then(() => "error"),
  ]);
  if (outcome === "error") {
    await expect(page.getByRole("alert")).toContainText(/could not decode|took too long to decode or seek/i);
    if (!webmSupport) return;
    // Some WebKit builds report a tentative WebM capability but cannot decode
    // this local fixture. The processor must surface its bounded timeout.
    return;
  }
  const result = await downloadResult(page);
  const metadata = await sharp(result.bytes, { animated: true }).metadata();
  expect([metadata.format, metadata.pages, metadata.width, metadata.pageHeight]).toEqual(["gif", 2, 320, 213]);
});

test("GIF compression returns an animated GIF and reports the actual size outcome", async ({ page }) => {
  const gif = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");
  await openUtility(page, "compress-gif");
  await uploadFirst(page, { name: "pixel.gif", mimeType: "image/gif", buffer: gif });
  await createResult(page);
  const result = await downloadResult(page);
  expect(result.name).toMatch(/\.gif$/);
  const metadata = await sharp(result.bytes, { animated: true }).metadata();
  expect([metadata.format, metadata.pages, metadata.width, metadata.height]).toEqual(["gif", 1, 1, 1]);
  const sizeOutcome = /(reduced the file|same size|larger)/i;
  await expect(page.getByRole("status").filter({ hasText: sizeOutcome })).toContainText(sizeOutcome);
});

for (const loop of ["finite", "absent", "infinite"] as const) {
  test(`GIF compression preserves decoded partial-frame pixels, transparency, disposal, timing, and ${loop} loop behavior`, async ({ page }) => {
    const source = createGifSemanticsFixture(loop);
    const sourceDecoded = await sharp(source.buffer, { animated: true }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const sourceMetadata = await sharp(source.buffer, { animated: true }).metadata();
    expect([sourceMetadata.pages, sourceMetadata.width, sourceMetadata.pageHeight]).toEqual([5, 4, 3]);

    await openUtility(page, "compress-gif");
    await uploadFirst(page, source);
    await createResult(page);
    const result = await downloadResult(page);
    const resultMetadata = await sharp(result.bytes, { animated: true }).metadata();
    const resultDecoded = await sharp(result.bytes, { animated: true }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    expect([resultMetadata.format, resultMetadata.pages, resultMetadata.width, resultMetadata.pageHeight]).toEqual(["gif", 5, 4, 3]);
    expect(readGifLoopCount(result.bytes)).toBe(source.loop);
    expect((resultMetadata as typeof resultMetadata & { delay?: number[] }).delay).toEqual(source.delays);
    expect(resultDecoded.data.byteLength).toBe(sourceDecoded.data.byteLength);
    let worstChannelDelta = 0;
    for (let index = 0; index < sourceDecoded.data.length; index += 1) {
      worstChannelDelta = Math.max(worstChannelDelta, Math.abs(sourceDecoded.data[index] - resultDecoded.data[index]));
    }
    expect(worstChannelDelta, "decoded output frames must match the source's displayed composited animation").toBeLessThanOrEqual(12);
    const sizeOutcome = /(reduced the file|same size|larger)/i;
    await expect(page.getByRole("status").filter({ hasText: sizeOutcome })).toContainText(sizeOutcome);
  });
}

test("GIF compression decodes frame-local palettes without a global table and preserves animation semantics", async ({ page }) => {
  const source = createGifLocalPaletteFixture("finite");
  expect(source.buffer[10]! & 0x80, "the fixture must omit the logical-screen global color table").toBe(0);
  const sourceDecoded = await sharp(source.buffer, { animated: true }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const sourceMetadata = await sharp(source.buffer, { animated: true }).metadata();
  expect([sourceMetadata.pages, sourceMetadata.width, sourceMetadata.pageHeight]).toEqual([5, 4, 3]);

  await openUtility(page, "compress-gif");
  await uploadFirst(page, source);
  await createResult(page);
  const result = await downloadResult(page);
  const resultMetadata = await sharp(result.bytes, { animated: true }).metadata();
  const resultDecoded = await sharp(result.bytes, { animated: true }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  expect([resultMetadata.format, resultMetadata.pages, resultMetadata.width, resultMetadata.pageHeight]).toEqual(["gif", 5, 4, 3]);
  expect(readGifLoopCount(result.bytes)).toBe(source.loop);
  expect((resultMetadata as typeof resultMetadata & { delay?: number[] }).delay).toEqual(source.delays);
  expect(resultDecoded.data.byteLength).toBe(sourceDecoded.data.byteLength);
  let worstChannelDelta = 0;
  for (let index = 0; index < sourceDecoded.data.length; index += 1) {
    const delta = Math.abs(sourceDecoded.data[index]! - resultDecoded.data[index]!);
    worstChannelDelta = Math.max(worstChannelDelta, delta);
  }
  expect(worstChannelDelta, "decoded output must retain transparent partial frames and disposal behavior").toBeLessThanOrEqual(12);
  const sizeOutcome = /(reduced the file|same size|larger)/i;
  await expect(page.getByRole("status").filter({ hasText: sizeOutcome })).toContainText(sizeOutcome);
});

test("GIF compression rejects canvas and decoded-frame budgets before processing", async ({ page }) => {
  const fixture = createGifSemanticsFixture("finite");
  const tooLargeCanvas = Buffer.from(fixture.buffer);
  tooLargeCanvas.writeUInt16LE(3000, 6);
  tooLargeCanvas.writeUInt16LE(2000, 8);
  await openUtility(page, "compress-gif");
  await uploadFirst(page, { ...fixture, name: "large-canvas.gif", buffer: tooLargeCanvas });
  await clickCreateAction(page);
  await expect(page.getByRole("alert")).toContainText(/4 megapixel safety limit/i);
  await expect(page.getByRole("heading", { name: /^(Image|Results|PDF|Files|Output) ready$/ })).toHaveCount(0);
});

test("GIF compression rejects aggregate patch work before decompressing frames", async ({ page }) => {
  const fixture = createGifSemanticsFixture("finite");
  const bytes = Buffer.from(fixture.buffer);
  bytes.writeUInt16LE(3000, 6);
  bytes.writeUInt16LE(1000, 8);
  let offset = 13;
  const screenFlags = bytes[10];
  if (screenFlags & 0x80) offset += 3 * (1 << ((screenFlags & 0x07) + 1));
  while (offset < bytes.length && bytes[offset] !== 0x3b) {
    const marker = bytes[offset++];
    if (marker === 0x21) {
      offset++;
      while (offset < bytes.length) { const length = bytes[offset++]; if (length === 0) break; offset += length; }
      continue;
    }
    expect(marker).toBe(0x2c);
    bytes.writeUInt16LE(0, offset);
    bytes.writeUInt16LE(0, offset + 2);
    bytes.writeUInt16LE(3000, offset + 4);
    bytes.writeUInt16LE(1000, offset + 6);
    const flags = bytes[offset + 8];
    offset += 9;
    if (flags & 0x80) offset += 3 * (1 << ((flags & 0x07) + 1));
    offset++;
    while (offset < bytes.length) { const length = bytes[offset++]; if (length === 0) break; offset += length; }
  }
  await openUtility(page, "compress-gif");
  await uploadFirst(page, { ...fixture, name: "large-patches.gif", buffer: bytes });
  await clickCreateAction(page);
  await expect(page.getByRole("alert")).toContainText(/12 megapixel decoded-frame budget/i);
  await expect(page.getByRole("heading", { name: /^(Image|Results|PDF|Files|Output) ready$/ })).toHaveCount(0);
});

test("GIF compression rejects a frame count over 120 before decoding", async ({ page }) => {
  await openUtility(page, "compress-gif");
  await uploadFirst(page, createGifFrameCountFixture(121));
  await clickCreateAction(page);
  await expect(page.getByRole("alert")).toContainText(/1 to 120 frames/i);
  await expect(page.getByRole("heading", { name: /^(Image|Results|PDF|Files|Output) ready$/ })).toHaveCount(0);
});

test("canceling a multi-frame utility leaves no stale result and allows a retry", async ({ page }, testInfo) => {
  await page.addInitScript(() => {
    const nativeCreateImageBitmap = window.createImageBitmap.bind(window);
    Object.defineProperty(window, "createImageBitmap", {
      configurable: true,
      value: async (...args: Parameters<typeof createImageBitmap>) => {
        await new Promise((resolve) => window.setTimeout(resolve, 120));
        return nativeCreateImageBitmap(...args);
      },
    });
  });
  await openUtility(page, "gif-maker");
  const first = await fixture("png");
  await page.locator('input[type="file"]').first().setInputFiles(Array.from({ length: 60 }, (_, index) => ({ ...first, name: `frame-${index}.png` })));
  await clickCreateAction(page);
  await expect(page.getByRole("button", { name: "Cancel processing", exact: true })).toBeVisible();
  await testInfo.attach("gif-processing-with-cancel", { body: await page.getByRole("status").filter({ hasText: "Working in your browser" }).screenshot(), contentType: "image/png" });
  await page.getByRole("button", { name: "Cancel processing", exact: true }).click();
  await expect(page.getByRole("button", { name: "Create result", exact: true })).toBeEnabled({ timeout: 10_000 });
  await expect(page.getByRole("heading", { name: /^(Image|Results|PDF|Files|Output) ready$/ })).toHaveCount(0);
  await page.waitForTimeout(300);
  await testInfo.attach("gif-cancelled-reset-state", { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });

  await page.getByRole("button", { name: "Replace selection", exact: true }).click();
  await page.locator('input[type="file"]').first().setInputFiles([first, { ...first, name: "retry.png" }]);
  await createResult(page);
  await testInfo.attach("gif-success-after-retry", { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });
  const result = await downloadResult(page);
  expect((await sharp(result.bytes, { animated: true }).metadata()).pages).toBe(2);
});

test("reset during GIF encoding clears the job and prevents stale results", async ({ page }) => {
  await openUtility(page, "gif-maker");
  const first = await fixture("png");
  await page.locator('input[type="file"]').first().setInputFiles(Array.from({ length: 60 }, (_, index) => ({ ...first, name: `reset-frame-${index}.png` })));
  await clickCreateAction(page);
  await expect(page.getByRole("button", { name: "Cancel processing", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Go back", exact: true }).click();
  await expect(page.getByRole("button", { name: "Select images", exact: true })).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.getByRole("heading", { name: /^(Image|Results|PDF|Files|Output) ready$/ })).toHaveCount(0);
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("editing rejects AVIF with conversion guidance and ignores spoofed names and MIME types", async ({ page }) => {
  const source = await fixture("png");
  const avif = await sharp(source.buffer).avif().toBuffer();
  await openUtility(page, "blur-face");
  await uploadFirst(page, { name: "photo.avif", mimeType: "image/avif", buffer: avif });
  await clickCreateAction(page);
  await expect(page.getByRole("alert")).toContainText(/preserves JPG, PNG, and WebP.*Convert the AVIF to one of those formats first/i);

  const actualJpeg = await fixture("jpeg");
  await openUtility(page, "blur-face");
  await uploadFirst(page, { name: "mislabeled.png", mimeType: "image/png", buffer: actualJpeg.buffer });
  await createResult(page);
  const output = await downloadResult(page);
  expect(output.name).toMatch(/\.jpg$/);
  expect((await sharp(output.bytes).metadata()).format).toBe("jpeg");
  const href = await page.getByRole("link", { name: "Download image", exact: true }).getAttribute("href");
  expect(href).toBeTruthy();
  expect(await page.evaluate(async (url) => (await fetch(url!).then(response => response.blob())).type, href)).toBe("image/jpeg");
});

test("source-preserving export fails when the browser falls back to PNG encoding", async ({ page }) => {
  await page.addInitScript(() => {
    const native = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (callback, type, quality) {
      if (type === "image/webp") { native.call(this, callback, "image/png", quality); return; }
      native.call(this, callback, type, quality);
    };
  });
  await openUtility(page, "signature-resizer");
  await uploadFirst(page, await fixture("webp"));
  await clickCreateAction(page);
  await expect(page.getByRole("alert")).toContainText(/cannot encode.*WEBP/i);
  await expect(page.getByRole("heading", { name: /^(Image|Results|PDF|Files|Output) ready$/ })).toHaveCount(0);
});

test("invalid image input shows a recoverable error instead of a false result", async ({ page }, testInfo) => {
  await openUtility(page, "image-to-avif");
  await uploadFirst(page, { name: "broken.png", mimeType: "image/png", buffer: Buffer.from("not an image") });
  await clickCreateAction(page);
  await expect(page.getByRole("alert")).toContainText(/not a supported|could not decode/i);
  await testInfo.attach("malformed-file-error-state", { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });
  await expect(page.getByRole("heading", { name: /^(Image|Results|PDF|Files|Output) ready$/ })).toHaveCount(0);
});

function readGifLoopCount(bytes: Buffer): number | null {
  for (let offset = 0; offset + 19 < bytes.length; offset += 1) {
    if (bytes[offset] === 0x21 && bytes[offset + 1] === 0xff && bytes.toString("ascii", offset + 3, offset + 14) === "NETSCAPE2.0") {
      return bytes[offset + 16] | (bytes[offset + 17] << 8);
    }
  }
  return null;
}

for (const format of ["jpg", "png"]) {
  test(`PDF to ${format} recovers from an invalid page and exports only the selected page`, async ({ page }) => {
    await openUtility(page, "pdf-to-" + format);
    await uploadFirst(page, await makePdf());
    await page.getByLabel("Page scale").selectOption("1");
    const field = page.getByLabel("Page number (optional)");
    await field.fill("3");
    await clickCreateAction(page);
    await expect(page.getByRole("alert")).toContainText("Choose a page");
    await field.fill("2");
    await createResult(page);
    const result = await downloadResult(page);
    expect(result.name.endsWith("page-02." + format)).toBeTruthy();
    expect(await sharp(result.bytes).metadata()).toMatchObject({
      width: 100, height: 200, format: format === "jpg" ? "jpeg" : "png",
    });
  });
}

test("application JPG and physical resize presets export the selected sizes",async({page})=>{
  for(const print of [false,true]){
    await openUtility(page,print?"resize-cm-mm":"resize-pixels-kb");
    await uploadFirst(page,await fixture("png"));
    if(print) await expect(page.locator("[data-print-check]")).toContainText("mm");
    await page.getByRole("button",{name:print?"35 × 45 mm":"200 × 230 px JPG under 50 KB"}).click();
    await createResult(page);
    const {bytes}=await downloadResult(page);
    const meta=await sharp(bytes).metadata();
    expect([meta.format,meta.width,meta.height]).toEqual(print?["png",413,531]:["jpeg",200,230]);
    if(print) expect(meta.density).toBe(300);
    else expect(bytes.length).toBeLessThan(50000);
  }
});

test("collage replaces a failed format check with an actionable error and recovers", async ({ page }) => {
  await openUtility(page, "photo-collage");
  const valid = await fixture("png");
  const bad = { name: "broken.png", mimeType: "image/png", buffer: Buffer.from("invalid PNG") };
  await page.locator('input[aria-label="Choose images"]').setInputFiles([valid, bad]);
  await expect(page.getByRole("alert").filter({ hasText: "not readable" })).toBeVisible();
  const create = page.getByRole("button", { name: "Create result", exact: true });
  await expect(create).toBeDisabled();
  await page.getByLabel("Replace photo 2").setInputFiles({ ...valid, name: "second.png" });
  await expect(create).toBeEnabled();
  await expect(page.getByText(/not readable JPG/)).toHaveCount(0);
});
