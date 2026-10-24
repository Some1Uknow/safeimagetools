import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { unzipSync } from "fflate";
import type { Page, Locator } from "@playwright/test";
import { test, expect, fixture, openImage, downloadImage } from "./helpers";
import { getCatalogueToolDefinitions, type ToolDefinition } from "../../lib/tools";
import { bulkTools } from "../../lib/bulk-tools";

type Format = "jpeg" | "png" | "webp";
const formats: Format[] = ["jpeg", "png", "webp"];
const extension = (format: Format) => format === "jpeg" ? "jpg" : format;
async function downloaded(page: Page, action: Locator, expected: Format) {
  const pending = page.waitForEvent("download");
  await action.click();
  const download = await pending;
  expect(await download.failure()).toBeNull();
  const bytes = await readFile((await download.path())!);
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
  await page.locator('astro-island:not([ssr]):not([component-url*="NavAccount"])').first().waitFor();
  await page.locator('input[type="file"]').first().setInputFiles(file);
  if (operation === "metadata") {
    await page.getByRole("button", { name: /^(Remove metadata|Prepare a clean copy)$/ }).click();
    await downloaded(page, page.getByRole("link", { name: "Download clean photo" }), format);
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
  } else throw new Error(`New tool operation ${operation} needs an explicit format-contract runner; do not skip it.`);
}

// Derived from the complete catalogue: new tools automatically receive all three input cases.
for (const tool of getCatalogueToolDefinitions().filter(tool => tool.operation !== "conversion")) {
  for (const format of formats) test(`${tool.slug}: ${format} download contract`, async ({ page, baseURL }) => {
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
for (const tool of bulkTools) {
  for (const format of formats) test(`${tool.slug}: bulk ${format} individual and ZIP contract`, async ({ page, baseURL }) => {
    const ai = tool.slug === "bulk-background-remover";
    if (ai) await mockAi(page, baseURL!, "remove-background");
    await page.goto(`/${tool.slug}`);
    await page.locator('astro-island:not([ssr]):not([component-url*="NavAccount"])').first().waitFor();
    if (tool.slug === "batch-resize") { await page.getByLabel("Maximum width").fill("120"); await page.getByLabel("Maximum height").fill("120"); }
    if (tool.slug === "batch-convert") await page.getByLabel("Convert all selected images to").selectOption(format === "png" ? "jpeg" : "png");
    await page.locator('input[type="file"]').first().setInputFiles(await fixture(format));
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
  if (task === "resize") { await page.getByLabel("Maximum width").fill("120"); await page.getByLabel("Maximum height").fill("120"); }
  else await page.getByLabel("Target size per image (KB)").fill("5");
  await page.locator('input[type="file"]').first().setInputFiles(await Promise.all(formats.map(format => fixture(format))));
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
