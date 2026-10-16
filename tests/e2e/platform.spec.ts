import sharp from "sharp";
import { test, expect, fixture, dimensions, openImage, activate, inViewport, downloadImage, outputPixel, previewPixel, nativeTouch } from "./helpers";

const routes = ["editor", "compress-image", "compress-image-to-50kb", "resize-image", "square-image", "square-image-cropper", "passport-size-photo", "resize-image-1080x1920", "resize-image-1920x1080", "crop-image", "crop-image-4x5", "crop-image-3x4", "crop-image-4x3", "crop-image-16x9", "crop-image-9x16", "adjust-image", "brighten-image", "darken-image", "image-filters", "grayscale-image", "invert-image", "sepia-filter", "convert-image", "jpg-to-png", "png-to-jpg", "jpg-to-webp", "png-to-webp", "webp-to-jpg", "webp-to-png", "rotate-image", "flip-image"];
const compactRoutes = ["editor", "resize-image", "compress-image", "adjust-image", "image-filters", "crop-image-9x16", "png-to-jpg", "rotate-image", "square-image"];

for (const slug of routes) test(`${slug}: select → settings → output → download → edit again`, async ({ page, isMobile }, testInfo) => {
  test.skip(/^(small|landscape)-/.test(testInfo.project.name) && !compactRoutes.includes(slug), "Small/landscape projects exercise every tool family; full mobile/desktop projects exercise all routes.");
  const input = slug.startsWith("jpg-to-") ? "jpeg" : slug.startsWith("webp-to-") ? "webp" : "png";
  await openImage(page, slug, await fixture(input));
  const webpSupported = await page.evaluate(() => document.createElement("canvas").toDataURL("image/webp").startsWith("data:image/webp;"));
  if (slug.endsWith("-to-webp") && !webpSupported) {
    await expect(page.getByRole("alert")).toContainText("cannot create WebP");
    await expect(page.getByRole("button", { name: "Convert to WebP", exact: true })).toBeDisabled();
    return;
  }
  if (slug === "editor") await activate(page, page.getByRole("button", { name: "Download (E)", exact: true }));
  if (slug === "rotate-image") await activate(page, page.locator("[data-transform-action=rotate-right]"));
  if (slug === "flip-image") await activate(page, page.locator("[data-transform-action=flip-horizontal]"));
  if (slug === "image-filters") await activate(page, page.getByRole("button", { name: "Mono", exact: true }));
  if (slug === "compress-image") await page.locator("#compression-target-kb").fill("50");
  if (slug === "resize-image") {
    await page.getByLabel("Keep aspect ratio").uncheck();
    await page.locator("#resize-width").fill("120");
    await page.locator("#resize-height").fill("90");
  }
  const action = page.getByRole("button", { name: /^(Crop image|Compress image|Resize image|Make image square|Resize to |Create result|Convert to |Rotate image|Flip image)/ }).last();
  // Desktop may need to scroll a bounded sidebar; phones must not hide their main action.
  if (!isMobile) await action.scrollIntoViewIfNeeded();
  await inViewport(page, action);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  if (isMobile && await page.locator("aside").count()) {
    expect((await page.locator("aside").boundingBox())!.height).toBeLessThanOrEqual(page.viewportSize()!.height * 0.34 + 1);
  }
  await activate(page, action);
  if (slug === "passport-size-photo") await activate(page, page.getByRole("button", { name: "Resize to 600 × 600", exact: true }));
  const output = await downloadImage(page);
  expect(output.metadata.width).toBeGreaterThan(0);
  expect(output.metadata.height).toBeGreaterThan(0);
  const extension = output.filename.split(".").pop();
  expect(extension === "jpg" ? "jpeg" : extension).toBe(output.metadata.format);
  if (slug.includes("-to-") && !slug.includes("50kb")) {
    const target = slug.split("-to-")[1];
    expect(output.metadata.format).toBe(target === "jpg" ? "jpeg" : target);
    expect([output.metadata.width, output.metadata.height]).toEqual([dimensions.width, dimensions.height]);
  }
  if (slug.startsWith("resize-image-")) expect([output.metadata.width, output.metadata.height]).toEqual(slug.replace("resize-image-", "").split("x").map(Number));
  if (slug === "resize-image") expect([output.metadata.width, output.metadata.height]).toEqual([120, 90]);
  if (slug === "passport-size-photo") expect([output.metadata.width, output.metadata.height, output.metadata.format]).toEqual([600, 600, "jpeg"]);
  if (slug.startsWith("compress-image")) expect(output.bytes).toBeLessThanOrEqual(50 * 1024);
  if (slug === "square-image") expect(output.metadata.width).toBe(output.metadata.height);
  if (slug.startsWith("crop-image-")) {
    const [w, h] = slug.replace("crop-image-", "").split("x").map(Number);
    expect(Math.abs(output.metadata.width! * h - output.metadata.height! * w)).toBeLessThanOrEqual(w + h);
  }
  if (slug === "square-image-cropper") expect(output.metadata.width).toBe(output.metadata.height);
  if (slug === "rotate-image") {
    expect([output.metadata.width, output.metadata.height]).toEqual([dimensions.height, dimensions.width]);
    expect(outputPixel(output, dimensions.height - 1 - 30, 40)).toEqual([200, 40, 60, 255]);
  }
  if (slug === "flip-image") expect(outputPixel(output, dimensions.width - 1 - 40, 30)).toEqual([200, 40, 60, 255]);
  if (slug === "grayscale-image" || slug === "image-filters") {
    const pixel = outputPixel(output); expect(pixel[0]).toBe(pixel[1]); expect(pixel[1]).toBe(pixel[2]);
  }
  if (slug === "invert-image") {
    // Native filter engines can round an 8-bit channel one value differently.
    outputPixel(output).forEach((value, index) => expect(Math.abs(value - [55, 215, 195, 255][index])).toBeLessThanOrEqual(1));
  }
  if (["sepia-filter", "brighten-image", "darken-image"].includes(slug)) expect(outputPixel(output)).not.toEqual([200, 40, 60, 255]);
  await activate(page, page.getByRole("button", { name: /^(Edit again|Change settings)$/ }));
  await expect(page.locator("canvas, [data-gesture-preview]").first()).toBeVisible();
});

test("all filter presets change pixels; Original restores pixels; thumbnails agree", async ({ page }) => {
  await openImage(page, "image-filters");
  const original = await previewPixel(page);
  const monoThumbnail = await page.getByRole("button", { name: "Mono", exact: true }).locator("img").evaluate(async image => {
    const img = image as HTMLImageElement; await img.decode();
    const canvas = document.createElement("canvas"); canvas.width = canvas.height = 1;
    const ctx = canvas.getContext("2d")!; ctx.drawImage(img, 0, 0, 1, 1);
    return Array.from(ctx.getImageData(0, 0, 1, 1).data);
  });
  expect(Math.abs(monoThumbnail[0] - monoThumbnail[1])).toBeLessThanOrEqual(2);
  for (const name of ["Vivid", "Dramatic", "Mono", "Noir", "Silvertone", "Grayscale", "Sepia", "Vintage", "Fade", "Cool", "Warm", "Golden", "Cinematic", "Matte", "Punch", "Dreamy", "Retro", "Neon", "Invert"]) {
    await activate(page, page.getByRole("button", { name, exact: true }));
    await expect.poll(() => previewPixel(page), { message: `${name} changes rendered pixels` }).not.toEqual(original);
    const expected = await previewPixel(page);
    await activate(page, page.getByRole("button", { name: "Create result", exact: true }));
    const output = await downloadImage(page);
    expect(outputPixel(output), `${name} preview/export parity`).toEqual(expected);
    await activate(page, page.getByRole("button", { name: "Edit again", exact: true }));
  }
  await activate(page, page.getByRole("button", { name: "Original", exact: true }));
  await expect.poll(() => previewPixel(page)).toEqual(original);
});

test("custom resize honors aspect lock and transparency", async ({ page }) => {
  await openImage(page, "resize-image");
  await page.locator("#resize-width").fill("120");
  await expect(page.locator("#resize-height")).toHaveValue("80");
  await page.getByText("More options", {exact:true}).click();
  await page.getByRole("combobox", { name: "Padding background" }).selectOption("transparent");
  await activate(page, page.getByRole("button", { name: "Resize image", exact: true }));
  const output = await downloadImage(page);
  expect([output.info.width, output.info.height]).toEqual([120, 80]);
  expect(outputPixel(output, 2, 2)[3]).toBe(128);
});

test("invalid dimensions show an error and allow correction", async ({ page }) => {
  await openImage(page, "resize-image");
  await page.locator("#resize-width").fill("0");
  await activate(page, page.getByRole("button", { name: "Resize image", exact: true }));
  await expect(page.getByRole("alert")).toBeVisible();
  await page.locator("#resize-width").fill("120");
  await activate(page, page.getByRole("button", { name: "Resize image", exact: true }));
  expect((await downloadImage(page)).info.width).toBe(120);
});

test("export failure is visible and retry succeeds", async ({ page }) => {
  await openImage(page, "square-image-cropper");
  await page.evaluate(() => {
    const original = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (...args) {
      HTMLCanvasElement.prototype.toBlob = original;
      args[0](null);
    };
  });
  const action = page.getByRole("button", { name: "Crop image", exact: true });
  await activate(page, action);
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(action).toBeEnabled();
  await activate(page, action);
  expect((await downloadImage(page)).info.width).toBeGreaterThan(0);
});

test("crop moves/resizes and pinch preserves crop; desktop mouse and mobile touch", async ({ page, isMobile }) => {
  await page.addInitScript(() => {
    const clear = CanvasRenderingContext2D.prototype.clearRect;
    CanvasRenderingContext2D.prototype.clearRect = function (x, y, width, height) {
      if (this.canvas === document.querySelectorAll("canvas")[1] && (x || y)) (window as unknown as { crop: number[] }).crop = [x, y, width, height];
      return clear.call(this, x, y, width, height);
    };
  });
  await openImage(page, "square-image-cropper");
  const crop = () => page.evaluate(() => (window as unknown as { crop: number[] }).crop);
  const initial = await crop();
  const canvas = page.locator("canvas").first(), rect = (await canvas.boundingBox())!;
  const scale = rect.width / dimensions.width;
  const x = rect.x + (initial[0] + initial[2] / 2) * scale, y = rect.y + (initial[1] + initial[3] / 2) * scale;
  const surface = page.locator("canvas").first().locator("../..");
  const drag = async (sx: number, sy: number, dx: number, dy: number) => {
    if (isMobile) await nativeTouch(page, surface, [[[sx, sy]], [[sx + dx, sy + dy]], []]);
    else { await page.mouse.move(sx, sy); await page.mouse.down(); await page.mouse.move(sx + dx, sy + dy, { steps: 5 }); await page.mouse.up(); }
  };
  await drag(x, y, 12, 0);
  await expect.poll(async () => (await crop())[0]).toBeGreaterThan(initial[0]);
  const moved = await crop(); expect(moved[2]).toBe(initial[2]);
  const corner = (await page.locator("[data-crop-handle=se]").boundingBox())!;
  await drag(corner.x + corner.width / 2, corner.y + corner.height / 2, -10, -10);
  await expect.poll(async () => (await crop())[2]).toBeLessThan(moved[2]);
  const resized = await crop(); expect(resized[2]).toBeCloseTo(resized[3]);
  if (isMobile) {
    const viewport = page.viewportSize()!, cx = viewport.width / 2, cy = Math.max(115, Math.min(viewport.height * 0.4, y));
    const before = (await canvas.boundingBox())!.width;
    await nativeTouch(page, surface, [[[cx - 25, cy], [cx + 25, cy]], [[cx - 45, cy], [cx + 45, cy]], []]);
    await expect.poll(async () => (await canvas.boundingBox())!.width).toBeGreaterThan(before);
    expect(await crop()).toEqual(resized);
  }
  await activate(page, page.getByRole("button", { name: "Crop image", exact: true }));
  const output = await downloadImage(page); expect(output.info.width).toBe(output.info.height);
});

test("panorama retains a movable crop center and a usable resize corner", async ({ page, isMobile }) => {
  await openImage(page, "square-image-cropper", { name: "panorama.svg", mimeType: "image/svg+xml", buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="2400" height="200"><rect width="2400" height="200" fill="#609cce"/></svg>') });
  const corner = page.locator("[data-crop-handle=se]"), before = (await corner.boundingBox())!;
  const canvas = page.locator("canvas").first(), rect = (await canvas.boundingBox())!;
  const cropSide = 200 * 0.84 * rect.width / 2400;
  const x = before.x + before.width / 2 - cropSide / 2, y = before.y + before.height / 2 - cropSide / 2;
  if (isMobile) await nativeTouch(page, canvas.locator("../.."), [[[x, y]], [[x + 12, y]], []]);
  else { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 12, y, { steps: 5 }); await page.mouse.up(); }
  await expect.poll(async () => (await corner.boundingBox())!.x).toBeGreaterThan(before.x);
  await activate(page, page.getByRole("button", { name: "Crop image", exact: true }));
  const output = await downloadImage(page); expect(output.info.width).toBe(output.info.height);
});


test("12-megapixel camera image resizes and downloads with correct dimensions", async ({ page }) => {
  const buffer = await sharp((await fixture()).buffer).resize(4032, 3024, { fit: "fill" }).flatten({ background: "white" }).jpeg({ quality: 90 }).toBuffer();
  await openImage(page, "resize-image", { name: "camera.jpg", mimeType: "image/jpeg", buffer });
  await page.locator("#resize-width").fill("1200");
  await activate(page, page.getByRole("button", { name: "Resize image", exact: true }));
  const output = await downloadImage(page);
  expect([output.info.width, output.info.height]).toEqual([1200, 900]);
  expect(output.bytes).toBeGreaterThan(0);
});
