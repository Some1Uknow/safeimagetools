import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { chromium, firefox, webkit } from "@playwright/test";
import sharp from "sharp";
import { previewDimensions } from "../../lib/image-preview-settings.ts";
import { createVerifiedTestUser, grantTestPremium, prepareImagePremiumTest } from "../support/image-premium-test.mjs";

const evidence = process.env.PREVIEW_TEST_EVIDENCE ?? "reports/preview-policy-2026-10-11";
const fixtureRoot = "reports/background-quality-2026-10-10/fixtures";
const portrait = `${fixtureRoot}/01-clear-portrait.jpg`;
const landscape = `${fixtureRoot}/04-shoe.jpg`;
const runtime = await prepareImagePremiumTest({ port: Number(process.env.PREMIUM_TEST_PORT ?? 4347), autoProcessImages: true });
const records = [];
await mkdir(evidence, { recursive: true });
const largePath = "/private/tmp/preview-policy-8mp.jpg";
await sharp(await readFile(landscape)).resize(3464, 2309, { fit: "fill" }).jpeg({ quality: 90 }).toFile(largePath);
const exifPath = "/private/tmp/preview-policy-oriented.jpg";
await sharp(await readFile(portrait)).withMetadata({ orientation: 6 }).toFile(exifPath);

async function download(page, button) {
  try {
    const [file] = await Promise.all([
      page.waitForEvent("download", { timeout: 120_000 }),
      button.click({ timeout: 30_000 }),
    ]);
    assert.equal(await file.failure(), null);
    return readFile(await file.path());
  } catch (error) {
    console.error("Download failure UI:", await page.locator("section[data-portrait-ai-action]").innerText().catch(() => "unavailable"));
    throw error;
  }
}

try {
  const user = await createVerifiedTestUser({ baseURL: runtime.baseURL, runtime: runtime.runtime, label: "preview-policy" });
  await grantTestPremium(runtime.pool, user.id);
  for (const engine of [chromium, firefox, webkit].filter(engine => !process.env.PREVIEW_TEST_BROWSER || engine.name() === process.env.PREVIEW_TEST_BROWSER)) {
    const browser = await engine.launch();
    try {
      for (const width of [1365, 390].filter(width => !process.env.PREVIEW_TEST_WIDTH || width === Number(process.env.PREVIEW_TEST_WIDTH))) {
        for (const paid of [false, true]) {
          const context = await browser.newContext({ viewport: { width, height: 900 }, acceptDownloads: true });
          await context.route("**/*", route => route.request().url().startsWith(runtime.baseURL) || /^(blob:|data:)/.test(route.request().url()) ? route.continue() : route.abort());
          if (paid) await context.addCookies(user.cookie.split(/;\s*/).map(pair => {
            const offset = pair.indexOf("=");
            return { name: pair.slice(0, offset), value: pair.slice(offset + 1), url: runtime.baseURL, httpOnly: true, sameSite: "Lax" };
          }));
          const page = await context.newPage();
          const errors = [];
          const imageRequests = [];
          const fetchedUrls = [];
          const signedPreviews = [];
          page.on("pageerror", error => errors.push(error.message));
          page.on("crash", () => errors.push("browser tab crashed"));
          page.on("response", async response => {
            if (response.status() === 429) errors.push(`Unexpected rate limit: ${new URL(response.url()).pathname}`);
            if (new URL(response.url()).pathname === "/api/images/download" && response.ok()) {
              const data = (await response.json()).data;
              signedPreviews.push(data);
            }
          });
          page.on("request", request => {
            fetchedUrls.push(request.url());
            const url = new URL(request.url());
            if (url.pathname.startsWith("/api/images/")) imageRequests.push({ path: url.pathname, body: request.method() === "POST" ? request.postDataJSON() : null });
          });
          const cases = [["background-remover", landscape], ["blur-background", portrait]];
          if (engine === webkit && width === 390 && paid) cases.push(["background-remover", largePath], ["blur-background", largePath]);
          if (engine === chromium && width === 1365 && paid) cases.push(["background-remover", exifPath]);
          for (const [tool, fixture] of cases) {
            // Independent fixtures share a loopback IP; rate-limit behavior is covered by the integration suite.
            await runtime.pool.query('TRUNCATE image_rate_counters, "rateLimit"');
            const admissionsBefore = imageRequests.filter(request => request.path === "/api/images/create").length;
            await runtime.pool.query("UPDATE service_health SET parent_heartbeat_at = now(), image_ready = true WHERE singleton = true");
            await page.goto(`${runtime.baseURL}/${tool}`);
            await page.locator('astro-island[component-export="PortraitAIImageTool"]:not([ssr])').waitFor({ state: "attached" });
            const uploader = page.locator('input[type="file"]');
            const section = page.locator("section[data-portrait-ai-action]");
            await uploader.setInputFiles([portrait, landscape]);
            await page.getByText("Choose one image at a time.", { exact: true }).waitFor();
            assert.equal(await section.getAttribute("data-image-stage"), "empty");
            assert.equal(imageRequests.filter(request => request.path === "/api/images/create").length, admissionsBefore);
            await page.reload();
            await page.locator('astro-island[component-export="PortraitAIImageTool"]:not([ssr])').waitFor({ state: "attached" });
            const dropFiles = await Promise.all([portrait, landscape].map(async path => ({ name: path.split("/").at(-1), bytes: (await readFile(path)).toString("base64") })));
            await page.getByRole("button", { name: "Select image", exact: true }).evaluate((button, files) => {
              const transfer = new DataTransfer();
              for (const file of files) {
                const bytes = Uint8Array.from(atob(file.bytes), character => character.charCodeAt(0));
                transfer.items.add(new File([bytes], file.name, { type: "image/jpeg" }));
              }
              button.parentElement.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: transfer }));
            }, dropFiles);
            await page.getByText("Choose one image at a time.", { exact: true }).waitFor();
            assert.equal(await section.getAttribute("data-image-stage"), "empty");
            await uploader.setInputFiles(fixture);
            await page.getByRole("button", { name: "Proceed", exact: true }).waitFor();
            const originalName = await section.locator("[data-image-filename]").innerText();
            await uploader.setInputFiles([portrait, landscape]);
            await page.getByText("Choose one image at a time.", { exact: true }).waitFor();
            assert.equal(await section.locator("[data-image-filename]").innerText(), originalName);
            assert.equal(await section.getAttribute("data-image-stage"), "selected");
            const createBefore = imageRequests.filter(request => request.path === "/api/images/create").length;
            await page.getByRole("button", { name: "Proceed", exact: true }).click();
            await page.getByRole("heading", { name: "Image ready", exact: true }).waitFor({ timeout: 120_000 });
            assert.equal(imageRequests.filter(request => request.path === "/api/images/create").length, createBefore + 1);
            const jobId = imageRequests.filter(request => request.path === "/api/images/submit").at(-1).body.jobId;
            const kinds = (await runtime.pool.query("SELECT kind FROM image_artifacts WHERE job_id = $1 AND deleted_at IS NULL ORDER BY kind", [jobId])).rows.map(row => row.kind);
            assert.deepEqual(kinds, ["canonical", "full_mask", "preview", "preview_mask", "preview_source", "upload"]);
            const signed = signedPreviews.at(-1);
            assert.equal(signed?.clientPreview, false, "preview signing never grants full-size source/mask access");
            const protectedKeys = (await runtime.pool.query("SELECT canonical_key,full_mask_key FROM image_jobs WHERE id=$1",[jobId])).rows[0];
            for (const url of fetchedUrls) for (const key of Object.values(protectedKeys)) assert.ok(!decodeURIComponent(url).includes(key), "preview must not fetch protected HD assets");
            const { info: input } = await sharp(await readFile(fixture)).rotate().png().toBuffer({ resolveWithObject: true });
            const expected = previewDimensions(input.width, input.height);
            const result = page.locator(tool === "blur-background" ? 'img[alt="Photo with a blurred background"]' : 'img[alt="Photo preview with background removed"]');
            await result.evaluate(image => image.decode());
            const beforeSrc = await result.getAttribute("src");
            const rendersBefore = imageRequests.filter(request => request.path === "/api/images/render").length;
            if (tool === "blur-background") {
              await page.getByRole("slider", { name: "Blur strength" }).fill("30");
              await page.waitForFunction(previous => document.querySelector('img[alt="Photo with a blurred background"]')?.getAttribute("src") !== previous, beforeSrc);
              assert.equal(imageRequests.filter(request => request.path === "/api/images/render").length, rendersBefore);
            }
            const freeOutput = await download(page, page.getByRole("button", { name: /Download preview/ }));
            const preview = await sharp(freeOutput).metadata();
            assert.deepEqual({ width: preview.width, height: preview.height }, expected);
            if (tool === "background-remover") {
              const alpha = (await sharp(freeOutput).stats()).channels[3];
              assert.ok(alpha.min < alpha.max, "local/free cutout contains transparency and a visible subject");
            }
            let hd = null;
            if (paid) {
              const bytes = await download(page, page.getByRole("button", { name: /Download HD/ }));
              const metadata = await sharp(bytes).metadata();
              hd = { width: metadata.width, height: metadata.height };
              assert.deepEqual(hd, { width: input.width, height: input.height });
              const renders = imageRequests.filter(request => request.path === "/api/images/render");
              assert.equal(renders.length, rendersBefore + 1);
              if (tool === "blur-background") assert.equal(renders.at(-1).body.strength, 30);
            }
            if (paid) {
              const before = signedPreviews.length;
              await page.reload();
              await page.getByRole("heading", { name: "Image ready", exact: true }).waitFor({ timeout: 120_000 }).catch(async error => { console.error("Restore failure", await page.locator("main").innerText(), errors, imageRequests.slice(-8)); throw error; });
              assert.equal(signedPreviews.length, before + 1);
              const restored = signedPreviews.at(-1);
              const previewUrls = tool === "blur-background" ? [restored.sourceUrl, restored.maskUrl] : [restored.downloadUrl];
              for (const url of previewUrls) {
                assert.ok(url, "reload provides a reduced preview artifact");
                assert.equal(fetchedUrls.filter(fetched => fetched === url).length, 1, "reload fetches each reduced artifact once");
              }
              await result.evaluate(image => image.decode());
              const natural = await result.evaluate(image => ({ width: image.naturalWidth, height: image.naturalHeight }));
              assert.deepEqual(natural, expected);
            }
            assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
            assert.deepEqual(errors, []);
            const label = `${engine.name()}-${width}-${paid ? "paid" : "free"}-${tool}${fixture === largePath ? "-8mp" : fixture === exifPath ? "-exif" : ""}`;
            await page.screenshot({ path: `${evidence}/${label}.png`, fullPage: false });
            records.push({ label, preview: expected, hd, storedPreviewFiles: kinds.filter(kind => kind.startsWith("preview")).length, errors });
            console.log(JSON.stringify(records.at(-1)));
          }
          await context.close();
        }
      }
    } finally { await browser.close(); }
  }
  await writeFile(`${evidence}/${process.env.PREVIEW_TEST_BROWSER ? `results-${process.env.PREVIEW_TEST_BROWSER}-${process.env.PREVIEW_TEST_WIDTH ?? "all"}.json` : "results.json"}`, JSON.stringify({ verdict: "pass", cases: records, note: "Local built UI, real CPU model, local test PostgreSQL, signed in-memory storage. No deployment or live payment." }, null, 2));
} finally { await runtime.close(); }
