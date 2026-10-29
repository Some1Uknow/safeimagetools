import { test, expect, fixture } from "./helpers";

const routes = [
  "bulk-crop", "image-to-avif", "blur-face", "resize-pixels-kb", "signature-resizer",
  "combine-images", "resize-cm-mm", "circle-crop", "photo-collage", "watermark-image", "bulk-watermark",
  "image-to-pdf", "pdf-to-image", "favicon-generator", "og-image-generator",
  "image-to-base64", "gif-maker", "video-to-gif", "compress-gif",
];

async function expectWorkspaceLocksPageScroll(page: import("@playwright/test").Page) {
  const initialScrollY = await page.evaluate(() => window.scrollY);
  expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe("hidden");
  expect(await page.evaluate(() => document.body.style.overflow)).toBe("hidden");
  await page.mouse.move(20, 20);
  await page.mouse.wheel(0, 800);
  expect(await page.evaluate(() => window.scrollY)).toBe(initialScrollY);
}

async function waitForWorkspaceHydration(page: import("@playwright/test").Page, component: "UtilityWorkspace" | "BatchProcessor") {
  await page.locator(`astro-island[component-url*="${component}"]:not([ssr])`).waitFor();
}

test("utility upload and settings controls fit narrow and desktop viewports", async ({ page }, testInfo) => {
  for (const slug of routes) {
    await page.goto(`/${slug}`);
    const uploadHeading = page.locator("[data-upload-heading]");
    await expect(uploadHeading).toHaveCount(1);
    await expect(uploadHeading).toContainText(/^(Choose |Create an Open Graph image)/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("list", { name: "Tool steps" })).toHaveCount(0);
    if (slug === "bulk-crop" || slug === "bulk-watermark") {
      await expect(page.locator("[data-upload-limits]")).toContainText("32 MB and 24 MP per image");
      await expect(page.locator("[data-upload-limits]")).toContainText("first 5 ordinary images are free");
    } else {
      await expect(page.locator("[data-upload-limits]")).toBeVisible();
      await expect(page.locator("[data-upload-limits]")).toContainText(/JPG|PDF|MP4|WebP|GIF/i);
    }
    const action = slug === "bulk-crop" || slug === "bulk-watermark"
      ? page.getByRole("button", { name: "Choose images", exact: true })
      : slug === "og-image-generator"
        ? page.getByRole("button", { name: "Create result", exact: true })
        : page.getByRole("button", { name: /^Select (?:image|images|two images|PDF|video|GIF)$/ });
    await expect(action).toBeVisible();
    await action.scrollIntoViewIfNeeded();
    await action.focus();
    expect(await action.evaluate((element) => element === document.activeElement)).toBe(true);
    for (const width of [320, 1440]) {
      await page.setViewportSize({ width, height: width === 320 ? 568 : 960 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await action.scrollIntoViewIfNeeded();
      const bounds = await action.boundingBox();
      expect(bounds).not.toBeNull();
      expect(bounds!.x).toBeGreaterThanOrEqual(0);
      expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await testInfo.attach(`${slug}-${width}px.png`, {
        body: await page.screenshot({ fullPage: true, animations: "disabled" }),
        contentType: "image/png",
      });
    }
  }
});

test("visual edit workspaces stay usable at mobile and desktop widths", async ({ page }, testInfo) => {
  const image = await fixture("png");
  const jpeg = await fixture("jpeg");
  for (const width of [320, 1440]) {
    await page.setViewportSize({ width, height: 900 });

    await page.goto("/blur-face");
    await waitForWorkspaceHydration(page, "UtilityWorkspace");
    await page.locator('input[type="file"]').first().setInputFiles(image);
    await expect(page.getByRole("group", { name: "Selected area to blur or pixelate" })).toBeVisible();
    await expectWorkspaceLocksPageScroll(page);
    await expect(page.getByRole("button", { name: "Create result", exact: true })).toBeVisible();
    expect((await page.locator("[data-utility-preview]").boundingBox())?.height).toBeGreaterThanOrEqual(width === 320 ? 120 : 300);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await testInfo.attach(`blur-face-edit-${width}px.png`, { body: await page.screenshot({ fullPage: false }), contentType: "image/png" });

    await page.goto("/photo-collage");
    await waitForWorkspaceHydration(page, "UtilityWorkspace");
    await page.locator('input[aria-label="Choose images"]').setInputFiles([image, jpeg]);
    await expect(page.locator('[data-workflow-stage="edit"]')).toBeVisible();
    await expectWorkspaceLocksPageScroll(page);
    await expect(page.getByRole("button", { name: "Create result", exact: true })).toBeVisible();
    expect((await page.locator("[data-utility-preview]").boundingBox())?.height).toBeGreaterThanOrEqual(width === 320 ? 120 : 300);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await testInfo.attach(`photo-collage-edit-${width}px.png`, { body: await page.screenshot({ fullPage: false }), contentType: "image/png" });

    await page.goto("/bulk-crop");
    await waitForWorkspaceHydration(page, "BatchProcessor");
    await page.locator('input[aria-label="Choose images to crop"]').setInputFiles(image);
    await expect(page.getByRole("button", { name: "Crop 1 image", exact: true })).toBeEnabled({ timeout: 15_000 });
    await expect(page.getByRole("group", { name: "Crop area" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await testInfo.attach(`bulk-crop-edit-${width}px.png`, { body: await page.screenshot({ fullPage: false }), contentType: "image/png" });

    await page.goto("/bulk-watermark");
    await waitForWorkspaceHydration(page, "BatchProcessor");
    await page.locator('input[aria-label="Choose images to watermark"]').setInputFiles(image);
    await expect(page.getByRole("button", { name: "Watermark 1 image", exact: true })).toBeEnabled({ timeout: 15_000 });
    await expect(page.getByRole("group", { name: "Place watermark" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await testInfo.attach(`bulk-watermark-edit-${width}px.png`, { body: await page.screenshot({ fullPage: false }), contentType: "image/png" });
  }
});
