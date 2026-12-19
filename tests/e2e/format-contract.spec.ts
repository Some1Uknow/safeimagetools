import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { unzipSync } from "fflate";
import { PDFDocument } from "pdf-lib";
import type { Page, Locator } from "@playwright/test";
import { test, expect, fixture, openImage, downloadImage } from "./helpers";
import { getCatalogueToolDefinitions, type ToolDefinition } from "../../lib/tools";
import { bulkTools } from "../../lib/bulk-tools";

type Format = "jpeg" | "png" | "webp";
const formats: Format[] = ["jpeg", "png", "webp"];
const extension = (format: Format) => format === "jpeg" ? "jpg" : format;
function expectImageSignature(bytes: Buffer, format: Format) {
  if (format === "jpeg") expect(bytes.subarray(0, 3)).toEqual(Buffer.from([0xff, 0xd8, 0xff]));
  if (format === "png") expect(bytes.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (format === "webp") {
    expect(bytes.toString("ascii", 0, 4)).toBe("RIFF");
    expect(bytes.toString("ascii", 8, 12)).toBe("WEBP");
  }
}
async function waitForIsland(page: Page, component: string) {
  await page.locator(`astro-island[component-url*="${component}"]:not([ssr])`).waitFor();
}
async function downloaded(page: Page, action: Locator, expected: Format) {
  const href = await action.getAttribute("href");
  if (href?.startsWith("blob:")) {
    const mime = await page.evaluate(async (url) => (await fetch(url)).headers.get("content-type"), href);
    expect(mime).toBe(`image/${expected}`);
  }
  const pending = page.waitForEvent("download");
  await action.click();
  const download = await pending;
  expect(await download.failure()).toBeNull();
  const bytes = await readFile((await download.path())!);
  expectImageSignature(bytes, expected);
  expect((await sharp(bytes).metadata()).format).toBe(expected);
  expect(download.suggestedFilename()).toMatch(new RegExp(`\\.${extension(expected)}$`));
  return bytes;
}
async function mockAi(page: Page, origin: string, action: string) {
  const file = await fixture("png");
  const user = { id: "format-contract-user", email: "format-test@example.invalid", name: "Local format test", emailVerified: true };
  await page.route("**/api/auth/get-session", route => route.fulfill({ json: { user, session: { id: "format-session", userId: user.id, expiresAt: new Date(Date.now() + 86400000).toISOString() } } }));
  await page.route("**/api/billing/status", route => route.fulfill({ json: { data: { userId: user.id, purchasedCredits: 0, aiCreditsRemaining: 200, premiumActive: true, plan: "monthly", checkoutBlocked: true, checkoutEnabled: false, accessFresh: true, usage: { total: 200, used: 0, reserved: 0, remaining: 200, resetsAt: null } } } }));
  const jobId = "00000000-0000-4000-8000-000000000001";
  const expiresAt = new Date(Date.now() + 600000).toISOString();
  await page.route("**/api/images/create", route => route.fulfill({ json: { data: { jobId, upload: { url: `${origin}/format-upload`, fields: {}, expiresAt }, expiresAt } } }));
  await page.route("**/format-upload", route => route.fulfill({ status: 204, body: "" }));
  await page.route("**/api/images/submit", route => route.fulfill({ json: { data: { jobId, state: "queued" } } }));
  await page.route("**/api/images/render", route => route.fulfill({ json: { data: { renderId: "format-render", state: "ready" } } }));
  await page.route("**/api/images/status**", route => route.fulfill({ json: { data: { jobId, state: "ready", action, previewAvailable: true, previewDimensions: { width: 240, height: 160 }, hdDimensions: { width: 240, height: 160 }, expiresAt, errorCode: null, render: { renderId: "format-render", state: "ready", errorCode: null } } } }));
  await page.route("**/api/images/download", route => route.fulfill({ json: { data: { downloadUrl: `${origin}/format-ai.png`, sourceUrl: `${origin}/format-ai.png`, maskUrl: `${origin}/format-ai.png`, dimensions: { width: 240, height: 160 }, expiresAt } } }));
  await page.route("**/format-ai.png", route => route.fulfill({ contentType: "image/png", body: file.buffer }));
}
async function checkTool(page: Page, tool: ToolDefinition, format: Format, origin: string) {
  const file = tool.operation === "gemini-watermark"
    ? { name: `watermarked.${extension(format)}`, mimeType: `image/${format}`, buffer: await sharp("tests/fixtures/gemini/original.png").toFormat(format, { quality: 100 }).toBuffer() }
    : await fixture(format);
  const operation = tool.operation;
  if (operation === "utility") {
    if (!tool.utilityId) throw new Error(`${tool.slug}: utility operation has no utilityId.`);
    await checkUtilityContract(page, tool.utilityId, format);
    return;
  }
  if (["editor", "crop", "adjustment", "filter", "compression", "resize", "transform"].includes(operation)) {
    await openImage(page, tool.slug, file);
    if (operation === "compression" && !tool.focus?.compressionTargetKb) await page.locator("#compression-target-kb").fill("5");
    if (operation === "resize" && !tool.focus?.resizeDimensions && !tool.focus?.squareOutput) await page.locator("#resize-width").fill("120");
    if (operation === "transform") await page.locator(tool.focus?.transformMode === "flip" ? "[data-transform-action=flip-horizontal]" : "[data-transform-action=rotate-right]").click();
    if (operation === "editor") await page.getByRole("button", { name: "Download (E)", exact: true }).click();
    if (tool.focus?.continueAfterCrop) await page.getByRole("button", { name: "Crop image", exact: true }).click();
    await page.getByRole("button", { name: /^(Crop image|Compress image|Resize image|Resize to|Make image square|Create result|Rotate image|Flip image)/ }).last().click();
    const output = await downloadImage(page);
    expect(output.metadata.format).toBe(format);
    expect(output.filename).toMatch(new RegExp(`\\.${extension(format)}$`));
    return;
  }
  if (operation === "portrait-ai") await mockAi(page, origin, tool.portraitAiAction ?? "remove-background");
  await page.goto(`/${tool.slug}`);
  const component = operation === "gemini-watermark" ? "GeminiWatermarkRemover"
    : operation === "redaction" ? "ImageRedactor"
      : operation === "metadata" ? "MetadataRemover"
        : operation === "metadata-viewer" ? "ExifViewer"
          : operation === "passport" ? "PassportPhotoMaker"
          : tool.conversion?.inputFormat === "heic" ? "HeicConverter"
            : operation === "conversion" ? "FormatConverter"
              : operation === "transform" ? "TransformTool"
                : operation === "portrait-ai" ? "PortraitAIImageTool"
                  : "UtilityWorkspace";
  await waitForIsland(page, component);
  await page.locator('input[type="file"]').first().setInputFiles(file);
  if (operation === "metadata") {
    await page.getByRole("button", { name: /^(Remove metadata|Prepare a clean copy)$/ }).click();
    await downloaded(page, page.getByRole("link", { name: "Download clean photo" }), format);
  } else if (operation === "metadata-viewer") {
    // Read-only viewer: it reports what it finds and never offers an edited copy.
    await expect(page.getByRole("heading", { name: /^(Photo details found|No metadata found in this photo)$/ })).toBeVisible();
    await expect(page.getByRole("link", { name: "Download clean photo" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^(Remove metadata|Prepare a clean copy)$/ })).toHaveCount(0);
  } else if (operation === "redaction") {
    const canvas = page.getByLabel("Image to redact", { exact: true });
    await canvas.focus(); await canvas.press("Enter"); await canvas.press("ArrowRight"); await canvas.press("ArrowDown"); await canvas.press("Enter");
    await page.getByRole("button", { name: "Prepare download", exact: true }).click();
    await downloaded(page, page.getByRole("link", { name: "Download redacted image" }), format);
  } else if (operation === "gemini-watermark") {
    await page.getByRole("button", { name: "Remove visible mark", exact: true }).click();
    await downloaded(page, page.getByRole("link", { name: "Download image", exact: true }), format);
  } else if (operation === "portrait-ai") {
    if (tool.portraitBackgroundMode === "image") await page.locator('input[aria-label="Choose a JPG, PNG, or WebP background photo"]').setInputFiles(await fixture("png"));
    await page.getByRole("button", { name: "Proceed", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Image ready", exact: true })).toBeVisible();
    const transparent = tool.portraitAiAction !== "blur-background" && (!tool.portraitBackgroundMode || tool.portraitBackgroundMode === "transparent");
    const expected = transparent && format === "jpeg" ? "png" : format;
    await downloaded(page, page.getByRole("button", { name: /Download preview/ }), expected);
    await downloaded(page, page.getByRole("button", { name: /Download HD/ }), expected);
  } else if (operation === "passport") {
    await expect(page.getByTestId("passport-summary")).toContainText("413 × 531 px");
    await downloaded(page, page.getByRole("button", { name: "Download single photo", exact: true }), "jpeg");
  } else throw new Error(`New tool operation ${operation} needs an explicit format-contract runner; do not skip it.`);
}

async function checkUtilityContract(page: Page, id: NonNullable<ToolDefinition["utilityId"]>, format: Format) {
  const file = await fixture(format);
  const open = async () => {
    await page.goto(`/${id}`);
    await page.locator('astro-island[component-url*="UtilityWorkspace"]:not([ssr])').waitFor();
  };
  const continueToSettings = async () => {
    const next = page.getByRole("button", { name: /Continue to (settings|design)/ });
    if (await next.isVisible()) await next.click();
  };
  const create = async () => {
    await continueToSettings();
    await page.getByRole("button", { name: "Create result", exact: true }).click();
    await expect(page.getByRole("heading", { name: /^(Image|Results|PDF|Files|Output) ready$/ })).toBeVisible({ timeout: 30_000 });
  };

  if (["bulk-crop", "bulk-watermark"].includes(id)) {
    await recordDownloadBlobMime(page);
    await page.goto(`/${id}`);
    await waitForIsland(page, "BatchProcessor");
    const task = id === "bulk-crop" ? "crop" : "watermark";
    const input = page.locator(`input[aria-label="Choose images to ${task}"]`);
    await input.setInputFiles([file, { ...file, name: `second.${extension(format)}` }]);
    await expect(page.getByRole("button", { name: `${task === "crop" ? "Crop" : "Watermark"} 2 images`, exact: true })).toBeEnabled({ timeout: 15_000 });
    const startName = `${task === "crop" ? "Crop" : "Watermark"} 2 images`;
    await page.getByRole("button", { name: startName, exact: true }).click();
    const results = page.locator('section[aria-labelledby="batch-results-heading"]');
    await expect(results.getByText("2 ready · 0 failed", { exact: true })).toBeVisible({ timeout: 30_000 });
    const individual = results.getByRole("button", { name: "Download", exact: true }).first();
    const pending = page.waitForEvent("download");
    await individual.click();
    const download = await pending;
    expect(await download.failure()).toBeNull();
    const bytes = await readFile((await download.path())!);
    expectImageSignature(bytes, format);
    expect((await sharp(bytes).metadata()).format).toBe(format);
    expect(download.suggestedFilename()).toMatch(new RegExp(`\\.${extension(format)}$`));
    const mime = await recordedDownloadMime(page, download.suggestedFilename());
    expect(mime).toBe(`image/${format}`);
    const zipPending = page.waitForEvent("download");
    await results.getByRole("button", { name: "Download ZIP (2 images)", exact: true }).click();
    const zipDownload = await zipPending;
    const entries = Object.entries(unzipSync(await readFile((await zipDownload.path())!)));
    expect(entries).toHaveLength(2);
    for (const [name, bytes] of entries) {
      expect(name).toMatch(new RegExp(`\\.${extension(format)}$`));
      expectImageSignature(Buffer.from(bytes), format);
      expect((await sharp(Buffer.from(bytes)).metadata()).format).toBe(format);
    }
    return;
  }

  if (["blur-face", "resize-pixels-kb", "signature-resizer", "resize-cm-mm", "circle-crop", "photo-collage", "combine-images", "watermark-image"].includes(id)) {
    await open();
    if (id === "combine-images") {
      await page.locator('input[aria-label="Choose two images to combine"]').setInputFiles([file, { ...file, name: `second.${extension(format)}` }]);
    } else if (id === "photo-collage") {
      await page.locator('input[aria-label="Choose images"]').setInputFiles([file, { ...file, name: `second.${extension(format)}` }]);
    } else await page.locator('input[type="file"]').first().setInputFiles(file);
    await continueToSettings();
    if (id === "resize-pixels-kb") {
      await page.getByText("Custom dimensions and file size", { exact: true }).click();
      await page.getByLabel("Width (pixels)").fill("64");
      await page.getByLabel("Height (pixels)").fill("48");
      await page.getByLabel("Maximum size (KB)").fill("500");
    }
    if (id === "signature-resizer") {
      await page.getByText("Enter another size", { exact: true }).click();
      await page.getByLabel("Maximum file size (KB)").fill("500");
    }
    if (id === "resize-cm-mm") {
      await page.getByText("Custom print size", { exact: true }).click();
      await page.getByLabel("DPI", { exact: true }).fill("100");
      await page.getByLabel("Width", { exact: true }).fill("5");
      await page.getByLabel("Height", { exact: true }).fill("2.5");
    }
    if (id === "watermark-image") await page.getByLabel("Watermark text").fill("SafeImageTools");
    if (id === "photo-collage" && format !== "jpeg") await page.getByRole("button", { name: "Transparent", exact: true }).click();
    if (id === "signature-resizer" && format === "webp") {
      const canEncode = await page.evaluate(() => document.createElement("canvas").toDataURL("image/webp").startsWith("data:image/webp"));
      if (!canEncode) {
        await page.getByRole("button", { name: "Create result", exact: true }).click();
        await expect(page.getByRole("alert")).toContainText(/cannot encode WEBP/i);
        await expect(page.locator("a[download]")).toHaveCount(0);
        return;
      }
      if (page.context().browser()?.browserType().name() === "firefox") {
        await create();
        const direct = page.getByRole("link", { name: "Download image", exact: true });
        const original = await direct.evaluate(async (link: HTMLAnchorElement) => Array.from(new Uint8Array(await (await fetch(link.href)).arrayBuffer())));
        const [zip] = await Promise.all([page.waitForEvent("download"), page.locator('a[download="signature.zip"]').click()]);
        const files = unzipSync(await readFile(await zip.path()));
        expect(Object.keys(files)).toEqual(["signature.webp"]);
        const contents = files["signature.webp"]!;
        expect(Array.from(contents)).toEqual(original);
        expect(contents.byteLength).toBeLessThanOrEqual(500_000);
        expect(await sharp(contents).metadata()).toMatchObject({format:"webp",width:240,height:160});
        return;
      }
    }
    await create();
    const expected = id === "circle-crop" && format === "jpeg" ? "png" : format;
    const bytes = await downloaded(page, page.getByRole("link", { name: /^(Download|Download image|Download PDF|Download ZIP|Download file)$/ }).first(), expected);
    const metadata = await sharp(bytes).metadata();
    if (id === "resize-pixels-kb") expect([metadata.width, metadata.height]).toEqual([64, 48]);
    if (id === "signature-resizer") expect([metadata.width, metadata.height]).toEqual([240, 160]);
    if (id === "resize-cm-mm") expect([metadata.width, metadata.height]).toEqual([197, 98]);
    if (id === "circle-crop") {
      const pixels = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      expect(pixels.data[3]).toBe(0);
      expect(pixels.data[((80 * pixels.info.width + 80) * 4) + 3]).toBeGreaterThan(0);
    }
    if (id === "photo-collage") {
      expect([metadata.width, metadata.height]).toEqual([836, 424]);
      const pixels = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      if (format === "jpeg") expect(pixels.data[3]).toBe(255);
      else expect(pixels.data[3]).toBe(0);
      await expect(page.getByRole("status").filter({ hasText: format === "jpeg" ? /JPG.*selected solid background/i : /transparent canvas areas remain transparent/i }))
        .toContainText(format === "jpeg" ? /JPG.*selected solid background/i : /transparent canvas areas remain transparent/i);
    }
    if (id === "blur-face") expect([metadata.width, metadata.height]).toEqual([240, 160]);
    if (id === "watermark-image") expect([metadata.width, metadata.height]).toEqual([240, 160]);
    if (id === "blur-face" && format !== "jpeg") {
      const pixels = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      expect(pixels.data[3], `${format} alpha in an untouched corner`).toBeGreaterThan(80);
      expect(pixels.data[3], `${format} alpha in an untouched corner`).toBeLessThan(180);
    }
    if (id === "blur-face") {
      const notice = format === "jpeg" ? /keeps the original JPG format/i : new RegExp(`${format.toUpperCase()} output keeps transparency`);
      await expect(page.getByRole("status").filter({ hasText: notice })).toContainText(notice);
    }
    return;
  }

  await open();
  switch (id) {
    case "image-to-avif": {
      await page.locator('input[type="file"]').first().setInputFiles(file);
      const next = page.getByRole("button", { name: "Continue to settings", exact: true });
      if (await next.isVisible()) await next.click();
      await page.getByRole("button", { name: "Create result", exact: true }).click();
      const result = page.getByRole("heading", { name: /^(Image|Results|PDF|Files|Output) ready$/ });
      const error = page.getByRole("alert");
      const outcome = await Promise.race([result.waitFor({ timeout: 30_000 }).then(() => "ready"), error.waitFor({ timeout: 30_000 }).then(() => "error")]);
      if (outcome === "error") { await expect(error).toContainText(/cannot encode AVIF/i); return; }
      const link = page.getByRole("link", { name: /^(Download|Download image|Download PDF|Download ZIP|Download file)$/ }).first();
      const href = await link.getAttribute("href");
      const mime = href ? await page.evaluate(async (url) => (await fetch(url)).headers.get("content-type"), href) : null;
      expect(mime).toBe("image/avif");
      const pending = page.waitForEvent("download"); await link.click();
      const download = await pending; const bytes = await readFile((await download.path())!);
      expect(download.suggestedFilename()).toMatch(/\.avif$/);
      expect((await sharp(bytes).metadata()).format).toBe("heif");
      return;
    }
    case "image-to-pdf": {
      await page.locator('input[type="file"]').first().setInputFiles([file, { ...file, name: `second.${extension(format)}` }]);
      await create();
      const link = page.getByRole("link", { name: /^(Download|Download image|Download PDF|Download ZIP|Download file)$/ }).first();
      const href = await link.getAttribute("href");
      expect(href).toMatch(/^blob:/);
      expect(await page.evaluate(async (url) => (await fetch(url)).headers.get("content-type"), href!)).toBe("application/pdf");
      const pending = page.waitForEvent("download"); await link.click();
      const download = await pending; const pdf = await PDFDocument.load(await readFile((await download.path())!));
      expect(pdf.getPageCount()).toBe(2);
      return;
    }
    case "pdf-to-image": {
      const sourcePdf = await PDFDocument.create(); sourcePdf.addPage([200, 100]);
      const pdf = Buffer.from(await sourcePdf.save());
      await page.locator('input[type="file"]').first().setInputFiles({ name: "two-pages.pdf", mimeType: "application/pdf", buffer: pdf });
      await continueToSettings();
      await page.getByLabel("Image format").selectOption("png");
      await create();
      await expect(page.getByRole("link", { name: /^(Download|Download image|Download PDF|Download ZIP|Download file)$/ })).toHaveCount(1);
      await downloaded(page, page.getByRole("link", { name: /^(Download|Download image|Download PDF|Download ZIP|Download file)$/ }).first(), "png");
      return;
    }
    case "favicon-generator": {
      await page.locator('input[type="file"]').first().setInputFiles(file); await create();
      const link = page.getByRole("link", { name: /^(Download|Download image|Download PDF|Download ZIP|Download file)$/ }).first();
      const href = await link.getAttribute("href");
      expect(href).toMatch(/^blob:/);
      expect(await page.evaluate(async (url) => (await fetch(url)).headers.get("content-type"), href!)).toBe("application/zip");
      const pending = page.waitForEvent("download"); await link.click(); const download = await pending;
      const members = unzipSync(await readFile((await download.path())!));
      expect(Object.keys(members)).toContain("favicon-16x16.png");
      expect(Object.keys(members)).toContain("favicon.ico");
      expect(Buffer.from(members["favicon-16x16.png"]).subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
      expect(Buffer.from(members["favicon.ico"]).subarray(0, 4)).toEqual(Buffer.from([0, 0, 1, 0]));
      return;
    }
    case "og-image-generator": {
      await continueToSettings();
      await page.getByLabel("Title").fill("Safe image preview"); await create();
      const bytes = await downloaded(page, page.getByRole("link", { name: /^(Download|Download image|Download PDF|Download ZIP|Download file)$/ }).first(), "png");
      const metadata = await sharp(bytes).metadata();
      expect([metadata.width, metadata.height]).toEqual([1200, 630]);
      return;
    }
    case "image-to-base64": {
      await page.locator('input[type="file"]').first().setInputFiles(file); await create();
      const text = await page.getByLabel("Generated Base64 data URI").inputValue();
      expect(text).toBe(`data:image/${format};base64,${file.buffer.toString("base64")}`);
      return;
    }
    case "gif-maker": {
      const red = await sharp({ create: { width: 60, height: 40, channels: 3, background: "#e32636" } }).png().toBuffer();
      await page.locator('input[type="file"]').first().setInputFiles([file, { name: "red.png", mimeType: "image/png", buffer: red }]);
      await continueToSettings();
      await page.getByLabel("Playback").selectOption("once"); await create();
      const link = page.getByRole("link", { name: /^(Download|Download image|Download PDF|Download ZIP|Download file)$/ }).first();
      const href = await link.getAttribute("href");
      expect(await page.evaluate(async (url) => (await fetch(url)).headers.get("content-type"), href!)).toBe("image/gif");
      const pending = page.waitForEvent("download"); await link.click(); const download = await pending;
      const bytes = await readFile((await download.path())!);
      const decoded = await sharp(bytes, { animated: true }).metadata();
      expect([decoded.format, decoded.pages]).toEqual(["gif", 2]);
      expect(readGifLoopCount(bytes)).toBeNull();
      return;
    }
    case "video-to-gif": {
      await page.locator('input[type="file"]').first().setInputFiles({ name: "short-clip.webm", mimeType: "video/webm", buffer: await readFile("tests/fixtures/utilities-short.webm") });
      await continueToSettings();
      await page.getByLabel("Start (seconds)").fill("0"); await page.getByLabel("End (seconds)").fill("0.5");
      await page.getByLabel("Frames per second").selectOption("4"); await create();
      const bytes = await downloadFirstUtilityBytes(page);
      expect((await sharp(bytes, { animated: true }).metadata()).format).toBe("gif");
      return;
    }
    case "compress-gif": {
      const gif = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");
      await page.locator('input[type="file"]').first().setInputFiles({ name: "pixel.gif", mimeType: "image/gif", buffer: gif }); await create();
      const bytes = await downloadFirstUtilityBytes(page);
      expect((await sharp(bytes, { animated: true }).metadata()).format).toBe("gif");
      return;
    }
    case "jpg-to-pdf": {
      const jpgFile = await fixture("jpeg");
      await page.locator('input[type="file"]').first().setInputFiles([jpgFile, { ...jpgFile, name: "second.jpg", mimeType: "image/jpeg" }]);
      await create();
      const link = page.getByRole("link", { name: /^(Download|Download image|Download PDF|Download ZIP|Download file)$/ }).first();
      const href = await link.getAttribute("href");
      expect(href).toMatch(/^blob:/);
      expect(await page.evaluate(async (url) => (await fetch(url)).headers.get("content-type"), href!)).toBe("application/pdf");
      const pending = page.waitForEvent("download"); await link.click();
      const download = await pending; const pdf = await PDFDocument.load(await readFile((await download.path())!));
      expect(pdf.getPageCount()).toBe(2);
      return;
    }
    case "png-to-pdf": {
      const pngFile = await fixture("png");
      await page.locator('input[type="file"]').first().setInputFiles([pngFile, { ...pngFile, name: "second.png", mimeType: "image/png" }]);
      await create();
      const link = page.getByRole("link", { name: /^(Download|Download image|Download PDF|Download ZIP|Download file)$/ }).first();
      const href = await link.getAttribute("href");
      expect(href).toMatch(/^blob:/);
      expect(await page.evaluate(async (url) => (await fetch(url)).headers.get("content-type"), href!)).toBe("application/pdf");
      const pending = page.waitForEvent("download"); await link.click();
      const download = await pending; const pdf = await PDFDocument.load(await readFile((await download.path())!));
      expect(pdf.getPageCount()).toBe(2);
      return;
    }
    case "pdf-to-jpg": {
      const sourcePdf = await PDFDocument.create(); sourcePdf.addPage([200, 100]); sourcePdf.addPage([150, 150]);
      const pdf = Buffer.from(await sourcePdf.save());
      await page.locator('input[type="file"]').first().setInputFiles({ name: "two-pages.pdf", mimeType: "application/pdf", buffer: pdf });
      await continueToSettings();
      await create();
      await expect(page.getByRole("link", { name: /^(Download|Download image|Download PDF|Download ZIP|Download file)$/ })).toHaveCount(2);
      await downloaded(page, page.getByRole("link", { name: /^(Download|Download image|Download PDF|Download ZIP|Download file)$/ }).first(), "jpeg");
      return;
    }
    case "pdf-to-png": {
      const sourcePdf = await PDFDocument.create(); sourcePdf.addPage([200, 100]); sourcePdf.addPage([150, 150]);
      const pdf = Buffer.from(await sourcePdf.save());
      await page.locator('input[type="file"]').first().setInputFiles({ name: "two-pages.pdf", mimeType: "application/pdf", buffer: pdf });
      await continueToSettings();
      await create();
      await expect(page.getByRole("link", { name: /^(Download|Download image|Download PDF|Download ZIP|Download file)$/ })).toHaveCount(2);
      await downloaded(page, page.getByRole("link", { name: /^(Download|Download image|Download PDF|Download ZIP|Download file)$/ }).first(), "png");
      return;
    }
    default:
      throw new Error(`${id}: utility operation has no explicit format-contract runner.`);
  }
}

for (const format of formats) test(`photo collage: mixed JPG and PNG can explicitly export ${format.toUpperCase()}`, async ({ page }) => {
  await page.goto("/photo-collage");
  await page.locator('astro-island[component-url*="UtilityWorkspace"]:not([ssr])').waitFor();
  const png = await fixture("png");
  const jpeg = await fixture("jpeg");
  await page.locator('input[aria-label="Choose images"]').setInputFiles([png, jpeg]);
  const create = page.getByRole("button", { name: "Create result", exact: true });
  await expect(create).toBeDisabled();
  const mixedFormatNotice = /different formats.*choose JPG, PNG, or WebP/i;
  await expect(page.getByRole("status").filter({ hasText: mixedFormatNotice })).toContainText(mixedFormatNotice);
  await page.getByLabel("Output format").selectOption(format);
  if (format === "jpeg") {
    await page.getByLabel("JPG background color").fill("#e02030");
  } else {
    await page.getByRole("button", { name: "Transparent", exact: true }).click();
  }
  await expect(create).toBeEnabled();
  await create.click();
  await expect(page.getByRole("heading", { name: /^(Image|Results|PDF|Files|Output) ready$/ })).toBeVisible({ timeout: 30_000 });
  const bytes = await downloaded(page, page.getByRole("link", { name: /^(Download|Download image|Download PDF|Download ZIP|Download file)$/ }).first(), format);
  const pixels = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  if (format === "jpeg") {
    expect(pixels.data[0]).toBeGreaterThan(180);
    expect(pixels.data[1]).toBeLessThan(70);
    expect(pixels.data[2]).toBeLessThan(70);
    const backgroundNotice = /selected solid background/i;
    await expect(page.getByRole("status").filter({ hasText: backgroundNotice })).toContainText(backgroundNotice);
  } else {
    expect(pixels.data[3]).toBe(0);
    const transparencyNotice = /transparent canvas areas remain transparent/i;
    await expect(page.getByRole("status").filter({ hasText: transparencyNotice })).toContainText(transparencyNotice);
  }
});

async function downloadFirstUtilityBytes(page: Page) {
  const link = page.getByRole("link", { name: /^(Download|Download image|Download PDF|Download ZIP|Download file)$/ }).first();
  const pending = page.waitForEvent("download"); await link.click(); const download = await pending;
  expect(await download.failure()).toBeNull();
  return readFile((await download.path())!);
}

function readGifLoopCount(bytes: Buffer): number | null {
  for (let offset = 0; offset + 19 < bytes.length; offset += 1) {
    if (bytes[offset] === 0x21 && bytes[offset + 1] === 0xff && bytes.toString("ascii", offset + 3, offset + 14) === "NETSCAPE2.0") {
      return bytes[offset + 16] | (bytes[offset + 17] << 8);
    }
  }
  return null;
}

async function recordDownloadBlobMime(page: Page) {
  await page.addInitScript(() => {
    const types = new Map<string, string>();
    const records: Array<{ filename: string; mime: string | null }> = [];
    Object.defineProperty(window, "__formatDownloadRecords", { configurable: false, value: records });
    const originalCreate = URL.createObjectURL.bind(URL);
    URL.createObjectURL = (object: Blob | MediaSource) => {
      const url = originalCreate(object);
      if (object instanceof Blob) types.set(url, object.type);
      return url;
    };
    const click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (this.download) records.push({ filename: this.download, mime: types.get(this.href) ?? null });
      return click.call(this);
    };
  });
}

async function recordedDownloadMime(page: Page, filename: string) {
  return page.evaluate((name) => {
    const records = (window as unknown as { __formatDownloadRecords?: Array<{ filename: string; mime: string | null }> }).__formatDownloadRecords;
    return records?.filter((record) => record.filename === name).at(-1)?.mime ?? null;
  }, filename);
}

// Derived from the complete catalogue: new tools automatically receive all three input cases.
const utilitySourceFormats = new Set([
  "bulk-crop", "bulk-watermark", "watermark-image", "blur-face", "resize-pixels-kb", "signature-resizer",
  "combine-images", "resize-cm-mm", "circle-crop", "photo-collage", "image-to-avif",
  "image-to-pdf", "image-to-base64",
]);
// GTA makers have dedicated export coverage in gta-6-tools.spec.ts and gaming-tools.spec.ts;
// their bespoke composers do not follow the generic editor/utility format contract.
for (const tool of getCatalogueToolDefinitions().filter(tool => tool.operation !== "conversion" && tool.operation !== "ai-detector" && !`${tool.operation}`.startsWith("gta-"))) {
  const toolFormats = tool.operation === "utility" && !utilitySourceFormats.has(tool.utilityId ?? "") ? ["png" as const] : formats;
  for (const format of toolFormats) test(`${tool.slug}: ${format} download contract`, async ({ page, baseURL }) => {
    await checkTool(page, tool, format, baseURL!);
  });
}
for (const tool of getCatalogueToolDefinitions().filter(tool => tool.operation === "conversion")) {
  const inputs = tool.conversion?.inputFormat ? [tool.conversion.inputFormat] : formats;
  for (const input of inputs) test(`${tool.slug}: explicit ${input} conversion`, async ({ page }) => {
    await page.goto(`/${tool.slug}`);
    await page.locator('astro-island:not([ssr]):not([component-url*="NavAccount"])').first().waitFor();
    if (input === "heic") {
      await page.locator('input[type="file"]').first().setInputFiles("tests/fixtures/heic/iphone.heic");
      await downloaded(page, page.getByRole("link", { name: "Download JPG", exact: true }), "jpeg");
      return;
    }
    await page.locator('input[type="file"]').first().setInputFiles(await fixture(input));
    const expected = tool.conversion?.outputFormat ?? (input === "jpeg" ? "png" : "jpeg");
    if (!tool.conversion?.outputFormat) await page.locator('select[id$="-output-format"]').selectOption(expected);
    await page.getByRole("button", { name: /^Convert to/ }).click();
    await downloaded(page, page.getByRole("link", { name: /^Download/ }), expected);
  });
}
for (const tool of bulkTools.filter(tool => tool.slug !== "bulk-crop" && tool.slug !== "bulk-watermark")) {
  for (const format of formats) test(`${tool.slug}: bulk ${format} individual and ZIP contract`, async ({ page, baseURL }) => {
    const ai = tool.slug === "bulk-background-remover";
    if (ai) await mockAi(page, baseURL!, "remove-background");
    await page.goto(`/${tool.slug}`);
    await waitForIsland(page, ai ? "BulkBackgroundRemover" : "BatchProcessor");
    await page.locator('input[type="file"]').first().setInputFiles(await fixture(format));
    if (tool.slug === "batch-resize") { await page.getByLabel("Maximum width").fill("120"); await page.getByLabel("Maximum height").fill("120"); }
    if (tool.slug === "batch-convert") await page.getByLabel("Convert all selected images to").selectOption(format === "png" ? "jpeg" : "png");
    await page.getByRole("button", { name: ai ? /^Process/ : /^(Resize|Compress|Convert) 1 image$/ }).click();
    const expected = ai && format === "jpeg" ? "png" : tool.slug === "batch-convert" ? format === "png" ? "jpeg" : "png" : format;
    const results = ai ? page : page.locator('section[aria-labelledby="batch-results-heading"]');
    await downloaded(page, results.getByRole("button", { name: ai ? "Download preview" : "Download", exact: true }).first(), expected);
    if (ai) await downloaded(page, page.getByRole("button", { name: /Download HD/ }), expected);
    const pending = page.waitForEvent("download");
    await results.getByRole("button", { name: ai ? "Download previews as ZIP" : /^Download ZIP/ }).click();
    const zip = await pending;
    const entries = Object.entries(unzipSync(await readFile((await zip.path())!)));
    expect(entries).toHaveLength(1);
    for (const [name, bytes] of entries) { expect(name).toMatch(new RegExp(`\\.${extension(expected)}$`)); expect((await sharp(Buffer.from(bytes)).metadata()).format).toBe(expected); }
  });
}

for (const slug of ["background-remover", "blur-background"]) {
  for (const format of formats) test(`${slug}: restored ${format} job keeps its download format`, async ({ page, baseURL }) => {
    await mockAi(page, baseURL!, slug === "blur-background" ? "blur-background" : "remove-background");
    await page.goto(`/${slug}`);
    await page.locator('astro-island[component-url*="PortraitAIImageTool"]:not([ssr])').waitFor();
    await page.locator('input[aria-label="Choose a JPG, PNG, or WebP photo"]').setInputFiles(await fixture(format));
    await page.getByRole("button", { name: "Proceed", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Image ready", exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { name: "Image ready", exact: true })).toBeVisible();
    const expected = slug === "background-remover" && format === "jpeg" ? "png" : format;
    await downloaded(page, page.getByRole("button", { name: /Download preview/ }), expected);
    await downloaded(page, page.getByRole("button", { name: /Download HD/ }), expected);
  });
}
for (const task of ["resize", "compress"]) test(`bulk ${task}: mixed JPG, PNG and WebP keep separate formats in one ZIP`, async ({ page }) => {
  await page.goto(`/batch-${task}`);
  await waitForIsland(page, "BatchProcessor");
  await page.locator('input[type="file"]').first().setInputFiles(await Promise.all(formats.map(format => fixture(format))));
  if (task === "resize") { await page.getByLabel("Maximum width").fill("120"); await page.getByLabel("Maximum height").fill("120"); }
  else await page.getByLabel("Target size per image (KB)").fill("5");
  await page.getByRole("button", { name: task === "resize" ? "Resize 3 images" : "Compress 3 images", exact: true }).click();
  const results = page.locator('section[aria-labelledby="batch-results-heading"]');
  await expect(results.getByText("3 ready · 0 failed", { exact: true })).toBeVisible();
  const pending = page.waitForEvent("download");
  await results.getByRole("button", { name: "Download ZIP (3 images)", exact: true }).click();
  const zip = await pending;
  const entries = Object.entries(unzipSync(await readFile((await zip.path())!)));
  expect(entries).toHaveLength(3);
  const actual = [];
  for (const [name, bytes] of entries) {
    const format = (await sharp(Buffer.from(bytes)).metadata()).format as Format;
    expect(name).toMatch(new RegExp(`\\.${extension(format)}$`));
    actual.push(format);
  }
  expect(actual.sort()).toEqual([...formats].sort());
});
