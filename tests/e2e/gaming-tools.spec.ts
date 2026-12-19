import sharp from "sharp";
import { test, expect, fixture } from "./helpers";
import type { Page } from "@playwright/test";

async function upload(page: Page, format: "png" | "jpeg" = "png") {
  const file = await fixture(format);
  await page.locator('input[type="file"]').first().setInputFiles(file);
}

async function download(page: Page) {
  const trigger = page.getByRole("link").or(page.getByRole("button")).filter({ hasText: /download/i }).first();
  const download = page.waitForEvent("download");
  await trigger.click();
  const file = await download;
  const path = await file.path();
  expect(path, "downloaded file path").toBeTruthy();
  return { name: file.suggestedFilename(), bytes: await readFileSafe(path!) };
}

async function readFileSafe(path: string) {
  const { readFile } = await import("node:fs/promises");
  return readFile(path);
}

test("gaming image tools collection page links the gaming family", async ({ page }) => {
  await page.goto("/gaming-image-tools");
  await expect(page.getByRole("heading", { level: 1, name: /gaming image tools/i })).toBeVisible();
  for (const label of ["GTA 6 Thumbnail Maker", "GTA 6 Wallpaper Maker", "GTA 6 Style Filters", "Discord Image Compressor"]) {
    await expect(page.getByRole("link", { name: new RegExp(label, "i") }).first()).toBeVisible();
  }
  const body = await page.locator("main").innerText();
  expect(body).toContain("not affiliated");
});

test("discord-image-compressor exports under the entered target", async ({ page }) => {
  await page.goto("/discord-image-compressor");
  await upload(page, "jpeg");
  await page.locator("#compression-target-kb").fill("100");
  await page.getByRole("button", { name: "Compress image", exact: true }).last().click();
  const { bytes } = await download(page);
  expect(bytes.length).toBeGreaterThan(1000);
  expect(bytes.length).toBeLessThanOrEqual(100 * 1024);
});

test("gta-6-screenshot-compressor respects a strict 200 KB form limit", async ({ page }) => {
  await page.goto("/gta-6-screenshot-compressor");
  await page.locator('astro-island[component-export="ImageEditor"]:not([ssr])').waitFor();
  await upload(page, "jpeg");
  await page.locator("#compression-target-kb").fill("200");
  await page.getByLabel(/Stay below a form limit/).check();
  await page.getByRole("button", { name: "Compress image", exact: true }).last().click();
  const { bytes } = await download(page);
  expect(bytes.length).toBeGreaterThan(1000);
  expect(bytes.length).toBeLessThan(200000);
});

test("gaming-avatar-cropper crops 1:1 and exports exactly 512 × 512", async ({ page }) => {
  await page.goto("/gaming-avatar-cropper");
  await upload(page);
  await page.getByRole("button", { name: /crop/i }).first().click();
  await page.getByRole("button", { name: /apply|crop image/i }).first().click();
  await page.getByRole("button", { name: /resize to 512/i }).click();
  await page.getByRole("button", { name: /download|export|create result/i }).first().click();
  const { name, bytes } = await download(page);
  const meta = await sharp(bytes).metadata();
  expect(meta.width).toBe(512);
  expect(meta.height).toBe(512);
  expect(name).toMatch(/\.(png|jpe?g|webp)$/i);
});

test("fivem-server-logo-resizer exports exactly 512 × 512", async ({ page }) => {
  await page.goto("/fivem-server-logo-resizer");
  await upload(page);
  await page.getByRole("button", { name: /resize|create result/i }).first().click();
  const { bytes } = await download(page);
  const meta = await sharp(bytes).metadata();
  expect(meta.width).toBe(512);
  expect(meta.height).toBe(512);
});

test("fivem-loading-screen-resizer exports exactly 1920 × 1080", async ({ page }) => {
  await page.goto("/fivem-loading-screen-resizer");
  await upload(page);
  await page.getByRole("button", { name: /resize|create result/i }).first().click();
  const { bytes } = await download(page);
  const meta = await sharp(bytes).metadata();
  expect(meta.width).toBe(1920);
  expect(meta.height).toBe(1080);
});

test("4k-screenshot-resizer defaults to 1920 × 1080 output", async ({ page }) => {
  await page.goto("/4k-screenshot-resizer");
  await upload(page);
  await page.getByRole("button", { name: /resize|create result/i }).first().click();
  const { bytes } = await download(page);
  const meta = await sharp(bytes).metadata();
  expect(meta.width).toBe(1920);
  expect(meta.height).toBe(1080);
});

test("gta-online-crew-emblem-resizer converts an image into an SVG emblem payload", async ({ page }) => {
  await page.goto("/gta-online-crew-emblem-resizer");
  await page.locator('input[data-upload="emblem-source"]').setInputFiles(await fixture("png"));
  await page.getByRole("button", { name: "Create emblem" }).click();
  await expect(page.getByText("Within estimated limit")).toBeVisible();
  await expect(page.locator("section .aspect-square svg")).toBeVisible();
  await page.getByRole("button", { name: "Generate code" }).click();
  await expect(page.getByRole("textbox", { name: "Social Club console code" })).toHaveValue(/svgData/);
});

test("gta-wasted-banner exports the default JPG at 1920 × 1080", async ({ page }) => {
  await page.goto("/gta-wasted-banner");
  await page.locator("canvas").first().waitFor();
  await page.getByRole("button", { name: "WASTED", exact: true }).click();
  await page.getByLabel("Banner text").fill("WASTED");

  const { name, bytes } = await download(page);
  const meta = await sharp(bytes).metadata();
  expect(meta.width).toBe(1920);
  expect(meta.height).toBe(1080);
  expect(meta.format).toBe("jpeg");
  expect(name).toMatch(/banner-wasted\.jpg$/);
});

test("gta-wasted-banner exports a mission-passed JPG at the screenshot resolution", async ({ page }) => {
  await page.goto("/gta-wasted-banner");
  await page.locator("canvas").first().waitFor();
  await upload(page, "jpeg");
  await page.getByRole("button", { name: "MISSION PASSED" }).click();
  await page.getByLabel(/Secondary text/).fill("+1000 RP");

  const { name, bytes } = await download(page);
  const meta = await sharp(bytes).metadata();
  expect(meta.width).toBe(400); // 240px source clamped to the 400px minimum
  expect(meta.format).toBe("jpeg");
  expect(bytes.length).toBeGreaterThan(1_000);
  expect(name).toMatch(/fixture-mission\.jpg$/);
});

test("gta-6-filters applies the default grade and exports", async ({ page }) => {
  await page.goto("/gta-6-filters");
  await upload(page);
  await page.getByRole("button", { name: /download|export|create result/i }).first().click();
  const { name, bytes } = await download(page);
  expect(bytes.length).toBeGreaterThan(100);
  expect(name).toMatch(/\.(png|jpe?g|webp)$/i);
});

test("gta-wasted-banner starts on the wasted grade and discloses independence", async ({ page }) => {
  await page.goto("/gta-wasted-banner");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Wasted");
  const body = await page.locator("main").innerText();
  expect(body).toContain("not affiliated");
});

test("gta-6-filters discloses independence and non-AI nature", async ({ page }) => {
  await page.goto("/gta-6-filters");
  const body = await page.locator("main").innerText();
  expect(body).toContain("not affiliated");
  expect(body).toContain("not AI");
});

test("gaming-screenshot-enhancer opens the adjustment editor and exports", async ({ page }) => {
  await page.goto("/gaming-screenshot-enhancer");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/enhance/i);
  await upload(page);
  // Compact viewports render a select instead of the slider, so assert attachment, not visibility.
  await expect(page.getByLabel("Brightness").last()).toBeAttached();
  await page.getByRole("button", { name: /create result|download|export/i }).first().click();
  const { name, bytes } = await download(page);
  const meta = await sharp(bytes).metadata();
  expect(meta.width).toBe(240);
  expect(meta.height).toBe(160);
  expect(name).toMatch(/\.(png|jpe?g|webp)$/i);
});

test("remaining gaming tool pages render headings and metadata in French", async ({ page }) => {
  for (const slug of [
    "gta-wasted-banner",
    "4k-screenshot-resizer",
    "fivem-server-logo-resizer",
    "fivem-loading-screen-resizer",
    "gaming-screenshot-enhancer",
  ]) {
    await page.goto(`/fr/${slug}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const body = await page.locator("main").innerText();
    expect(body.length).toBeGreaterThan(200);
    const html = await page.content();
    expect(html).toContain('hreflang="fr"');
    expect(html).toContain('hreflang="en"');
  }
});

test("new gaming pages render headings and metadata in French", async ({ page }) => {
  for (const slug of ["gaming-image-tools", "discord-image-compressor", "gta-6-filters", "gaming-avatar-cropper"]) {
    await page.goto(`/fr/${slug}`);
    await expect(page).toHaveTitle(slug === "gaming-avatar-cropper" ? /avatar de jeu/i : /GTA|gaming|Discord/i);
    const body = await page.locator("main").innerText();
    expect(body.length).toBeGreaterThan(200);
    const html = await page.content();
    expect(html).toContain('hreflang="fr"');
  }
});
