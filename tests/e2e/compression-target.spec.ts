import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { test, expect, openImage, downloadImage } from "./helpers";

const compressionExamples = new URL(
  "../../public/examples/compression/",
  import.meta.url,
);

async function example(name: string, mimeType: string) {
  return {
    name,
    mimeType,
    buffer: await readFile(new URL(name, compressionExamples)),
  };
}

async function transparentGraphic() {
  const width = 1000;
  const height = 800;
  const pixels = Buffer.alloc(width * height * 4);
  let seed = 0x9e3779b9;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed >>> 24;
  };
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = (y * width + x) * 4;
      const dx = (x - width / 2) / (width * 0.42);
      const dy = (y - height / 2) / (height * 0.42);
      if (dx * dx + dy * dy <= 1) {
        pixels.set([random(), random(), random(), 255], index);
      }
    }
  }
  return {
    name: "transparent-graphic.png",
    mimeType: "image/png",
    buffer: await sharp(pixels, {
      raw: { width, height, channels: 4 },
    })
      .png()
      .toBuffer(),
  };
}

for (const kb of [50, 60]) {
  test(`JPEG at ${kb} KB keeps full dimensions whenever the browser can fit them`, async ({ page }) => {
    const target = kb * 1024;
    await openImage(page, "compress-image", await example("landscape-original.jpg", "image/jpeg"));

    // Independently measure the native encoder at the supported quality floor.
    // Both targets must keep full dimensions if possible. 60 KB must always fit.
    const fullSizeBytes = await page.evaluate(async () => {
      const image = new Image();
      image.src = "/examples/compression/landscape-original.jpg";
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(image, 0, 0);
      return new Promise<number>((resolve, reject) => {
        canvas.toBlob(blob => blob ? resolve(blob.size) : reject(new Error("JPEG probe failed")), "image/jpeg", 0.1);
      });
    });
    if (kb === 60) expect(fullSizeBytes).toBeLessThanOrEqual(target);
    await page.locator("#compression-target-kb").fill(String(kb));
    await page.getByRole("button", { name: "Compress image", exact: true }).last().click();
    const output = await downloadImage(page);

    expect(output.metadata.format).toBe("jpeg");
    const { width, height } = output.metadata;
    if (fullSizeBytes <= target) {
      expect([width, height]).toEqual([1200, 800]);
    } else {
      // Limit the loss to 4% per side for this fixture and preserve its shape.
      expect(width).toBeGreaterThanOrEqual(1152);
      expect(width).toBeLessThanOrEqual(1200);
      expect(width! * 2).toBe(height! * 3);
    }
    expect(output.bytes).toBeLessThanOrEqual(target);
    expect(output.bytes).toBeGreaterThanOrEqual(target * 0.9);
  });
}

test("compression reaches the largest feasible resolution for a detailed graphic", async ({
  page,
}) => {
  const target = 100 * 1024;
  await openImage(
    page,
    "compress-image",
    await example("detail.png", "image/png"),
  );
  await page.locator("#compression-target-kb").fill("100");
  await page
    .getByRole("button", { name: "Compress image", exact: true })
    .last()
    .click();
  const output = await downloadImage(page);

  expect(output.metadata.format).toBe("png");
  expect(output.metadata.width).toBeGreaterThanOrEqual(190);
  expect(output.metadata.height).toBeGreaterThanOrEqual(140);
  expect(Math.min(output.metadata.width!, output.metadata.height!)).toBeGreaterThan(64);
  expect(
    Math.abs(output.metadata.width! / output.metadata.height! - 4 / 3),
  ).toBeLessThan(0.02);
  expect(output.bytes).toBeLessThanOrEqual(target);
  expect(output.bytes).toBeGreaterThanOrEqual(target * 0.75);
});

test("compression preserves transparency when resizing a PNG", async ({ page }) => {
  const target = 80 * 1024;
  await openImage(page, "compress-image", await transparentGraphic());
  await page.locator("#compression-target-kb").fill("80");
  await page
    .getByRole("button", { name: "Compress image", exact: true })
    .last()
    .click();
  const output = await downloadImage(page);

  expect(output.metadata.format).toBe("png");
  expect(Math.min(output.metadata.width!, output.metadata.height!)).toBeGreaterThan(64);
  expect(output.bytes).toBeLessThanOrEqual(target);
  expect(output.bytes).toBeGreaterThanOrEqual(target * 0.55);
  const corner = outputPixel(output, 0, 0);
  const centre = outputPixel(
    output,
    Math.floor(output.info.width / 2),
    Math.floor(output.info.height / 2),
  );
  expect(corner[3]).toBe(0);
  expect(centre[3]).toBe(255);
});

function outputPixel(
  output: Awaited<ReturnType<typeof downloadImage>>,
  x: number,
  y: number,
) {
  const index = (y * output.info.width + x) * 4;
  return Array.from(output.data.subarray(index, index + 4));
}

test("strict form limit stays below 50,000 bytes", async ({ page }) => {
  await openImage(page, "compress-image", await example("landscape-original.jpg", "image/jpeg"));
  await page.locator("#compression-target-kb").fill("50");
  await page.getByLabel(/Stay below a form limit/).check();
  await expect(page.getByText(/49,999 bytes maximum/)).toBeVisible();
  await page.getByRole("button", { name: "Compress image", exact: true }).last().click();
  expect((await downloadImage(page)).bytes).toBeLessThan(50000);
});
