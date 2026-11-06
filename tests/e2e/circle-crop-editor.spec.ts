import sharp from "sharp";
import type { Page } from "@playwright/test";
import {
  test,
  expect,
  fixture,
  openImage,
  downloadImage,
  nativeTouch,
} from "./helpers";

async function quadrantFixture() {
  const width = 240;
  const height = 160;
  const pixels = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = (y * width + x) * 4;
      const left = x < width / 2;
      const top = y < height / 2;
      const colour =
        left && top
          ? [230, 40, 40]
          : !left && top
            ? [30, 180, 80]
            : left
              ? [40, 80, 230]
              : [240, 200, 30];
      pixels.set([...colour, 255], index);
    }
  }
  return sharp(pixels, { raw: { width, height, channels: 4 } })
    .png()
    .toBuffer()
    .then((buffer) => ({
      name: "quadrants.png",
      mimeType: "image/png",
      buffer,
    }));
}

async function previewPixel(
  page: Page,
  x: number,
  y: number,
) {
  return page.locator("[data-circle-crop-preview]").evaluate(
    (canvas, point) => {
      const context = (canvas as HTMLCanvasElement).getContext("2d")!;
      return Array.from(
        context.getImageData(
          Math.floor((canvas as HTMLCanvasElement).width * point.x),
          Math.floor((canvas as HTMLCanvasElement).height * point.y),
          1,
          1,
        ).data,
      );
    },
    { x, y },
  );
}

function outputPixel(
  output: Awaited<ReturnType<typeof downloadImage>>,
  x: number,
  y: number,
) {
  const index = (y * output.info.width + x) * 4;
  return Array.from(output.data.subarray(index, index + 4));
}

async function circleAttribute(page: Page, name: string) {
  return Number(
    await page.locator("[data-circle-crop-preview]").getAttribute(name),
  );
}

test("circle crop drags, resizes, zooms, resets, and matches the export", async ({
  page,
}) => {
  await openImage(page, "circle-crop", await quadrantFixture());
  const preview = page.locator("[data-circle-crop-preview]");
  await expect(preview).toHaveAttribute("data-circle-center-x", "50.00");
  await expect(preview).toHaveAttribute("data-circle-center-y", "50.00");
  await expect(preview).toHaveAttribute("data-circle-diameter", "100.00");
  await expect(preview).toHaveAttribute("data-circle-output-size", "160");

  await page.getByLabel("Circle diameter").fill("50");
  await page.getByLabel("Zoom").fill("2");
  await expect(preview).toHaveAttribute("data-circle-diameter", "50.00");
  await expect(preview).toHaveAttribute("data-circle-zoom", "2.00");
  await expect(preview).toHaveAttribute("data-circle-output-size", "80");

  let box = (await preview.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 32, box.y + box.height / 2, {
    steps: 5,
  });
  await page.mouse.up();
  await expect
    .poll(() => circleAttribute(page, "data-circle-center-x"))
    .toBeGreaterThan(52);

  box = (await preview.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 600, box.y + box.height / 2, {
    steps: 8,
  });
  await page.mouse.up();
  await expect
    .poll(() => circleAttribute(page, "data-circle-center-x"))
    .toBeLessThanOrEqual(83.34);

  await page.getByRole("button", { name: "Reset crop" }).click();
  await expect(preview).toHaveAttribute("data-circle-center-x", "50.00");
  await expect(preview).toHaveAttribute("data-circle-center-y", "50.00");
  await expect(preview).toHaveAttribute("data-circle-diameter", "100.00");
  await expect(preview).toHaveAttribute("data-circle-zoom", "1.00");
  await expect(preview).toHaveAttribute("data-circle-output-size", "160");
  await expect(page.getByLabel("Zoom")).toHaveValue("1");

  await page.getByLabel("Circle diameter").fill("50");
  await page.getByLabel("Zoom").fill("2");
  await expect
    .poll(() => previewPixel(page, 0.25, 0.25))
    .toEqual([230, 40, 40, 255]);
  await expect
    .poll(() => previewPixel(page, 0.75, 0.75))
    .toEqual([240, 200, 30, 255]);

  await page.getByRole("button", { name: "Create result", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Image ready" }),
  ).toBeVisible();
  const output = await downloadImage(page);

  expect(output.metadata.format).toBe("png");
  expect(output.filename).toMatch(/-circle\.png$/);
  expect([output.metadata.width, output.metadata.height]).toEqual([80, 80]);
  expect(outputPixel(output, 20, 20)).toEqual([230, 40, 40, 255]);
  expect(outputPixel(output, 60, 60)).toEqual([240, 200, 30, 255]);
  expect(outputPixel(output, 0, 0)[3]).toBe(0);
  expect(outputPixel(output, 40, 40)[3]).toBe(255);
});

test("circle crop downloads a transparent PNG from a JPEG source", async ({
  page,
}) => {
  await openImage(page, "circle-crop", await fixture("jpeg"));
  await page.getByRole("button", { name: "Create result", exact: true }).click();
  const output = await downloadImage(page);

  expect(output.metadata.format).toBe("png");
  expect([output.metadata.width, output.metadata.height]).toEqual([160, 160]);
  expect(output.filename).toMatch(/-circle\.png$/);
  expect(outputPixel(output, 0, 0)[3]).toBe(0);
  expect(outputPixel(output, 80, 80)[3]).toBe(255);
});

test("circle crop drag and resize respond to touch input", async ({ page }) => {
  test.skip(
    !(await page.evaluate(() => navigator.maxTouchPoints > 0)),
    "requires a touch device",
  );
  await openImage(page, "circle-crop", await fixture("png"));
  const preview = page.locator("[data-circle-crop-preview]");
  const start = (await preview.boundingBox())!;
  await nativeTouch(page, preview, [
    [[start.x + start.width / 2, start.y + start.height / 2]],
    [[start.x + start.width / 2 + 24, start.y + start.height / 2]],
    [],
  ]);
  await expect
    .poll(() => circleAttribute(page, "data-circle-center-x"))
    .toBeGreaterThan(51);

  const moved = (await preview.boundingBox())!;
  const handle = (await page.locator("[data-circle-resize]").boundingBox())!;
  const centre = {
    x: moved.x + moved.width / 2,
    y: moved.y + moved.height / 2,
  };
  const handleCentre = {
    x: handle.x + handle.width / 2,
    y: handle.y + handle.height / 2,
  };
  const target = {
    x: centre.x + (handleCentre.x - centre.x) * 0.7,
    y: centre.y + (handleCentre.y - centre.y) * 0.7,
  };
  await nativeTouch(page, preview, [
    [[handleCentre.x, handleCentre.y]],
    [[target.x, target.y]],
    [],
  ]);
  await expect
    .poll(() => circleAttribute(page, "data-circle-diameter"))
    .toBeLessThan(95);
  await expect
    .poll(() => circleAttribute(page, "data-circle-output-size"))
    .toBeLessThan(160);
});
