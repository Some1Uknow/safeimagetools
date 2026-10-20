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
  await activate(page, page.getByRole("button", { name: "Compress image", exact: true }));
  const compressed = await downloadImage(page);
  expect(compressed.bytes).toBeLessThanOrEqual(5120);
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
