import { test, expect, openImage } from "./helpers";
test("filter names are readable inside the visible strip", async ({ page }) => {
  await openImage(page, "image-filters");
  const original = page.getByRole("button", { name: "Original", exact: true });
  const label = (await original.getByText("Original", { exact: true }).boundingBox())!;
  const strip = (await original.locator("../..").boundingBox())!;
  expect(label.y).toBeGreaterThanOrEqual(strip.y);
  expect(label.y + label.height, "Filter label is clipped by the action area").toBeLessThanOrEqual(strip.y + strip.height);
});

test("fitted image remains below the task toolbar", async ({ page }) => {
  await openImage(page, "image-filters");
  const image = (await page.locator("canvas").first().boundingBox())!;
  const toolbar = (await page.getByRole("link", { name: "Go back", exact: true }).locator("../..").boundingBox())!;
  expect(image.y, "Toolbar obscures the fitted image").toBeGreaterThanOrEqual(toolbar.y + toolbar.height);
});
