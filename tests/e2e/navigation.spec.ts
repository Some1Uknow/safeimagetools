import { test, expect } from "./helpers";

test("compact navigation links only to available tools and closes with Escape", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Primary" });
  const box = await nav.boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(72);
  expect(box!.height).toBeLessThanOrEqual(74);
  const summary = nav.locator("summary");
  await summary.click();
  await expect(nav.locator("details")).toHaveAttribute("open", "");
  for (const link of await nav.locator("details a").all()) {
    const href = await link.getAttribute("href");
    const response = await page.request.get(href!);
    expect(response.status(), href!).toBe(200);
  }
  await page.keyboard.press("Escape");
  await expect(nav.locator("details")).not.toHaveAttribute("open", "");
  await expect(summary).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
