import { test, expect, openImage, fixture, downloadImage } from "./helpers";

for (const format of ["jpeg", "png", "webp"] as const) {
  for (const slug of ["compress-image", "resize-image", "crop-image", "grayscale-image", "rotate-image", "flip-image"]) {
    test(`${slug} preserves ${format} in downloaded bytes and filename`, async ({ page }) => {
      await openImage(page, slug, await fixture(format));
      if (slug === "compress-image") await page.locator("#compression-target-kb").fill("5");
      if (slug === "resize-image") await page.locator("#resize-width").fill("120");
      if (slug === "rotate-image") await page.locator("[data-transform-action=rotate-right]").click();
      if (slug === "flip-image") await page.locator("[data-transform-action=flip-horizontal]").click();
      await page.getByRole("button", { name: /^(Crop image|Compress image|Resize image|Create result|Rotate image|Flip image)/ }).last().click();
      const webpSupported = await page.evaluate(() => (() => { const canvas = document.createElement("canvas"); canvas.width = canvas.height = 1; return canvas.toDataURL("image/webp").startsWith("data:image/webp;"); })());
      if (format === "webp" && !webpSupported && slug !== "compress-image") {
        await expect(page.getByText(/could not (create|encode|be created)|couldn't create/).first()).toBeVisible();
        return;
      }
      const output = await downloadImage(page);
      expect(output.metadata.format).toBe(format);
      expect(output.filename).toMatch(new RegExp(`\\.${format === "jpeg" ? "jpg" : format}$`));
      if (slug === "compress-image") expect(output.bytes).toBeLessThanOrEqual(5 * 1024);
      if (format === "png" && slug !== "crop-image") expect(output.metadata.hasAlpha).toBe(true);
    });
  }
}

for (const format of ["jpeg", "png", "webp"] as const) {
  test(`compression approaches 50 KB without exceeding it for ${format}`, async ({ page }) => {
    const sharp = (await import("sharp")).default;
    const pixels = Buffer.alloc(800 * 600 * 4);
    let seed = 123;
    for (let i = 0; i < pixels.length; i++) { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; pixels[i] = i % 4 === 3 ? 255 : seed >>> 24; }
    const buffer = await sharp(pixels, { raw: { width: 800, height: 600, channels: 4 } }).toFormat(format).toBuffer();
    await openImage(page, "compress-image", { name: `noise.${format === "jpeg" ? "jpg" : format}`, mimeType: `image/${format}`, buffer });
    await page.locator("#compression-target-kb").fill("50");
    await page.getByRole("button", { name: "Compress image", exact: true }).last().click();
    const supported = await page.evaluate(() => { const c = document.createElement("canvas"); c.width = c.height = 1; return c.toDataURL("image/webp").startsWith("data:image/webp;"); });
    if (format === "webp" && !supported) { await expect(page.getByText(/couldn't create|could not/).first()).toBeVisible(); return; }
    const output = await downloadImage(page);
    expect(output.metadata.format).toBe(format);
    expect(output.bytes).toBeLessThanOrEqual(50 * 1024);
    expect(output.bytes).toBeGreaterThanOrEqual(45 * 1024);
  });
}
