import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { test, expect, activate, downloadImage, inViewport } from "./helpers";

async function openHeic(page: import("@playwright/test").Page) {
  await page.goto("/heic-to-jpg");
  await page.locator('astro-island[component-url*="HeicConverter"]:not([ssr])').waitFor();
}

async function chooseHeic(page: import("@playwright/test").Page, path: string) {
  const chooser = page.waitForEvent("filechooser");
  await activate(page, page.getByRole("button", { name: "Select photo", exact: true }));
  await (await chooser).setFiles(path);
}

test("converts a full-size iPhone photo locally with the expected orientation", async ({ page }, testInfo) => {
  const uploads: string[] = [];
  const workerRequests: string[] = [];
  page.on("request", request => {
    const url = request.url();
    if (/heic\.worker/.test(url)) workerRequests.push(url);
    if (["POST", "PUT"].includes(request.method()) && new URL(url).origin === new URL(page.url()).origin) uploads.push(url);
  });
  await openHeic(page);
  await expect(page.getByRole("button", { name: "Select photo" })).toBeEnabled();
  // The decoder should not load before a photo is selected.
  expect(await page.evaluate(() => performance.getEntriesByType("resource").some(entry => /heic\.worker/.test(entry.name)))).toBe(false);
  await chooseHeic(page, "tests/fixtures/heic/iphone.heic");
  await expect(page.getByRole("heading", { name: "Your JPG is ready" })).toBeVisible({ timeout: 30_000 });
  await inViewport(page, page.getByRole("link", { name: "Download JPG", exact: true }));
  const output = await downloadImage(page);
  expect(output.metadata.format).toBe("jpeg");
  expect([output.metadata.width, output.metadata.height]).toEqual([4032, 3024]);
  const actual = await sharp(output.data, { raw: { width: output.info.width, height: output.info.height, channels: 4 } }).resize(48, 48, { fit: "fill" }).removeAlpha().raw().toBuffer();
  const reference = await sharp("tests/fixtures/heic/iphone-reference.png").removeAlpha().raw().toBuffer();
  const meanDifference = actual.reduce((total, value, index) => total + Math.abs(value - reference[index]), 0) / actual.length;
  expect(meanDifference, "photo orientation and coarse image content match the system decoder").toBeLessThan(25);
  expect(uploads, "photo bytes never sent over HTTP").toEqual([]);
  // WebKit can decode HEIC natively. Prefer that path so iOS Safari never pays for the wasm2js worker.
  if (testInfo.project.name.includes("webkit")) {
    expect(workerRequests, "Safari/WebKit must use native HEIC decode and skip the worker").toEqual([]);
  } else {
    expect(workerRequests.length, "Chromium/Firefox still need the libheif worker").toBeGreaterThan(0);
  }
  await activate(page, page.getByRole("button", { name: "Choose another photo" }));
  await expect(page.getByRole("button", { name: "Select photo" })).toBeFocused();
});

test("converts the main photo of a collection and explains the limitation", async ({ page }, testInfo) => {
  await openHeic(page);
  await chooseHeic(page, "tests/fixtures/heic/collection.heic");
  await expect(page.getByRole("heading", { name: "Your JPG is ready" })).toBeVisible({ timeout: 30_000 });
  // The wasm worker can count sibling images. Native Safari decode returns the primary frame only.
  if (!testInfo.project.name.includes("webkit")) {
    await expect(page.getByText("Only the main photo was converted.", { exact: false })).toBeVisible();
  }
  await inViewport(page, page.getByRole("link", { name: "Download JPG", exact: true }));
  const output = await downloadImage(page);
  expect([output.metadata.width, output.metadata.height]).toEqual([1440, 960]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("rejects renamed and oversized files, then accepts a valid photo", async ({ page }) => {
  await openHeic(page);
  const input = page.locator('input[type="file"]');
  await input.setInputFiles({ name: "renamed.heic", mimeType: "image/heic", buffer: Buffer.from("not an image") });
  await expect(page.getByRole("alert")).toContainText("Choose a HEIC or HEIF photo");
  await input.setInputFiles({ name: "huge.heic", mimeType: "image/heic", buffer: Buffer.alloc(20 * 1024 * 1024 + 1) });
  await expect(page.getByRole("alert")).toContainText("under 20 MB");
  const corrupt = (await readFile("tests/fixtures/heic/collection.heic")).subarray(0, 80);
  await input.setInputFiles({ name: "broken.heic", mimeType: "image/heic", buffer: corrupt });
  await expect(page.getByRole("alert")).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Select photo" }).scrollIntoViewIfNeeded();
  await inViewport(page, page.getByRole("button", { name: "Select photo" }));
  await chooseHeic(page, "tests/fixtures/heic/collection.heic");
  await expect(page.getByRole("heading", { name: "Your JPG is ready" })).toBeVisible({ timeout: 30_000 });
});

test("can cancel decoding and start again", async ({ page }, testInfo) => {
  // Native WebKit decode finishes before Cancel is interactable on a 12MP fixture.
  test.skip(testInfo.project.name.includes("webkit"), "Cancel is exercised on the wasm worker path");
  await openHeic(page);
  await chooseHeic(page, "tests/fixtures/heic/iphone.heic");
  await activate(page, page.getByRole("button", { name: "Cancel", exact: true }));
  await expect(page.getByRole("button", { name: "Select photo" })).toBeEnabled();
  await chooseHeic(page, "tests/fixtures/heic/collection.heic");
  await expect(page.getByRole("heading", { name: "Your JPG is ready" })).toBeVisible({ timeout: 30_000 });
});

test("applies rotation stored in the HEIF container", async ({ page }) => {
  const buffer = await readFile("tests/fixtures/heic/iphone.heic");
  const rotation = buffer.indexOf(Buffer.from("irot"));
  expect(rotation).toBeGreaterThan(0);
  expect(buffer.readUInt32BE(rotation - 4)).toBe(9);
  buffer[rotation + 4] = 1; // HEIF irot: one quarter-turn counterclockwise.
  await openHeic(page);
  await page.locator('input[type="file"]').setInputFiles({ name: "rotated.heic", mimeType: "image/heic", buffer });
  await expect(page.getByRole("heading", { name: "Your JPG is ready" })).toBeVisible({ timeout: 30_000 });
  const output = await downloadImage(page);
  expect([output.metadata.width, output.metadata.height]).toEqual([3024, 4032]);
  const actual = await sharp(output.data, { raw: { width: output.info.width, height: output.info.height, channels: 4 } }).resize(48, 48, { fit: "fill" }).removeAlpha().raw().toBuffer();
  const reference = await sharp("tests/fixtures/heic/rotated-reference.png").removeAlpha().raw().toBuffer();
  const meanDifference = actual.reduce((total, value, index) => total + Math.abs(value - reference[index]), 0) / actual.length;
  expect(meanDifference).toBeLessThan(25);
});
