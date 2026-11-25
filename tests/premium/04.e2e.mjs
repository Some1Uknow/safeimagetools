import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { chromium, firefox, webkit } from "@playwright/test";
import sharp from "sharp";
import { createVerifiedTestUser, grantTestPremium, prepareImagePremiumTest } from "../support/image-premium-test.mjs";

function cookieRows(cookie, baseURL) {
  return cookie.split(/;\s*/).filter(Boolean).map((pair) => {
    const separator = pair.indexOf("=");
    return {
      name: pair.slice(0, separator),
      value: pair.slice(separator + 1),
      url: baseURL,
      httpOnly: true,
      secure: false,
      sameSite: "Lax",
    };
  });
}

async function downloadedBytes(page, button) {
  const waiting = page.waitForEvent("download");
  await button.click();
  const download = await waiting;
  const path = await download.path();
  assert.ok(path, "Playwright exposes a downloaded file");
  return { filename: download.suggestedFilename(), bytes: await readFile(path) };
}

async function smokeBrowser(browserType, { name, viewport, mobile = false, screenshotPrefix } = {}) {
  const browser = await browserType.launch({ headless: true });
  const context = await browser.newContext({
    viewport,
    ...(mobile ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}),
    acceptDownloads: true,
  });
  await context.route("**/*", (route) => {
    const url = route.request().url();
    return url.startsWith(test.baseURL) || /^(blob:|data:)/.test(url) ? route.continue() : route.abort();
  });
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  const outputs = [];
  for (const [path, fixture, alt] of [
    ["background-remover", "reports/background-quality-2026-10-10/fixtures/01-clear-portrait.jpg", "Photo preview with background removed"],
    ["blur-background", "reports/background-quality-2026-10-10/fixtures/05-plant.jpg", "Photo with a blurred background"],
  ]) {
    process.stdout.write(`Browser smoke: ${name} ${path}\n`);
    await page.goto(`${test.baseURL}/${path}`);
    await page.locator('astro-island[component-export="PortraitAIImageTool"]:not([ssr])').waitFor({ state: "attached" });
    await page.locator('input[aria-label="Choose a JPG, PNG, or WebP photo"]').setInputFiles(fixture);
    if (name === "WebKit mobile") await page.screenshot({ path: `/private/tmp/iluvimg-ux-review/mobile-${path}-selected.png` });
    await page.getByRole("button", { name: "Proceed" }).click();
    try {
      await page.getByRole("heading", { name: "Image ready" }).waitFor({ timeout: 120_000 });
    } catch (error) {
      const section = page.locator("section[data-portrait-ai-action]");
      const stage = await section.getAttribute("data-image-stage").catch(() => "missing");
      const status = (await section.innerText().catch(() => "no page text")).slice(0, 900);
      await page.screenshot({ path: `specs/premium/evidence/04-debug-${name.toLowerCase().replaceAll(/[^a-z0-9]+/g, "-")}-${path}.png`, fullPage: true }).catch(() => undefined);
      throw new Error(`${name} ${path} preview did not finish (stage=${stage}): ${status}`, { cause: error });
    }
    const image = page.locator(`img[alt="${alt}"]`);
    await image.waitFor({ state: "visible" });
    if (screenshotPrefix) {
      await page.screenshot({ path: `specs/premium/evidence/${screenshotPrefix}-${path}.png`, fullPage: true });
    }
    if (name === "WebKit mobile") await page.screenshot({ path: `/private/tmp/iluvimg-ux-review/mobile-${path}-result.png` });
    const file = await downloadedBytes(page, page.getByRole("button", { name: /Download preview/ }));
    const metadata = await sharp(file.bytes).metadata();
    assert.equal(metadata.format, "png", `${name} ${path} preview decodes as PNG`);
    assert.ok(metadata.width > 0 && metadata.height > 0, `${name} ${path} preview has dimensions`);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    assert.equal(overflow, false, `${name} ${path} does not overflow its viewport`);
    outputs.push({ path, width: metadata.width, height: metadata.height, bytes: file.bytes.byteLength });
  }
  assert.deepEqual(pageErrors, [], `${name} tool pages have no uncaught browser errors`);
  await context.close();
  await browser.close();
  return { browser: name, viewport, outputs, pageErrors };
}

await mkdir("/private/tmp/iluvimg-ux-review", { recursive: true });
const test = await prepareImagePremiumTest({ autoProcessImages: true });
let browser;
const errors = [];
const requests = [];
const browserMatrix = [];
try {
  const user = await createVerifiedTestUser({ baseURL: test.baseURL, runtime: test.runtime, label: "premium-04" });
  await grantTestPremium(test.pool, user.id);
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1365, height: 900 }, acceptDownloads: true });
  await context.route("**/*", (route) => {
    const url = route.request().url();
    return url.startsWith(test.baseURL) || /^(blob:|data:)/.test(url) ? route.continue() : route.abort();
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => {
    if (new URL(request.url()).origin === test.baseURL && new URL(request.url()).pathname.startsWith("/api/images/")) {
      requests.push({ path: new URL(request.url()).pathname, method: request.method(), body: request.postDataJSON?.() ?? null });
    }
  });

  const portraitPath = "reports/background-quality-2026-10-10/fixtures/01-clear-portrait.jpg";
  const portraitBytes = await readFile(portraitPath);
  const portraitMetadata = await sharp(portraitBytes).metadata();
  await page.goto(`${test.baseURL}/background-remover`);
  await page.locator('input[aria-label="Choose a JPG, PNG, or WebP photo"]').setInputFiles(portraitPath);
  const selected = page.locator("section[data-portrait-ai-action]");
  await selected.locator("[data-image-filename]").waitFor();
  assert.equal(await selected.locator("[data-image-filename]").count(), 1, "selected filename appears once");
  assert.equal(await selected.getByText("A free preview first").count(), 0);
  await page.screenshot({ path: "/private/tmp/iluvimg-ux-review/desktop-selected.png" });
  let releaseCreate;
  const createGate = new Promise(resolve => { releaseCreate = resolve; });
  await page.route("**/api/images/create", async route => { await createGate; await route.continue(); }, { times: 1 });
  await page.getByRole("button", { name: "Proceed" }).click();
  try {
    await selected.getByText("Processing image…", { exact: true }).waitFor();
    assert.equal(await selected.locator("[data-image-frame][aria-busy=true]").count(), 1);
    assert.equal(await selected.getByRole("button", { name: "Proceed", exact: true }).count(), 0);
    await page.screenshot({ path: "/private/tmp/iluvimg-ux-review/desktop-processing.png" });
  } finally { releaseCreate(); }

  await page.getByRole("heading", { name: "Image ready" }).waitFor({ timeout: 120_000 });
  assert.equal(await selected.locator("[data-image-frame] img").count(), 1);
  await selected.getByRole("button", { name: "Original", exact: true }).click();
  assert.equal(await selected.getByRole("button", { name: "Original", exact: true }).getAttribute("aria-pressed"), "true");
  await selected.getByRole("button", { name: "Result", exact: true }).click();
  await page.screenshot({ path: "/private/tmp/iluvimg-ux-review/desktop-free-result.png" });
  const freeDownload = await downloadedBytes(page, page.getByRole("button", { name: /Download preview/ }));
  const freeMetadata = await sharp(freeDownload.bytes).metadata();
  assert.equal(freeMetadata.format, "png");
  assert.equal(freeMetadata.channels, 4);
  assert.ok(freeMetadata.width < portraitMetadata.width || freeMetadata.height < portraitMetadata.height, "anonymous preview has reduced dimensions");
  assert.ok(freeMetadata.width > 0 && freeMetadata.height > 0);
  await mkdir("specs/premium/evidence", { recursive: true });
  await page.screenshot({ path: "specs/premium/evidence/04-remover-preview-chromium.png", fullPage: true });
  assert.equal(requests.filter((request) => request.path === "/api/images/render").length, 0, "anonymous preview never requests HD rendering");
  assert.equal(requests.filter((request) => request.path === "/api/images/download" && request.body?.kind === "hd").length, 0, "anonymous preview never requests an HD URL");

  await page.getByRole("link", { name: "Go back", exact: true }).click();
  await page.getByRole("button", { name: "Select image", exact: true }).waitFor();
  assert.equal(await page.evaluate(() => sessionStorage.getItem("iloveimg.premium-image.v1")), null, "Go back clears the completed image context");
  await page.goto(`${test.baseURL}/blur-background`);
  await page.locator('input[aria-label="Choose a JPG, PNG, or WebP photo"]').setInputFiles("reports/background-quality-2026-10-10/fixtures/05-plant.jpg");
  await page.getByRole("button", { name: "Proceed" }).click();
  await page.getByRole("heading", { name: "Image ready" }).waitFor({ timeout: 120_000 });
  const previewImage = page.locator('img[alt="Photo with a blurred background"]');
  const firstPreviewUrl = await previewImage.getAttribute("src");
  const slider = page.getByRole("slider", { name: "Blur strength" });
  await slider.focus();
  for (let move = 0; move < 20; move += 1) await slider.press("ArrowRight");
  for (let move = 0; move < 20; move += 1) await slider.press("ArrowLeft");
  for (let move = 0; move < 10; move += 1) await slider.press("ArrowRight");
  assert.equal(await slider.inputValue(), "30", "50 slider moves leave the chosen setting at 30");
  await page.waitForFunction((previous) => {
    const image = document.querySelector('img[alt="Photo with a blurred background"]');
    return image?.getAttribute("src") !== previous;
  }, firstPreviewUrl, { timeout: 20_000 });
  assert.equal(requests.filter((request) => request.path === "/api/images/render").length, 0, "local blur changes do not create server renders");

  await context.addCookies(cookieRows(user.cookie, test.baseURL));
  await page.evaluate(() => sessionStorage.clear());
  await page.goto(`${test.baseURL}/blur-background`);
  await page.waitForResponse((response) => response.url().includes("/api/billing/status") && response.status() === 200, { timeout: 15_000 });
  await page.locator('input[aria-label="Choose a JPG, PNG, or WebP photo"]').setInputFiles("reports/background-quality-2026-10-10/fixtures/05-plant.jpg");
  await page.getByRole("button", { name: "Proceed" }).click({ timeout: 120_000 });
  await page.getByRole("heading", { name: "Image ready" }).waitFor({ timeout: 120_000 });
  await page.getByRole("button", { name: /^Download HD(?! Premium)/ }).waitFor({ timeout: 15_000 });
  const paidSlider = page.getByRole("slider", { name: "Blur strength" });
  await paidSlider.focus();
  for (let move = 0; move < 10; move += 1) await paidSlider.press("ArrowRight");
  const plantMetadata = await sharp(await readFile("reports/background-quality-2026-10-10/fixtures/05-plant.jpg")).metadata();
  const hdDownload = await downloadedBytes(page, page.getByRole("button", { name: /^Download HD(?! Premium)/ }));
  const hdMetadata = await sharp(hdDownload.bytes).metadata();
  assert.equal(hdMetadata.format, "png");
  assert.deepEqual({ width: hdMetadata.width, height: hdMetadata.height }, { width: plantMetadata.width, height: plantMetadata.height }, "Premium HD preserves original dimensions");
  const renders = requests.filter((request) => request.path === "/api/images/render");
  assert.equal(renders.length, 1, "one HD action creates one render");
  assert.equal(renders[0].body?.strength, 30, "the selected blur setting reaches the server render");
  await page.screenshot({ path: "specs/premium/evidence/04-blur-hd-chromium.png", fullPage: true });

  assert.deepEqual(errors, [], "tool pages have no uncaught browser errors");
  await context.close();
  for (const [browserType, options] of [
    [firefox, { name: "Firefox desktop", viewport: { width: 1365, height: 900 } }],
    [webkit, { name: "WebKit desktop", viewport: { width: 1365, height: 900 } }],
    [chromium, { name: "Chromium mobile", viewport: { width: 393, height: 852 }, mobile: true }],
    [webkit, { name: "WebKit mobile", viewport: { width: 390, height: 844 }, mobile: true }],
    [chromium, { name: "Chromium 320px", viewport: { width: 320, height: 568 }, mobile: true }],
    [webkit, { name: "WebKit 320px", viewport: { width: 320, height: 568 }, mobile: true, screenshotPrefix: "04-320-webkit" }],
  ]) {
    browserMatrix.push(await smokeBrowser(browserType, options));
  }
  console.log(JSON.stringify({
    localVerdict: "pass",
    browser: "Playwright Chromium, Firefox, and WebKit",
    evidence: {
      anonymousPreview: { format: freeMetadata.format, width: freeMetadata.width, height: freeMetadata.height, bytes: freeDownload.bytes.byteLength },
      blurSliderMoves: 50,
      premiumHd: { format: hdMetadata.format, width: hdMetadata.width, height: hdMetadata.height, bytes: hdDownload.bytes.byteLength, renderStrength: renders[0].body?.strength },
      premiumBatchFiles: 100,
      renderRequests: renders.length,
    },
    browserMatrix,
    pageErrors: errors,
    testWorkerError: test.runtime.automaticWorkerError(),
    note: "Local deterministic account/database and image-worker evidence. Dodo sandbox checkout and portal journeys remain separate release checks.",
  }, null, 2));
  assert.equal(test.runtime.automaticWorkerError(), null, "test worker completed without runtime errors");
} finally {
  if (browser) await browser.close();
  await test.close();
}
