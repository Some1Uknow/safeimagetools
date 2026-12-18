import sharp from "sharp";
import { test, expect } from "./helpers";

for (const prefix of ["", "/fr"]) {
  test(`compare and download the measured text sample ${prefix || "en"}`, async ({ page }) => {
    await page.goto(prefix + "/guides/how-to-compress-an-image-to-100kb#readability");
    await page.locator("#study-limit").selectOption("50");
    await page.locator("#study-zoom").selectOption("1");
    await page.locator("#study-split").press("End");
    await expect(page.locator("#readability output")).toContainText("360 × 240");
    await expect(page.locator("#readability .pair")).toHaveCSS("width", "1200px");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(await page.evaluate(() => innerWidth));
    const pending = page.waitForEvent("download");
    await page.locator("#study-file").click();
    const result = await pending;
    expect(result.suggestedFilename()).toBe("chromium-50-text.png");
    expect(await sharp(await result.path()).metadata()).toMatchObject({ format: "png", width: 360, height: 240 });
  });
}
