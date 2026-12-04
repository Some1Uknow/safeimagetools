import assert from "node:assert/strict";
import { readFile, rename } from "node:fs/promises";
import { arch, platform, release } from "node:os";
import { chromium, webkit } from "@playwright/test";
import { unzipSync } from "fflate";
import sharp from "sharp";

const base = new URL(process.env.E2E_BASE_URL ?? "http://127.0.0.1:4345");
assert.ok(["127.0.0.1", "localhost"].includes(base.hostname), "Run against the local build.");
const fixtures = Object.entries(unzipSync(await readFile("public/examples/batch/resize-50-inputs.zip")));
const outputWidth = 480;
const targetKB = 10;
const browserType = process.argv.includes("--webkit") ? webkit : chromium;
const videoDir = process.env.BATCH_VIDEO_DIR;
const browser = await browserType.launch();
const results = [];

async function run(count, task) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 960 },
    ...(videoDir && count === 50 ? { recordVideo: { dir: videoDir, size: { width: 1440, height: 960 } } } : {}),
  });
  const page = await context.newPage();
  const account = { id: "batch-benchmark", name: "Test account", email: "benchmark@example.test", emailVerified: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
  let usedCredits = 0;
  const mutationRequests = [];
  await page.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.postDataBuffer()) {
      mutationRequests.push({
        path: url.pathname,
        method: request.method(),
        bytes: request.postDataBuffer().length,
        contentType: request.headers()["content-type"] ?? "",
      });
    }
    if (url.origin !== base.origin) return route.abort();
    if (count > 5 && url.pathname === "/api/auth/get-session") {
      return route.fulfill({ json: { user: account, session: { id: "test", userId: account.id, expiresAt: new Date(Date.now() + 86_400_000).toISOString(), token: "local-test-session" } } });
    }
    if (count > 5 && url.pathname === "/api/billing/status") {
      return route.fulfill({ json: { data: { userId: account.id, purchasedCredits: 75, aiCreditsRemaining: 75, premiumActive: false, plan: null, checkoutBlocked: false, checkoutEnabled: true, usage: { total: 0, used: 0, reserved: 0, remaining: 0 } } } });
    }
    if (count > 5 && url.pathname === "/api/batch/credits") {
      const { action, operationId, billableItemIds, success } = request.postDataJSON();
      if (action === "reserve") {
        assert.equal(billableItemIds.length, count - 5);
        return route.fulfill({ json: { data: { operationId, state: "reserved", maxCredits: count - 5, reservedCredits: count - 5, consumedCredits: 0 } } });
      }
      if (action === "settle-item") {
        if (success) usedCredits += 1;
        return route.fulfill({ json: { data: { operationId, state: success ? "consumed" : "released", consumed: success } } });
      }
      assert.equal(action, "finish");
      return route.fulfill({ json: { data: { operationId, state: "settled", releasedCredits: 0 } } });
    }
    return route.continue();
  });

  try {
    const inputs = await Promise.all(fixtures.slice(0, count).map(async ([name, bytes]) => {
      const buffer = Buffer.from(bytes);
      const { width, height } = await sharp(buffer).metadata();
      return { name, mimeType: "image/jpeg", buffer, width, height };
    }));
    const path = `/batch-${task}`;
    const billingReady = count > 5 ? page.waitForResponse((response) => new URL(response.url()).pathname === "/api/billing/status") : null;
    await page.goto(new URL(path, base).href);
    await page.getByRole("button", { name: "Choose images", exact: true }).waitFor();
    if (billingReady) await (await billingReady).finished();
    await page.locator(`input[aria-label="Choose images to ${task}"]`).setInputFiles(inputs.map(({ name, mimeType, buffer }) => ({ name, mimeType, buffer })));
    if (count > 5) await page.getByText(/Up to 100 images per paid batch/).waitFor();
    await page.getByText(`${count} ready · 0 invalid · ${count} selected`, { exact: true }).waitFor();
    if (task === "convert" && !await page.evaluate(() => document.createElement("canvas").toDataURL("image/webp").startsWith("data:image/webp"))) {
      return { path, count, skipped: "This browser does not encode WebP through Canvas." };
    }
    if (task === "resize") {
      await page.getByLabel("Maximum width").fill(String(outputWidth));
      await page.getByLabel("Maximum height").fill("4000");
    }
    if (task === "compress") await page.getByLabel("Target size per image (KB)").fill(String(targetKB));
    if (page.video()) await new Promise((resolve) => setTimeout(resolve, 4500));
    let start = performance.now();
    await page.getByRole("button", { name: new RegExp(`^${task} ${count} images$`, "i") }).click();
    if (count > 5) {
      if (page.video()) {
        await page.getByRole("alertdialog", { name: "Confirm credit use" }).waitFor();
        await new Promise((resolve) => setTimeout(resolve, 4500));
      }
      start = performance.now();
      await page.getByRole("button", { name: "Confirm and process" }).click();
    }
    const resultPanel = page.locator('section[aria-labelledby="batch-results-heading"]');
    await resultPanel.getByText(`${count} ready · 0 failed`, { exact: true }).waitFor({ timeout: 60000 });
    const processingMs = Math.round(performance.now() - start);
    if (page.video()) {
      await resultPanel.getByRole("button", { name: `Download ZIP (${count} images)` }).scrollIntoViewIfNeeded();
      await new Promise((resolve) => setTimeout(resolve, 4400));
    }
    const download = page.waitForEvent("download");
    await resultPanel.getByRole("button", { name: `Download ZIP (${count} images)` }).click();
    const entries = unzipSync(await readFile(await (await download).path()));
    const outputs = await Promise.all(Object.entries(entries).map(async ([name, contents]) => {
      const { width, height, format } = await sharp(Buffer.from(contents)).metadata();
      return { name, width, height, format, bytes: contents.length };
    }));
    assert.equal(outputs.length, count);
    if (task === "resize") assert.ok(outputs.every((item) => item.width === outputWidth));
    if (task === "compress") assert.ok(outputs.every((item) => item.bytes <= targetKB * 1024));
    if (task === "convert") assert.ok(outputs.every((item) => item.format === "webp"));
    assert.equal(usedCredits, Math.max(0, count - 5));
    assert.ok(mutationRequests.every(({ path, contentType }) => path === "/api/batch/credits" && contentType.includes("application/json")));
    return { path, count, usedCredits, processingMs, mutationRequests, inputs: inputs.map(({ buffer, ...image }) => ({ ...image, bytes: buffer.length })), outputs };
  } finally {
    const video = page.video();
    await context.close();
    if (video) await rename(await video.path(), `${videoDir}/batch-resize-50.webm`);
  }
}

try {
  for (const [count, task] of [[5, "resize"], [5, "compress"], [5, "convert"], [50, "resize"]]) {
    results.push(await run(count, task));
  }
  console.log(JSON.stringify({
    browser: `${browserType.name()} ${browser.version()}`,
    platform: `${platform()} ${release()} (${arch()})`,
    settings: { resize: { maximumWidth: outputWidth, maximumHeight: 4000 }, compress: { targetKB, format: "auto" }, convert: { format: "webp", quality: 90 } },
    runs: results,
  }, null, 2));
} finally {
  await browser.close();
}
