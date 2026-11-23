import { test, expect } from "./helpers";

test.use({ locale: "fr-FR" });

const siteOrigin = process.env.E2E_SITE_URL ?? "https://safeimagetools.com";

test("French review homepage is localized, protected, and linked to English", async ({ page }) => {
  const response = await page.goto("/fr");

  expect(response?.status()).toBe(200);
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex,nofollow");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `${siteOrigin}/fr`);
  await expect(page).toHaveTitle("Éditeur d’images en ligne gratuit – Redimensionner, compresser et convertir");
  await expect(page.locator("[data-i18n-review-only]")).toBeVisible();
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
  await expect(page.getByRole("heading", { level: 1 }).first()).toHaveText("Redimensionner une image en ligne gratuitement");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex,nofollow");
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
