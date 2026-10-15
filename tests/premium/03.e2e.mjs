import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { chromium } from "@playwright/test";
import sharp from "sharp";
import { previewDimensions } from "../../api/_lib/image-config.ts";
import {
  createVerifiedTestUser,
  grantTestPremium,
  prepareImagePremiumTest,
} from "../support/image-premium-test.mjs";

const fixturesDirectory = "reports/background-quality-2026-10-10/fixtures";
const evidenceDirectory = "specs/premium/evidence/03-fixtures";
const fixtures = [
  "01-clear-portrait.jpg",
  "02-curly-hair-portrait.jpg",
  "03-dog.jpg",
  "04-shoe.jpg",
  "06-bicycle.jpg",
  "07-glass.jpg",
  "08-product-flatlay.jpg",
  "09-group.jpg",
  "10-busy-scene.jpg",
  "11-cats.jpg",
];

function cookieRows(cookie) {
  return cookie.split(/;\s*/).filter(Boolean).map((pair) => {
    const separator = pair.indexOf("=");
    return {
      name: pair.slice(0, separator),
      value: pair.slice(separator + 1),
      domain: "127.0.0.1",
      path: "/",
      httpOnly: true,
      secure: false,
      sameSite: "Lax",
    };
  });
}

async function outputBytes(page) {
  await page.locator("#download").waitFor({ state: "visible" });
  const encoded = await page.locator("#download").evaluate(async (link) => {
    const response = await fetch(link.href);
    if (!response.ok) throw new Error(`download blob returned ${response.status}`);
    const bytes = new Uint8Array(await response.arrayBuffer());
    let binary = "";
    for (let offset = 0; offset < bytes.length; offset += 32_768) {
      binary += String.fromCharCode(...bytes.subarray(offset, Math.min(bytes.length, offset + 32_768)));
    }
    return btoa(binary);
  });
  return Buffer.from(encoded, "base64");
}

async function waitForJob(page, fixture) {
  await page.waitForFunction(() => ["ready", "failed"].includes(document.querySelector("#job")?.dataset.state), null, { timeout: 90_000 });
  const state = await page.locator("#job").getAttribute("data-state");
  const status = await page.locator("#status").innerText();
  assert.equal(state, "ready", `${fixture}: ${status}`);
}

async function inspectPng(bytes, expectedDimensions) {
  const metadata = await sharp(bytes).metadata();
  assert.equal(metadata.format, "png", "browser download decodes as PNG");
  assert.equal(metadata.channels, 4, "background-removal download includes an alpha channel");
  const decoded = await sharp(bytes).raw().toBuffer({ resolveWithObject: true });
  assert.equal(metadata.width, expectedDimensions.width);
  assert.equal(metadata.height, expectedDimensions.height);
  let transparentPixels = 0;
  let visiblePixels = 0;
  for (let offset = 3; offset < decoded.data.length; offset += 4) {
    if (decoded.data[offset] === 0) transparentPixels += 1;
    if (decoded.data[offset] > 16) visiblePixels += 1;
  }
  const totalPixels = metadata.width * metadata.height;
  const visibleFraction = visiblePixels / totalPixels;
  assert.ok(visiblePixels > 0, "accepted output has visible subject pixels");
  assert.ok(visibleFraction < 0.999, "background-removal output retains transparent pixels");
  return {
    format: metadata.format,
    width: metadata.width,
    height: metadata.height,
    bytes: bytes.byteLength,
    transparentPixels,
    visiblePixels,
    visibleFraction: Number(visibleFraction.toFixed(4)),
  };
}

async function writeComparison(sourceBytes, candidateBytes, width, height, path) {
  const source = await sharp(sourceBytes).resize(width, height, { fit: "fill", kernel: sharp.kernel.lanczos3 }).png().toBuffer();
  const checker = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#f4f4ef"/><path fill="#d8d9d2" d="M0 0h20v20H0z M20 20h20v20h-20z"/></svg>`);
  const candidate = await sharp(checker).composite([{ input: candidateBytes }]).png().toBuffer();
  const divider = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="12" height="${height}"><rect width="100%" height="100%" fill="#66736b"/></svg>`);
  const comparison = await sharp({ create: { width: width * 2 + 12, height, channels: 3, background: "#ffffff" } })
    .composite([{ input: source, left: 0, top: 0 }, { input: divider, left: width, top: 0 }, { input: candidate, left: width + 12, top: 0 }])
    .png()
    .toBuffer();
  await writeFile(path, comparison);
}

const test = await prepareImagePremiumTest();
let browser;
const records = [];
let pageErrors = [];
try {
  browser = await chromium.launch({ headless: true });
  await mkdir(evidenceDirectory, { recursive: true });
  const users = [];
  for (const label of ["quality-a", "quality-b", "quality-blur"]) {
    const user = await createVerifiedTestUser({ baseURL: test.baseURL, runtime: test.runtime, label });
    await grantTestPremium(test.pool, user.id);
    users.push(user);
  }
  const context = await browser.newContext({ viewport: { width: 1365, height: 1000 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on("pageerror", (error) => pageErrors.push(error.message));
  const modelRequests = [];
  page.on("request", (request) => {
    if (/onnx|\.wasm(?:\?|$)|\/models\//i.test(request.url())) modelRequests.push(request.url());
  });
  await page.goto(`${test.baseURL}/__test/image-review.html`);

  for (const [index, fixture] of fixtures.entries()) {
    const ownerIndex = Math.floor(index / 5);
    if (index === 0 || index === 5) {
      await context.clearCookies();
      await context.addCookies(cookieRows(users[ownerIndex].cookie));
    }
    console.log(`Processing ${fixture}`);
    const fixturePath = join(fixturesDirectory, fixture);
    const source = await readFile(fixturePath);
    const sourceMetadata = await sharp(source).metadata();
    const expected = previewDimensions(sourceMetadata.width, sourceMetadata.height);
    const startedAt = performance.now();
    await page.locator("#file").setInputFiles(fixturePath);
    await page.locator('button[data-action="remove-background"]').click();
    await waitForJob(page, fixture);
    const elapsedMs = Math.round(performance.now() - startedAt);
    const jobId = await page.locator("#job").getAttribute("data-job-id");
    assert.ok(jobId, `${fixture}: harness recorded a job ID`);
    const renderedBytes = await outputBytes(page);
    await writeFile(join(evidenceDirectory, `${basename(fixture, ".jpg")}-preview.png`), renderedBytes);
    const output = await inspectPng(renderedBytes, expected);
    const shortName = basename(fixture, ".jpg");
    const outputPath = join(evidenceDirectory, `${shortName}-preview.png`);
    const screenshotPath = join(evidenceDirectory, `${shortName}-browser.png`);
    const manualReview = ["02-curly-hair-portrait", "03-dog", "07-glass", "09-group", "04-shoe"].includes(shortName);
    const comparisonPath = join(evidenceDirectory, `${shortName}-comparison.png`);
    await writeComparison(source, renderedBytes, expected.width, expected.height, comparisonPath);
    if (manualReview) {
      await page.screenshot({ path: screenshotPath, fullPage: true });
    }
    const state = await page.locator("#job").evaluate((node) => ({
      state: node.dataset.state,
      width: Number(node.dataset.outputWidth),
      height: Number(node.dataset.outputHeight),
    }));
    assert.equal(state.state, "ready");
    assert.deepEqual({ width: state.width, height: state.height }, expected);
    records.push({
      fixture,
      action: "remove-background",
      state: state.state,
      inputBytes: source.byteLength,
      inputDimensions: { width: sourceMetadata.width, height: sourceMetadata.height },
      elapsedMs,
      output,
      outputPath,
      screenshotPath: manualReview ? screenshotPath : null,
      comparisonPath,
      jobId,
    });
  }

  const blurFixture = join(fixturesDirectory, "05-plant.jpg");
  await context.clearCookies();
  await context.addCookies(cookieRows(users[2].cookie));
  console.log("Processing blur-background smoke");
  await page.locator("#file").setInputFiles(blurFixture);
  await page.locator('button[data-action="blur-background"]').click();
  await waitForJob(page, "05-plant.jpg blur-background");
  const blurOutput = await outputBytes(page);
  const blurInput = await readFile(blurFixture);
  const blurMetadata = await sharp(blurInput).metadata();
  const blurDimensions = previewDimensions(blurMetadata.width, blurMetadata.height);
  const blurDecoded = await sharp(blurOutput).metadata();
  assert.equal(blurDecoded.format, "png");
  assert.deepEqual({ width: blurDecoded.width, height: blurDecoded.height }, blurDimensions);
  const blurScreenshotPath = join(evidenceDirectory, "05-plant-blur-browser.png");
  await page.screenshot({ path: blurScreenshotPath, fullPage: true });
  records.push({
    fixture: "05-plant.jpg",
    action: "blur-background",
    state: "ready",
    inputDimensions: { width: blurMetadata.width, height: blurMetadata.height },
    output: { format: blurDecoded.format, width: blurDecoded.width, height: blurDecoded.height, bytes: blurOutput.byteLength },
    screenshotPath: blurScreenshotPath,
  });

  await context.close();
  pageErrors = [...new Set(pageErrors)];
  assert.deepEqual(pageErrors, [], "review page produced no uncaught browser errors");
  assert.deepEqual(modelRequests, [], "the browser does not download or execute model files");
  await writeFile(join(evidenceDirectory, "results.json"), `${JSON.stringify({
    localVerdict: "pass",
    browser: "Playwright Chromium",
    model: test.imageProcessor.model,
    fixtures: records,
    pageErrors,
    modelRequests,
    note: "Screenshots and decoded outputs are derived from public repository fixtures. This is local model evidence, not a private-bucket or provider pass.",
  }, null, 2)}\n`);
  console.log(JSON.stringify({ localVerdict: "pass", fixtures: records.length, browser: "Playwright Chromium", evidence: evidenceDirectory }, null, 2));
} finally {
  if (browser) await browser.close();
  await test.close();
}
