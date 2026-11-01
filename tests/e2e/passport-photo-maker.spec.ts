import { readFile } from "node:fs/promises";
import sharp from "sharp";
import type { Page } from "@playwright/test";
import { test, expect, fixture } from "./helpers";
import { readJpegDensity } from "../../lib/passport";

const route = "/passport-photo-maker";

async function open(page: Page) {
  await page.goto(route);
  await page.locator('astro-island[component-url*="PassportPhotoMaker"]:not([ssr])').waitFor();
}

async function downloadJpeg(
  page: import("@playwright/test").Page,
  buttonName: string,
) {
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: buttonName, exact: true }).click();
  const download = await pending;
  expect(await download.failure()).toBeNull();
  const bytes = await readFile((await download.path())!);
  expect(bytes.subarray(0, 3)).toEqual(Buffer.from([0xff, 0xd8, 0xff]));
  const metadata = await sharp(bytes).metadata();
  expect(metadata.format).toBe("jpeg");
  expect(readJpegDensity(new Uint8Array(bytes))).toBe(300);
  return { bytes, metadata, filename: download.suggestedFilename() };
}

for (const format of ["jpeg", "png", "webp"] as const) {
  test(`${format} input supports preset crop and individual export`, async ({ page }) => {
    await open(page);
    await page.getByLabel("Choose a photo", { exact: true }).setInputFiles(await fixture(format));
    await expect(page.getByTestId("passport-preview")).toBeVisible();

    await page.getByRole("button", { name: "2 × 2 in", exact: true }).click();
    await expect(page.getByTestId("passport-summary")).toContainText("600 × 600 px");

    const zoom = page.getByRole("slider", { name: "Zoom" });
    await zoom.fill("1.5");
    const preview = page.getByTestId("passport-preview");
    const box = (await preview.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + Math.min(20, box.width / 4), box.y + Math.min(12, box.height / 4));
    await page.mouse.up();

    const output = await downloadJpeg(page, "Download single photo");
    expect(output.metadata.width).toBe(600);
    expect(output.metadata.height).toBe(600);
    expect(output.filename).toBe("passport-photo-600x600.jpg");
  });
}

test("exports exact 4x6 and A4 print sheets", async ({ page }) => {
  await open(page);
  await page.getByLabel("Choose a photo", { exact: true }).setInputFiles(await fixture("png"));

  const photoPaper = await downloadJpeg(page, "Download print sheet");
  expect(photoPaper.metadata.width).toBe(1200);
  expect(photoPaper.metadata.height).toBe(1800);
  expect(photoPaper.filename).toBe("passport-photo-sheet-4x6in-4-copies.jpg");

  await page.getByRole("button", { name: "A4", exact: true }).click();
  const a4 = await downloadJpeg(page, "Download print sheet");
  expect(a4.metadata.width).toBe(2480);
  expect(a4.metadata.height).toBe(3508);
  expect(a4.filename).toBe("passport-photo-sheet-a4-4-copies.jpg");
});

test("rejects oversized input before decoding and never uploads photo bytes", async ({ page }) => {
  const requests: Array<{ method: string; url: string; body: string }> = [];
  page.on("request", (request) => {
    requests.push({ method: request.method(), url: request.url(), body: request.postData() ?? "" });
  });
  await open(page);
  await page.getByLabel("Choose a photo", { exact: true }).setInputFiles({
    name: "private-photo.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.alloc(25 * 1024 * 1024 + 1),
  });
  await expect(page.getByRole("alert")).toContainText("smaller than 25 MB");
  expect(
    requests.some(({ method, url }) => {
      const pathname = new URL(url).pathname;
      return pathname.startsWith("/api/images/") || (pathname.startsWith("/api/") && method !== "GET");
    }),
  ).toBe(false);
  expect(requests.some(({ url, body }) => url.includes("private-photo") || body.includes("private-photo"))).toBe(false);
});
