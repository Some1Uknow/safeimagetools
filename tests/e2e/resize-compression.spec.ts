import { test, expect, openImage, activate, downloadImage, inViewport } from "./helpers";

test("compresses the resized output and preserves the resized download", async ({ page }) => {
  await openImage(page, "resize-image");
  await page.locator("#resize-width").fill("180");
  await activate(page, page.getByRole("button", { name: "Resize image", exact: true }).last());
  const resized = await downloadImage(page);
  expect([resized.metadata.width, resized.metadata.height]).toEqual([180, 120]);
  const next = page.getByRole("button", { name: "Make the file smaller", exact: true });
  await inViewport(page, next);
  await activate(page, next);
  await expect(page.getByRole("heading", { name: "Make the file smaller" })).toBeVisible();
  await page.locator("#compression-target-kb").fill("5");
  await page.getByLabel(/Stay below a form limit/).check();
  await activate(page, page.getByRole("button", { name: "Compress image", exact: true }));
  const compressed = await downloadImage(page);
  expect(compressed.bytes).toBeLessThan(5000);
  expect(compressed.metadata.width).toBeLessThanOrEqual(180);
  expect(compressed.metadata.height).toBeLessThanOrEqual(120);
  await activate(page, page.getByRole("button", { name: "Back to resized image" }));
  await expect(next).toBeFocused();
  const restored = await downloadImage(page);
  expect(restored.bytes).toEqual(resized.bytes);
  expect(restored.data.equals(resized.data)).toBe(true);
  await activate(page, page.getByRole("button", { name: "Edit again", exact: true }));
  await expect(page.locator("#resize-width")).toHaveValue("180");
});

test("can leave compression settings without losing the resized result", async ({ page }) => {
  await openImage(page, "resize-image");
  await activate(page, page.getByRole("button", { name: "Resize image", exact: true }).last());
  await activate(page, page.getByRole("button", { name: "Make the file smaller" }));
  await page.locator("#compression-target-kb").fill("0");
  await expect(page.getByRole("button", { name: "Compress image", exact: true })).toBeDisabled();
  await expect(page.getByRole("alert")).toContainText("at least 5 KB");
  await page.locator("#compression-target-kb").blur();
  await expect(page.locator("#compression-target-kb")).not.toHaveValue("0");
  await expect(page.getByRole("button", { name: "Compress image", exact: true })).toBeEnabled();
  await activate(page, page.getByRole("button", { name: "Back to resized image" }));
  await expect(page.getByRole("button", { name: "Download image", exact: true })).toBeVisible();
  await activate(page, page.getByRole("button", { name: "Choose another image" }));
  await expect(page.getByRole("button", { name: /^Select / })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: /^Select / })).toBeVisible();
});

test("general resize exports independent dimensions with a JPEG size limit", async ({ page }) => {
  await openImage(page, "resize-image");
  await page.getByRole("checkbox", { name: "Keep aspect ratio" }).uncheck();
  await page.locator("#resize-width").fill("180");
  await page.locator("#resize-height").fill("100");
  await expect(page.locator("#resize-width")).toHaveValue("180");
  await page.getByLabel("Output format").selectOption("jpeg");
  await page.getByLabel("Maximum file size (optional)").fill("5");
  await activate(page, page.getByRole("button", { name: "Resize image", exact: true }).last());
  const resized = await downloadImage(page);
  expect([resized.metadata.width, resized.metadata.height]).toEqual([180, 100]);
  expect(resized.metadata.format).toBe("jpeg");
  expect(resized.bytes).toBeLessThanOrEqual(5120);
});

test("general resize supports percentage and social presets", async ({ page }) => {
  await openImage(page, "resize-image");
  await page.getByLabel("Resize by").selectOption("percentage");
  await page.getByLabel("Scale (%)", { exact: true }).fill("50");
  await page.getByLabel("Resize by").selectOption("pixels");
  await expect(page.locator("#resize-width")).toHaveValue("120");
  await expect(page.locator("#resize-height")).toHaveValue("80");
  await page.getByLabel("Resize by").selectOption("social");
  await page.getByLabel("Resize preset").selectOption("1080x1920");
  await page.getByLabel("Resize by").selectOption("pixels");
  await expect(page.locator("#resize-width")).toHaveValue("1080");
  await expect(page.locator("#resize-height")).toHaveValue("1920");
});
