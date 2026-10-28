import { test as base, expect, type Page, type Locator } from "@playwright/test";
import sharp from "sharp";
import { stat } from "node:fs/promises";

export const test = base.extend({
  page: async ({ page, baseURL }, use) => {
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("response", response => {
      if (response.url().startsWith(baseURL!) && response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
    });
    // Exercise the product without sending test activity to external analytics services.
    await page.route("**/*", route => {
      const url = route.request().url();
      return url.startsWith(baseURL!) || /^(blob:|data:)/.test(url) ? route.continue() : route.abort();
    });
    // Remote format/utility coverage is client-side and unauthenticated; keep
    // repeated page loads from exhausting staging's real auth session limit.
    if (process.env.E2E_BASE_URL) {
      await page.route("**/api/auth/get-session", route => route.fulfill({ json: null }));
    }
    await use(page);
    expect(errors, "runtime errors and missing local assets").toEqual([]);
  },
});
export { expect };

export const dimensions = { width: 240, height: 160 };
export async function fixture(format: "png" | "jpeg" | "webp" = "png") {
  const pixels = Buffer.alloc(dimensions.width * dimensions.height * 4);
  for (let y = 0; y < dimensions.height; y++) for (let x = 0; x < dimensions.width; x++) {
    const index = (y * dimensions.width + x) * 4;
    const color = y > 100 ? [40, 200, 50] : x > 120 ? [20, 60, 180] : [200, 40, 60];
    pixels.set([...color, x < 15 && y < 15 ? 128 : 255], index);
    if (x > 180 && y > 110) pixels.set([(x * 31 + y * 7) % 256, (x * 17 + y * 29) % 256, (x * 43 + y * 11) % 256, 255], index);
  }
  const buffer = await sharp(pixels, { raw: { ...dimensions, channels: 4 } }).toFormat(format).toBuffer();
  return { name: `fixture.${format === "jpeg" ? "jpg" : format}`, mimeType: `image/${format}`, buffer };
}

export async function openImage(page: Page, slug: string, image?: Awaited<ReturnType<typeof fixture>>) {
  image ??= await fixture();
  await page.goto(`/${slug}`);
  await page.locator('astro-island:not([ssr]):not([component-url*="NavAccount"])').waitFor();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: /^Select / }).click();
  await (await chooser).setFiles(image);
  await expect(page.locator("canvas, [data-gesture-preview]").first()).toBeVisible();
}
export async function activate(page: Page, locator: Locator) {
  if (await page.evaluate(() => navigator.maxTouchPoints > 0)) await locator.tap();
  else await locator.click();
}
export async function inViewport(page: Page, locator: Locator) {
  await expect(locator).toBeVisible();
  const box = (await locator.boundingBox())!;
  const viewport = page.viewportSize()!;
  expect(box.x).toBeGreaterThanOrEqual(-1);
  expect(box.y).toBeGreaterThanOrEqual(-1);
  expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 1);
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height + 1);
}
export async function downloadImage(page: Page) {
  const action = page.getByRole("button", { name: "Download image", exact: true }).or(page.getByRole("link", { name: /^Download/ }));
  if (!(await page.evaluate(() => navigator.maxTouchPoints > 0))) await action.scrollIntoViewIfNeeded();
  await inViewport(page, action);
  const downloaded = page.waitForEvent("download");
  await activate(page, action);
  const file = await downloaded;
  expect(await file.failure()).toBeNull();
  const path = (await file.path())!;
  const metadata = await sharp(path).metadata();
  const { data, info } = await sharp(path).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { metadata, data, info, bytes: (await stat(path)).size, filename: file.suggestedFilename() };
}
export async function previewPixel(page: Page, x = 40, y = 30) {
  return page.locator("canvas").first().evaluate((canvas, point) => Array.from((canvas as HTMLCanvasElement).getContext("2d")!.getImageData(point.x, point.y, 1, 1).data), { x, y });
}
export function outputPixel(output: Awaited<ReturnType<typeof downloadImage>>, x = 40, y = 30) {
  const index = (y * output.info.width + x) * 4;
  return Array.from(output.data.subarray(index, index + 4));
}
export async function nativeTouch(page: Page, surface: Locator, steps: number[][][]) {
  const engine = page.context().browser()!.browserType().name();
  if (engine === "chromium") {
    const cdp = await page.context().newCDPSession(page);
    for (let index = 0; index < steps.length; index++) {
      await cdp.send("Input.dispatchTouchEvent", { type: index === 0 ? "touchStart" : steps[index].length ? "touchMove" : "touchEnd", touchPoints: steps[index].map(([x, y], id) => ({ x, y, id })) });
    }
    await cdp.detach();
  } else {
    // WebKit's public API exposes tap only; dispatch fixtures into actual native listeners.
    await surface.evaluate((element, sequence) => {
      let previous: { identifier: number; clientX: number; clientY: number; target: Element }[] = [];
      sequence.forEach((points, index) => {
        const touches = points.map(([clientX, clientY], identifier) => ({ identifier, clientX, clientY, target: element }));
        const event = new Event(index === 0 ? "touchstart" : points.length ? "touchmove" : "touchend", { bubbles: true, cancelable: true });
        Object.defineProperties(event, { touches: { value: touches }, changedTouches: { value: touches.length ? touches : previous } });
        element.dispatchEvent(event);
        previous = touches;
      });
    }, steps);
  }
}
