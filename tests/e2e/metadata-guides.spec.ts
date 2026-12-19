import { guideCovers } from "../../lib/guide-covers";
import { test, expect } from "./helpers";

const guides = [
  ["how-to-remove-metadata-from-photos", "How to remove metadata from photos before sharing"],
  ["how-to-check-photo-metadata-after-removal", "How to check photo metadata after removal"],
] as const;
for (const [slug, title] of guides) test(`${slug}: readable guide with tool access and factual dates`, async ({ page }) => {
  await page.goto(`/guides/${slug}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
  await expect(page.locator("time")).toHaveAttribute("datetime", "2026-10-28");
  await expect(page.locator(`[data-guide-tool="${slug}"]`)).toHaveAttribute("href", "/remove-image-metadata");
  await expect(page.getByRole("heading", { name: "Sources", exact: true })).toBeVisible();
  expect(await page.locator('link[rel="canonical"]').getAttribute("href")).toBe(`https://safeimagetools.com/guides/${slug}`);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.locator(`[data-guide-tool="${slug}"]`).click();
  await expect(page).toHaveURL(/\/remove-image-metadata$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Remove EXIF Data & GPS Metadata from Photos");
});
test("privacy guides are discoverable from their topic filter and tool", async ({ page }) => {
  await page.goto("/guides");
  await page.getByRole("button", { name: "Privacy", exact: true }).click();
  await expect(page.locator("[data-guide-card]:visible")).toHaveCount(Object.values(guideCovers).filter(cover => cover.category === "Privacy").length);
  await expect(page.locator('[data-guide-card]:visible:not([data-category="Privacy"])')).toHaveCount(0);
  for (const [slug] of guides) await expect(page.locator(`[data-guide-card] a[href="/guides/${slug}"]`)).toBeVisible();
  await page.goto("/remove-image-metadata");
  for (const [slug] of guides) await expect(page.locator(`a[href="/guides/${slug}"]`).first()).toBeVisible();
});
