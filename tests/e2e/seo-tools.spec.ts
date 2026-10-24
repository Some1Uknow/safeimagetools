import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { test, expect, fixture } from "./helpers";

const screenshotDir = path.resolve("reports/phase2.5-tools-20261021/screenshots");

test("priority tool pages fit target viewport widths and capture local screenshots", async ({ page }) => {
  fs.mkdirSync(screenshotDir, { recursive: true });
  const routes = [
    "transparent-background-maker",
    "white-background-maker",
    "change-image-background-color",
    "add-background-to-photo",
    "bulk-background-remover",
    "image-enhancer",
    "batch-resize",
    "resize-image",
    "brighten-image",
    "background-remover",
  ];
  const widths = [320, 375, 768, 1280];
  for (const route of routes) {
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/${route}`);
      await expect(page.locator("h1")).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${route} at ${width}px`).toBe(true);
      if (["transparent-background-maker", "bulk-background-remover", "image-enhancer"].includes(route)) {
        await page.screenshot({ path: path.join(screenshotDir, `${route}-${width}.png`), fullPage: true });
      }
    }
  }
});

test("background color is composited locally after one AI result", async ({ page }) => {
  fs.mkdirSync(screenshotDir, { recursive: true });
  const png = await sharp(Buffer.from([255, 0, 0, 255, 0, 0, 0, 0]), { raw: { width: 2, height: 1, channels: 4 } }).png().toBuffer();
  let createdJobs = 0;
  const origin = "http://127.0.0.1:4345";
  await page.route("**/api/images/create", async (route) => {
    createdJobs += 1;
    await route.fulfill({ json: { data: { jobId: "local-preview-job", upload: { url: `${origin}/mock-image-upload`, fields: {}, expiresAt: new Date(Date.now() + 60_000).toISOString() }, expiresAt: new Date(Date.now() + 60_000).toISOString() } } });
  });
  await page.route("**/mock-image-upload", (route) => route.fulfill({ status: 204, body: "" }));
  await page.route("**/api/images/submit", (route) => route.fulfill({ json: { data: { jobId: "local-preview-job", state: "queued" } } }));
  await page.route("**/api/images/status**", (route) => route.fulfill({ json: { data: {
    jobId: "local-preview-job",
    state: "ready",
    action: "remove-background",
    previewAvailable: true,
    previewDimensions: { width: 2, height: 1 },
    hdDimensions: { width: 2, height: 1 },
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
    errorCode: null,
  } } }));
  await page.route("**/api/images/download", (route) => route.fulfill({ json: { data: {
    downloadUrl: `${origin}/mock-transparent-preview.png`,
    dimensions: { width: 2, height: 1 },
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
  } } }));
  await page.route("**/mock-transparent-preview.png", (route) => route.fulfill({ status: 200, contentType: "image/png", body: png }));

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/change-image-background-color");
  await page.locator('input[aria-label="Choose a JPG, PNG, or WebP photo"]').setInputFiles(await fixture("jpeg"));
  await page.getByRole("button", { name: "Proceed" }).click();
  await expect(page.getByRole("heading", { name: "Image ready" })).toBeVisible();
  await page.getByRole("button", { name: "Solid color" }).click();
  const color = page.locator('input[aria-label="Background color"]');
  await color.evaluate((element) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    setter?.call(element, "#00ff00");
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await page.screenshot({ path: path.join(screenshotDir, "change-image-background-color-ready.png"), fullPage: true });
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: /Download preview/ }).click();
  const download = await downloadPromise;
  const outputPath = await download.path();
  const output = await sharp(outputPath!).ensureAlpha().raw().toBuffer();
  expect([...output.subarray(0, 4)]).toEqual([255, 0, 0, 255]);
  expect([...output.subarray(4, 8)]).toEqual([0, 255, 0, 255]);
  expect(createdJobs).toBe(1);
});

test("bulk background removal processes each image sequentially and exports previews only", async ({ page }) => {
  const png = await sharp(Buffer.from([30, 120, 200, 255]), { raw: { width: 1, height: 1, channels: 4 } }).png().toBuffer();
  const origin = "http://127.0.0.1:4345";
  let created = 0;
  let activeJobs = 0;
  let maxActiveJobs = 0;
  let hdRenders = 0;
  await page.route("**/api/images/create", async (route) => {
    created += 1;
    activeJobs += 1;
    maxActiveJobs = Math.max(maxActiveJobs, activeJobs);
    const jobId = `bulk-job-${created}`;
    await route.fulfill({ json: { data: { jobId, upload: { url: `${origin}/mock-bulk-upload-${created}`, fields: {}, expiresAt: new Date(Date.now() + 60_000).toISOString() }, expiresAt: new Date(Date.now() + 60_000).toISOString() } } });
  });
  await page.route("**/mock-bulk-upload-*", (route) => route.fulfill({ status: 204, body: "" }));
  await page.route("**/api/images/submit", async (route) => {
    const body = route.request().postDataJSON() as { jobId: string };
    await route.fulfill({ json: { data: { jobId: body.jobId, state: "queued" } } });
  });
  await page.route("**/api/images/status**", async (route) => {
    const jobId = new URL(route.request().url()).searchParams.get("jobId") ?? "bulk-job-1";
    await route.fulfill({ json: { data: {
      jobId,
      state: "ready",
      action: "remove-background",
      previewAvailable: true,
      previewDimensions: { width: 1, height: 1 },
      hdDimensions: { width: 1, height: 1 },
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
      errorCode: null,
    } } });
  });
  await page.route("**/api/images/download", async (route) => {
    activeJobs = Math.max(0, activeJobs - 1);
    await route.fulfill({ json: { data: { downloadUrl: `${origin}/mock-bulk-preview.png`, dimensions: { width: 1, height: 1 }, expiresAt: new Date(Date.now() + 60_000).toISOString() } } });
  });
  await page.route("**/api/images/render", async (route) => {
    hdRenders += 1;
    await route.fulfill({ status: 500, json: { error: { code: "unexpected_test_render" } } });
  });
  await page.route("**/mock-bulk-preview.png", (route) => route.fulfill({ status: 200, contentType: "image/png", body: png }));

  await page.goto("/bulk-background-remover");
  const source = await fixture("jpeg");
  await page.locator('input[aria-label="Choose multiple JPG, PNG, or WebP images"]').setInputFiles([
    { ...source, name: "first.jpg" },
    { ...source, name: "second.jpg" },
  ]);
  await expect(page.getByText("2 images", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Process queued images" }).click();
  await expect(page.getByText("Queue finished.", { exact: false })).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole("button", { name: "Download preview", exact: true })).toHaveCount(2);
  expect(created).toBe(2);
  expect(maxActiveJobs).toBe(1);
  expect(hdRenders).toBe(0);
});
