import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { test, expect } from "./helpers";
import { metadataFixture, privateText } from "../fixtures/metadata";

async function open(page: import("@playwright/test").Page) {
  await page.goto("/redact-image");
  await page.locator('astro-island[component-url*="ImageRedactor"]:not([ssr])').waitFor();
}
async function upload(page: import("@playwright/test").Page, source?: Buffer) {
  await page.getByLabel("Choose an image", { exact: true }).setInputFiles({ name: "private-address.png", mimeType: "image/png", buffer: source ?? await metadataFixture("png") });
  await expect(page.getByRole("button", { name: "Prepare download", exact: true })).toBeVisible();
}
async function box(page: import("@playwright/test").Page, reverse = false) {
  const target = page.getByLabel("Image to redact", { exact: true });
  await target.scrollIntoViewIfNeeded();
  const bounds = (await target.boundingBox())!;
  const a = { x: bounds.x + bounds.width * .2, y: bounds.y + bounds.height * .2 };
  const b = { x: bounds.x + bounds.width * .6, y: bounds.y + bounds.height * .6 };
  await page.mouse.move(reverse ? b.x : a.x, reverse ? b.y : a.y); await page.mouse.down();
  await page.mouse.move(reverse ? a.x : b.x, reverse ? a.y : b.y, { steps: 5 }); await page.mouse.up();
}
async function download(page: import("@playwright/test").Page, format: "jpeg" | "png" | "webp" = "png") {
  await page.getByRole("button", { name: "Prepare download", exact: true }).click();
  const waiting = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download redacted image" }).click();
  const result = await waiting;
  expect(result.suggestedFilename()).toBe(`redacted-image.${format === "jpeg" ? "jpg" : format}`);
  return readFile((await result.path())!);
}

for (const format of ["jpeg", "png", "webp"] as const) test(`${format}: exports opaque redactions with no hidden original or image upload`, async ({ page }) => {
  const requests: string[] = [];
  page.on("request", request => { if (request.method() === "POST") requests.push(request.url()); });
  await open(page);
  const source = await metadataFixture(format);
  const before = Buffer.from(source);
  await upload(page, source);
  await box(page, true);
  await expect(page.getByRole("status").filter({ hasText: "1 box added" })).toBeVisible();
  const result = await download(page, format);
  const meta = await sharp(result).metadata();
  expect(meta.format).toBe(format); expect(meta.width).toBe(96); expect(meta.height).toBe(64);
  expect(meta.exif).toBeUndefined(); expect(meta.xmp).toBeUndefined(); expect(meta.iptc).toBeUndefined();
  expect(result.includes(Buffer.from(privateText))).toBe(false); expect(result.includes(source)).toBe(false);
  const pixels = await sharp(result).ensureAlpha().raw().toBuffer();
  for (let y = 15; y < 35; y++) for (let x = 24; x < 52; x++) {
    const pixel = [...pixels.subarray((y * 96 + x) * 4, (y * 96 + x) * 4 + 4)];
    expect(Math.max(...pixel.slice(0, 3))).toBeLessThanOrEqual(format === "png" ? 0 : 8);
    expect(pixel[3]).toBe(255);
  }
  expect(pixels.subarray((55 * 96 + 80) * 4, (55 * 96 + 80) * 4 + 3)).not.toEqual(Buffer.from([0, 0, 0]));
  expect(source).toEqual(before); expect(requests).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(page.getByLabel("Image to redact", { exact: true })).toHaveAttribute("data-clarity-mask", "true");
});

test("undo, clear and new selections invalidate the previous download", async ({ page }) => {
  await open(page); await upload(page); await box(page); await download(page);
  await box(page);
  await expect(page.getByRole("link", { name: "Download redacted image" })).toHaveCount(0);
  await expect(page.getByRole("status").filter({ hasText: "2 boxes added" })).toBeVisible();
  await page.getByRole("button", { name: "Undo last box" }).click();
  await expect(page.getByRole("status").filter({ hasText: "1 box added" })).toBeVisible();
  await page.getByRole("button", { name: "Clear boxes" }).click();
  await expect(page.getByRole("button", { name: "Prepare download", exact: true })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Undo last box" })).toBeDisabled();
  await page.getByRole("button", { name: "Choose another image" }).click();
  await expect(page.getByRole("button", { name: "Select image" })).toBeFocused();
  await upload(page); await expect(page.getByRole("button", { name: "Prepare download", exact: true })).toBeDisabled();
});

test("keyboard users can draw, cancel and finish a box", async ({ page }) => {
  await open(page); await upload(page);
  const target = page.getByLabel("Image to redact", { exact: true });
  await target.focus(); await target.press("Enter"); await target.press("ArrowRight"); await target.press("Escape");
  await expect(page.getByRole("button", { name: "Prepare download", exact: true })).toBeDisabled();
  await target.press("Enter");
  for (let i = 0; i < 8; i++) { await target.press("ArrowLeft"); await target.press("ArrowUp"); }
  await target.press("Enter");
  const result = await download(page);
  const pixels = await sharp(result).ensureAlpha().raw().toBuffer();
  expect([...pixels.subarray((25 * 96 + 40) * 4, (25 * 96 + 40) * 4 + 4)]).toEqual([0, 0, 0, 255]);
});

test("rejects invalid and oversized images then recovers", async ({ page }) => {
  await open(page);
  for (const [buffer, message] of [[Buffer.from("GIF89a"), "not supported"], [Buffer.alloc(0), "empty"], [Buffer.alloc(25 * 1024 * 1024 + 1), "25 MB"]] as const) {
    await page.getByLabel("Choose an image", { exact: true }).setInputFiles({ name: "photo.png", mimeType: "image/png", buffer });
    await expect(page.getByRole("alert")).toContainText(message);
  }
  const huge = await sharp({ create: { width: 4000, height: 3100, channels: 3, background: "white" } }).png().toBuffer();
  await page.getByLabel("Choose an image", { exact: true }).setInputFiles({ name: "huge.png", mimeType: "image/png", buffer: huge });
  await expect(page.getByRole("alert")).toContainText("12 megapixels");
  await upload(page); await expect(page.getByRole("alert")).toHaveCount(0);
});

test("preserves display orientation and dimensions for a real photograph", async ({ page }) => {
  const original = await readFile(new URL("../../public/examples/compression/landscape-original.jpg", import.meta.url));
  const source = await sharp(original).resize(320, 180).withMetadata({ orientation: 6 }).jpeg().toBuffer();
  await open(page); await upload(page, source); await box(page);
  const result = await download(page, "jpeg");
  const meta = await sharp(result).metadata(); expect(meta.width).toBe(180); expect(meta.height).toBe(320); expect(meta.orientation).toBeUndefined();
});

test("a cancelled pointer selection creates no box and drawing can resume", async ({ page }) => {
  await open(page); await upload(page);
  const target = page.getByLabel("Image to redact", { exact: true });
  await target.scrollIntoViewIfNeeded();
  const bounds = (await target.boundingBox())!;
  await page.mouse.move(bounds.x + 10, bounds.y + 10); await page.mouse.down();
  await page.mouse.move(bounds.x + 40, bounds.y + 30);
  await target.dispatchEvent("pointercancel", { pointerId: 1, pointerType: "mouse", isPrimary: true });
  await page.mouse.up();
  await expect(page.getByRole("button", { name: "Prepare download", exact: true })).toBeDisabled();
  await expect(target).toHaveCSS("touch-action", "none");
  await box(page); await expect(page.getByRole("button", { name: "Prepare download", exact: true })).toBeEnabled();
});

test("encoding failure is recoverable and never offers a stale download", async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.toBlob;
    let fail = true;
    HTMLCanvasElement.prototype.toBlob = function (callback, ...args) { if (fail) { fail = false; callback(null); } else original.call(this, callback, ...args); };
  });
  await open(page); await upload(page); await box(page);
  await page.getByRole("button", { name: "Prepare download", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText(/could not (be created|encode)/);
  await expect(page.getByRole("link", { name: "Download redacted image" })).toHaveCount(0);
  await download(page); await expect(page.getByRole("alert")).toHaveCount(0);
});

test("SEO content and discovery are available without JavaScript", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
  const page = await context.newPage();
  try {
    await page.goto("/redact-image");
    await expect(page).toHaveTitle("Redact Images Online for Free | SafeImageTools");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Redact an image");
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://safeimagetools.com/redact-image");
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", "https://safeimagetools.com/redact-image");
    await expect(page.locator("noscript p")).toContainText("Enable JavaScript");
    await expect(page.getByRole("link", { name: "Remove embedded photo details without recompressing" })).toBeVisible();
    await page.goto("/");
    await expect(page.locator('a[data-catalogue-tool][href="/redact-image"]')).toHaveCount(1);
  } finally { await context.close(); }
});
