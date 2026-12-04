import { test, expect, fixture } from "./helpers";
import { bulkTools } from "../../lib/bulk-tools";

for (const tool of bulkTools) test(`${tool.slug}: homepage navigation exposes a working upload control`, async ({ page }) => {
  // Exercise a live dev server too, without requiring a local authentication backend.
  await page.route("**/api/auth/get-session", route => route.fulfill({ json: null }));
  await page.goto("/");
  await page.locator(`[data-catalogue-tool="/${tool.slug}"]`).click();
  await expect(page).toHaveURL(new RegExp(`/${tool.slug}$`));
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const component = tool.slug === "bulk-background-remover" ? "BulkBackgroundRemover" : "BatchProcessor";
  await page.locator(`astro-island[component-url*="${component}"]:not([ssr])`).waitFor();
  const choose = page.getByRole("button", { name: "Choose images", exact: true });
  await expect(choose).toBeVisible();
  await expect(choose).toBeEnabled();
  const pending = page.waitForEvent("filechooser");
  await choose.click();
  await (await pending).setFiles(await fixture("jpeg"));
  if (tool.slug === "batch-resize") {
    await page.getByLabel("Maximum width").fill("120");
    await page.getByLabel("Maximum height").fill("120");
  }
  if (tool.slug === "bulk-background-remover") {
    // This tool uses a separate queue UI and adds its rows only after preflight.
    await expect(page.getByText("fixture.jpg", { exact: true })).toBeVisible();
    await expect(page.getByText("Queued", { exact: true })).toBeVisible();
  } else {
    const uploadedImage = page.locator("[data-batch-item]").filter({ hasText: "fixture.jpg" });
    await expect(uploadedImage.getByText("fixture.jpg", { exact: true })).toBeVisible();
    // The filename is rendered while preflight is still decoding the image. Wait for
    // that asynchronous check before asserting that the ready image can be processed.
    await expect(uploadedImage.getByText("Ready", { exact: true })).toBeVisible();
  }
  const actionName = tool.slug === "bulk-background-remover" ? "Process queued images" : /^(Resize|Compress|Convert|Crop|Watermark) 1 image$/;
  await expect(page.getByRole("button", { name: actionName })).toBeVisible();
});

test("Bulk filter includes primary crop and watermark cards", async ({ page }) => {
  await page.goto("/");
  for (const route of ["/bulk-crop", "/bulk-watermark"]) {
    const card = page.locator(`[data-catalogue-tool="${route}"]`);
    await card.scrollIntoViewIfNeeded();
    await expect(card).toBeVisible();
  }
});

test("single-image watermark is discoverable from the homepage", async ({ page }) => {
  await page.goto("/");
  const single = page.locator('[data-catalogue-tool="/watermark-image"]');
  await single.scrollIntoViewIfNeeded();
  await expect(single).toBeVisible();
  await expect(single).toContainText("Add a Watermark to Photos Online");
  await expect(page.locator('[data-catalogue-tool="/bulk-watermark"]')).toBeVisible();

  await single.click();
  await expect(page).toHaveURL(/\/watermark-image$/);
  await expect(page.getByRole("heading", { name: "Add a Watermark to Photos Online", level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: "Select image", exact: true })).toBeVisible();
});

test("utility thumbnails decode responsive images and retain lazy WebP fallbacks", async ({ page }) => {
  const entries = [
    "bulk-crop", "image-to-avif", "blur-face",
    "resize-pixels-kb", "signature-resizer", "combine-images",
    "resize-cm-mm", "circle-crop", "photo-collage",
    "watermark-image", "bulk-watermark", "image-to-pdf",
    "pdf-to-image", "favicon-generator", "og-image-generator",
    "image-to-base64", "gif-maker", "video-to-gif",
    "compress-gif",
  ] as const;
  await page.goto("/");
  for (const slug of entries) {
    const card = page.locator(`[data-catalogue-tool="/${slug}"]`);
    await expect(card).toBeVisible();
    await card.scrollIntoViewIfNeeded();
    const image = card.locator(`img[src="/tools/thumbnails/${slug}.webp"]`);
    await expect(image).toHaveCount(1);
    await expect(image).toHaveAttribute("width", "720");
    await expect(image).toHaveAttribute("height", "405");
    await expect(image).toHaveAttribute("loading", "lazy");
    await expect(image).toHaveAttribute("decoding", "async");
    await expect(image).toHaveAttribute("srcset", `/tools/thumbnails/${slug}-384.webp 384w, /tools/thumbnails/${slug}.webp 720w`);
    await expect(card.locator('source[type="image/avif"]')).toHaveAttribute("srcset", `/tools/thumbnails/${slug}-384.avif 384w, /tools/thumbnails/${slug}.avif 720w`);
    await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0)).toBe(true);
    const selected = await image.evaluate(async (element: HTMLImageElement) => {
      // naturalWidth on a srcset image is density-corrected. Decode the selected
      // URL independently to check the actual resource's pixel dimensions.
      const resource = new Image();
      resource.src = element.currentSrc;
      await resource.decode();
      return { path: new URL(element.currentSrc).pathname, width: resource.naturalWidth, height: resource.naturalHeight };
    });
    expect(selected.path).toMatch(new RegExp(`^/tools/thumbnails/${slug}(-384)?\\.(avif|webp)$`));
    const small = selected.path.includes("-384.");
    expect([selected.width, selected.height]).toEqual(small ? [384, 216] : [720, 405]);
  }

  // Emulate a browser that cannot select the AVIF source and exercise the real
  // img/srcset fallback instead of assuming its declared URL will decode.
  const pdfCard = page.locator('[data-catalogue-tool="/image-to-pdf"]');
  await pdfCard.scrollIntoViewIfNeeded();
  await pdfCard.locator("source").evaluate(source => source.remove());
  await expect.poll(() => pdfCard.locator("img").evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0 && /\/image-to-pdf(-384)?\.webp$/.test(element.currentSrc))).toBe(true);
});
