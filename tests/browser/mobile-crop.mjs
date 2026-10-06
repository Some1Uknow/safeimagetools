// Run with PLAYWRIGHT_MODULE pointing to an installed Playwright package, or install playwright locally.
const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE ?? "playwright"
);
import assert from "node:assert/strict";
const browser = await chromium.launch({ headless: true });
const viewports = process.env.CROP_SMOKE
  ? [[390, 844]]
  : [
      [390, 844],
      [375, 667],
      [320, 568],
      [667, 375],
      [1280, 844],
    ];
const fixtures = process.env.CROP_SMOKE ? ["photo"] : ["panorama", "photo"];
for (const [width, height] of viewports)
  for (const slug of ["crop-image-1x1", "crop-image", "square-image"])
    for (const fixture of fixtures) {
      const p = await browser.newPage({
        viewport: { width, height },
        isMobile: width < 900,
        hasTouch: true,
        acceptDownloads: true,
      });
      const errors = [];
      p.on("pageerror", (e) => errors.push(e.message));
      await p.addInitScript(() => {
        window.__crop = null;
        const clear = CanvasRenderingContext2D.prototype.clearRect;
        CanvasRenderingContext2D.prototype.clearRect = function (x, y, w, h) {
          if (this.canvas === document.querySelectorAll("canvas")[1])
            window.__crop = x || y ? { x, y, width: w, height: h } : null;
          return clear.call(this, x, y, w, h);
        };
      });
      await p.goto(
        (process.env.BASE_URL ?? "http://127.0.0.1:4333") + "/" + slug,
      );
      await p.locator("astro-island:not([ssr])").waitFor({ state: "attached" });
      const chooser = p.waitForEvent("filechooser");
      await p
        .getByRole("button", { name: "Select image", exact: true })
        .click();
      await (
        await chooser
      ).setFiles(
        fixture === "photo"
          ? process.cwd() + "/public/og-image.png"
          : {
              name: "panorama.svg",
              mimeType: "image/svg+xml",
              buffer: Buffer.from(
                '<svg xmlns="http://www.w3.org/2000/svg" width="2400" height="200"><rect width="2400" height="200" fill="#609cce"/></svg>',
              ),
            },
      );
      await p.locator("[data-workflow-stage=edit]").waitFor();
      await p
        .locator("astro-dev-toolbar")
        .evaluateAll((els) => els.forEach((e) => e.remove()));
      await p.waitForTimeout(60);
      if (slug === "crop-image")
        await p.getByRole("combobox", { name: "Aspect ratio" }).selectOption("1:1");
      const cdp = await p.context().newCDPSession(p);
      async function drag(x, y, dx, dy) {
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchStart",
          touchPoints: [{ x, y }],
        });
        await p.waitForTimeout(25);
        for (let i = 1; i <= 5; i++) {
          await cdp.send("Input.dispatchTouchEvent", {
            type: "touchMove",
            touchPoints: [{ x: x + (dx * i) / 5, y: y + (dy * i) / 5 }],
          });
          await p.waitForTimeout(20);
        }
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchEnd",
          touchPoints: [],
        });
        await p.waitForTimeout(30);
      }
      const crop = () => p.evaluate(() => window.__crop);
      const rect = await p.locator("canvas").first().boundingBox();
      const original = await crop();
      const k =
        rect.width /
        (await p
          .locator("canvas")
          .first()
          .evaluate((e) => e.width));
      await drag(
        rect.x + (original.x + original.width / 2) * k,
        rect.y + (original.y + original.height / 2) * k,
        16,
        0,
      );
      const moved = await crop();
      assert.ok(
        moved.x > original.x,
        `${slug} center touch must move @${width}`,
      );
      assert.ok(
        Math.abs(moved.width - original.width) < 0.1,
        "Move must not resize",
      );
      const handle = await p.locator("[data-crop-handle=se]").boundingBox();
      await drag(
        handle.x + handle.width / 2,
        handle.y + handle.height / 2,
        -10,
        -10,
      );
      const resized = await crop();
      assert.ok(resized.width < moved.width, "Blue handle must resize");
      assert.ok(
        Math.abs(resized.width - resized.height) < 0.1,
        "Square ratio preserved",
      );
      const r = await p.locator("canvas").first().boundingBox();
      const cx = width / 2,
        cy = 120;
      const initialWidth = r.width;
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [
          { x: cx - 35, y: cy },
          { x: cx + 35, y: cy },
        ],
      });
      await p.waitForTimeout(25);
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [
          { x: cx - 55, y: cy },
          { x: cx + 55, y: cy },
        ],
      });
      await p.waitForTimeout(50);
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
      await p.waitForTimeout(30);
      const zoomed = await p.locator("canvas").first().boundingBox();
      assert.ok(zoomed.width > initialWidth * 1.2, "Pinch must zoom image");
      assert.deepEqual(await crop(), resized, "Pinch must not change crop");
      assert.equal(
        await p.getByRole("button", { name: "Cancel", exact: true }).count(),
        0,
      );
      assert.equal(
        await p.getByRole("button", { name: "Zoom in", exact: true }).count(),
        0,
      );
      const action = p.getByRole("button", { name: "Crop image", exact: true });
      const actionRect = await action.boundingBox();
      assert.ok(
        actionRect.y >= 0 && actionRect.y + actionRect.height <= height,
        "Crop action must be in viewport",
      );
      await p.screenshot({
        path: `/private/tmp/fixed-crop-${slug}-${width}x${height}-${fixture}.png`,
      });
      if (slug === "crop-image-1x1" && width === 390 && fixture === "photo") {
        await p.evaluate(() => {
          window.__originalToBlob = HTMLCanvasElement.prototype.toBlob;
          HTMLCanvasElement.prototype.toBlob = () => {
            throw new Error("Simulated encoder failure");
          };
        });
        await action.tap();
        await p.getByRole("alert").waitFor();
        assert.ok(await action.isEnabled(), "Encoder failure allows retry");
        await p.evaluate(() => {
          HTMLCanvasElement.prototype.toBlob = window.__originalToBlob;
        });
      }
      await action.tap();
      await p.locator("[data-workflow-stage=result]").waitFor();
      await p.screenshot({
        path: `/private/tmp/fixed-crop-result-${slug}-${width}x${height}-${fixture}.png`,
      });
      const d = p.waitForEvent("download");
      await p
        .getByRole("button", { name: "Download image", exact: true })
        .tap();
      assert.equal(await (await d).failure(), null);
      await p.getByRole("button", { name: "Edit again", exact: true }).tap();
      await p.locator("[data-workflow-stage=edit]").waitFor();
      assert.ok(await action.isEnabled(), "Edit again preserves usable crop");
      assert.deepEqual(errors, []);
      console.log(
        `PASS ${slug} ${width}x${height} ${fixture}: select → move → resize → pinch → crop → download`,
      );
      await p.close();
    }
await browser.close();
