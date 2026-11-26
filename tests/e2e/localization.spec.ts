import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { test, expect, fixture } from "./helpers";

test.use({ locale: "fr-FR" });

const siteOrigin = process.env.E2E_SITE_URL ?? "https://safeimagetools.com";
const robotsPolicy = siteOrigin.includes("-staging.") ? "noindex,nofollow" : "index,follow";

test("French homepage is localized, indexable, and linked to English", async ({ page }) => {
  const response = await page.goto("/fr");

  expect(response?.status()).toBe(200);
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", robotsPolicy);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `${siteOrigin}/fr`);
  await expect(page.locator('link[rel="alternate"][hreflang="fr"]')).toHaveAttribute("href", `${siteOrigin}/fr`);
  await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute("href", `${siteOrigin}/`);
  await expect(page.locator("[data-i18n-review-only]")).toHaveCount(0);
  await expect(page).toHaveTitle("Éditeur d’images en ligne gratuit – Redimensionner, compresser et convertir");
  await expect(page.locator('[data-language-choice="en"]')).toHaveAttribute("href", "/");
  expect(await page.locator('a[href^="/fr/"]').count()).toBeGreaterThan(5);
});

test("browser language suggests French without redirecting the English URL", async ({ page }) => {
  const response = await page.goto("/");

  expect(response?.status()).toBe(200);
  await expect(page).toHaveURL(/\/$/);
  await page.locator("[data-secondary-navigation] > summary").click();
  await expect(page.locator('[data-language-suggestion]')).toBeVisible();
  await expect(page.locator("[data-suggested-link]")).toHaveAttribute("href", /\/fr$/);
  await expect(page.locator("[data-suggested-link]")).toContainText("Français");
});

test("localized tool routes preserve the locale in metadata and internal links", async ({ page }) => {
  const response = await page.goto("/fr/resize-image");

  expect(response?.status()).toBe(200);
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `${siteOrigin}/fr/resize-image`);
  await expect(page.getByRole("heading", { level: 1 }).first()).toHaveText("Redimensionner des images en ligne – pixels et dimensions exacts");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", robotsPolicy);
  await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute("href", `${siteOrigin}/resize-image`);
  await expect(page.locator("[data-i18n-review-only]")).toHaveCount(0);
  expect(await page.locator('a[href^="/fr/"]').count()).toBeGreaterThan(5);
});

test("overflow navigation exposes secondary links beside the account controls", async ({ page }) => {
  await page.goto("/");
  const menu = page.locator("[data-secondary-navigation]");

  await expect(menu).toBeVisible();
  await menu.locator(":scope > summary").click();
  await expect(menu.getByRole("link", { name: "FAQ", exact: true })).toBeVisible();
  await expect(menu.getByRole("link", { name: "Guides", exact: true })).toBeVisible();
  await expect(menu.getByRole("link", { name: "Contact", exact: true })).toBeVisible();
  const language = menu.locator("[data-language-navigation]");
  await expect(language).toBeVisible();
  await language.locator("summary").click();
  await expect(language.locator('[data-language-choice="fr"]')).toBeVisible();
});

test("English and French resize produce the same download with translated controls", async ({ page }) => {
  const source = await fixture("png");
  const downloads = [];
  for (const locale of ["en", "fr"]) {
    const french = locale === "fr";
    await page.goto(french ? "/fr/resize-image" : "/resize-image");
    await expect(page.getByRole("heading", { name: french ? "Choisir une image à redimensionner" : "Choose an image to resize" })).toBeVisible();
    await page.locator('input[type="file"]').first().setInputFiles(source);
    await page.getByLabel(french ? "Conserver les proportions" : "Keep aspect ratio").uncheck();
    await page.getByLabel(french ? "Largeur (px)" : "Width (px)", { exact: true }).fill("120");
    await page.getByLabel(french ? "Hauteur (px)" : "Height (px)", { exact: true }).fill("80");
    await page.getByRole("button", { name: french ? "Redimensionner l’image" : "Resize image", exact: true }).click();
    await expect(page.getByRole("heading", { name: french ? "Image prête" : "Image ready" })).toBeVisible();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: french ? "Télécharger l’image" : "Download image" }).click();
    downloads.push(await readFile((await (await download).path())!));
  }
  expect(downloads[0]).toEqual(downloads[1]);
  const output = await sharp(downloads[1]).metadata();
  expect([output.width, output.height, output.format]).toEqual([120, 80, "png"]);
});
