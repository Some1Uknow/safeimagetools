import { readFile } from "node:fs/promises";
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
  return { name: file.suggestedFilename(), bytes: await readFile(path!) };
}

test("gta-6-thumbnail-maker crops to 16:9, resizes, and exports", async ({ page }) => {
  await page.goto("/gta-6-thumbnail-maker");
  await page.locator('astro-island[component-url*="ImageEditor"]:not([ssr])').waitFor();
  await expect(page.getByRole("heading", { name: "Make a GTA 6 YouTube thumbnail from your screenshot" })).toBeVisible();
  await upload(page);
  // Crop panel is the initial tool; apply the locked 16:9 crop.
  await page.getByRole("button", { name: /crop/i }).first().click();
  await page.getByRole("button", { name: "Apply crop" }).click();
  // Resize to the default 1920 × 1080 and export.
  await page.getByRole("button", { name: /resize/i }).first().click();
  await page.getByRole("button", { name: /resize image/i }).or(page.getByRole("button", { name: /resize/i })).last().click();
  await page.getByRole("button", { name: /download|export/i }).first().click();
  const { name, bytes } = await download(page);
  expect(bytes.length).toBeGreaterThan(100);
  const meta = await sharp(bytes).metadata();
  expect(meta.width).toBe(1920);
  expect(meta.height).toBe(1080);
  expect(name).toMatch(/\.(png|jpe?g|webp)$/i);
});

test("gta-6-thumbnail-maker independence disclaimer and metadata are present", async ({ page }) => {
  await page.goto("/gta-6-thumbnail-maker");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("GTA 6");
  const body = await page.locator("main").innerText();
  expect(body).toContain("not affiliated");
  expect(body).toContain("Rockstar Games");
  await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /GTA 6/s);
});

test("gta-6-wallpaper-maker crops, resizes, and exports a wallpaper", async ({ page }) => {
  await page.goto("/gta-6-wallpaper-maker");
  await page.locator('astro-island[component-url*="ImageEditor"]:not([ssr])').waitFor();
  await expect(page.getByRole("heading", { name: "Make a GTA 6 wallpaper from your own screenshot" })).toBeVisible();
  await upload(page, "jpeg");
  // Crop step first (continueAfterCrop flow), then resize.
  await page.getByRole("button", { name: /crop/i }).first().click();
  await page.getByRole("button", { name: /apply|crop image/i }).first().click();
  // After crop the workflow moves to the resize step with a default 1920 × 1080.
  await page.getByRole("button", { name: /resize/i }).first().click();
  await page.getByRole("button", { name: /resize image/i }).or(page.getByRole("button", { name: /resize/i })).last().click();
  await page.getByRole("button", { name: /download|export|create result/i }).first().click();
  const { name, bytes } = await download(page);
  const meta = await sharp(bytes).metadata();
  expect(meta.width).toBe(1920);
  expect(meta.height).toBe(1080);
  expect(name).toMatch(/\.(png|jpe?g|webp)$/i);
});

test("gta-6 pages are localized in French", async ({ page }) => {
  for (const slug of ["gta-6-thumbnail-maker", "gta-6-wallpaper-maker"]) {
    await page.goto(`/fr/${slug}`);
    await expect(page).toHaveTitle(/GTA 6/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("GTA 6");
    const html = await page.content();
    expect(html).toContain('hreflang="en"');
    expect(html).toContain('hreflang="fr"');
    // French copy, not the English fallback.
    const body = await page.locator("main").innerText();
    expect(body).toMatch(/capture|miniature|fond d’écran/);
  }
});
