import sharp from "sharp";
import { test, expect, openImage, fixture, activate, downloadImage, outputPixel } from "./helpers";

for (const format of ["jpeg", "png", "webp"] as const) {
  test(`fixed 50 KB upload stays within 50,000 bytes as ${format}`, async ({ page }) => {
    const pixels = Buffer.alloc(800 * 600 * 4);
    let seed = 123;
    for (let index = 0; index < pixels.length; index++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      pixels[index] = index % 4 === 3 ? 128 : seed >>> 24;
    }
    const buffer = await sharp(pixels, { raw: { width: 800, height: 600, channels: 4 } }).toFormat(format).toBuffer();
    await openImage(page, "compress-image-to-50kb", { name: `noise.${format === "jpeg" ? "jpg" : format}`, mimeType: `image/${format}`, buffer });
    await expect(page.getByText("50,000 bytes maximum.", { exact: false })).toBeVisible();
    await activate(page, page.getByRole("button", { name: "Compress image", exact: true }).last());
    const supported = await page.evaluate(() => document.createElement("canvas").toDataURL("image/webp").startsWith("data:image/webp;"));
    if (format === "webp" && !supported) {
      await expect(page.getByRole("alert")).toBeVisible();
      return;
    }
    const output = await downloadImage(page);
    expect(output.bytes).toBeLessThanOrEqual(50_000);
    expect(output.metadata.format).toBe(format);
    if (format === "png") expect(output.metadata.hasAlpha).toBe(true);
    await expect(page.getByText(/Limit: 50,000 bytes/)).toBeVisible();
  });
}

test("fixed ceiling recompresses a JPEG between 50,000 and 51,200 bytes", async ({ page }) => {
  const image = await fixture("jpeg");
  const buffer = Buffer.concat([image.buffer, Buffer.alloc(50_500 - image.buffer.length)]);
  await openImage(page, "compress-image-to-50kb", { ...image, buffer });
  await activate(page, page.getByRole("button", { name: "Compress image", exact: true }).last());
  const output = await downloadImage(page);
  expect(output.bytes).toBeLessThanOrEqual(50_000);
  await expect(page.getByText(/was already below/)).toHaveCount(0);
});

for (const padding of ["black", "transparent"] as const) {
  test(`square padding is visible and preserves the full photo with ${padding} padding`, async ({ page }) => {
    await openImage(page, "square-image");
    const format = page.getByRole("combobox", { name: "Output format" });
    const background = page.getByRole("combobox", { name: "Padding background" });
    await expect(format).toBeVisible();
    await expect(background).toBeVisible();
    await expect(page.locator("details").filter({ has: background })).toHaveCount(0);
    await page.locator("#resize-square-size").fill("240");
    await expect(format).toHaveValue("png");
    await expect(format).toBeDisabled();
    await background.selectOption(padding);
    await activate(page, page.getByRole("button", { name: "Make image square", exact: true }).last());
    const output = await downloadImage(page);
    expect([output.info.width, output.info.height]).toEqual([240, 240]);
    expect(outputPixel(output, 120, 10)).toEqual(padding === "black" ? [0, 0, 0, 255] : [0, 0, 0, 0]);
    expect(outputPixel(output, 40, 70)).toEqual([200, 40, 60, 255]);
    expect(outputPixel(output, 200, 70)).toEqual([20, 60, 180, 255]);
    expect(outputPixel(output, 40, 180)).toEqual([40, 200, 50, 255]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}
