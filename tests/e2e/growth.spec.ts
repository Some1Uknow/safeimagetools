import { test, expect } from "./helpers";

test("photo comparison works with keyboard and valid image assets", async ({ page }) => {
  await page.goto("/compress-image-to-50kb");
  const comparison = page.locator("[data-compression-comparison]");
  await comparison.scrollIntoViewIfNeeded();
  for (const image of await comparison.locator("img").all()) {
    await image.scrollIntoViewIfNeeded();
    await expect.poll(() => image.evaluate(element => (element as HTMLImageElement).complete && (element as HTMLImageElement).naturalWidth > 0)).toBe(true);
    await image.evaluate(async element => { await (element as HTMLImageElement).decode(); });
    expect(await image.evaluate(element => (element as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  }
  const slider = page.getByRole("slider", { name: "Compare original and compressed photo" });
  await slider.focus();
  await slider.press("End");
  await expect(slider).toHaveValue("100");
  expect(await comparison.evaluate(element => (element as HTMLElement).style.getPropertyValue("--split"))).toBe("100%");
  await slider.press("Home");
  await expect(slider).toHaveValue("0");
  expect(await comparison.evaluate(element => (element as HTMLElement).style.getPropertyValue("--split"))).toBe("0%");
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
});
