import sharp from "sharp";
import { test, expect } from "./helpers";
import { metadataFixture, privateText, pngChunk } from "../fixtures/metadata";
import type { Page, Request } from "@playwright/test";

const route = "/exif-viewer";
const removeRoute = "/remove-image-metadata";

async function open(page: Page) {
  await page.goto(route);
  await page.locator('astro-island[component-url*="ExifViewer"]:not([ssr])').waitFor();
}

function expectNoExportControls(page: Page) {
  return Promise.all([
    expect(page.getByRole("link", { name: /^Download/ })).toHaveCount(0),
    expect(page.getByRole("link", { name: "Download clean photo" })).toHaveCount(0),
    expect(page.getByRole("button", { name: /^(Remove metadata|Prepare a clean copy)$/ })).toHaveCount(0),
  ]);
}

for (const format of ["jpeg", "png", "webp"] as const) test(`${format}: lists grouped metadata, is read-only, and never uploads the photo`, async ({ page }) => {
  const source = await metadataFixture(format);
  const original = Buffer.from(source);
  const requests: Array<{ method: string; url: string; postData: string }> = [];
  page.on("request", request => requests.push({ method: request.method(), url: request.url(), postData: request.postData() ?? "" }));
  await open(page);
  await page.getByLabel("Choose a photo", { exact: true }).setInputFiles({ name: `private-address-and-name.${format}`, mimeType: `image/${format}`, buffer: source });
  await expect(page.getByRole("heading", { name: "Photo details found" })).toBeVisible();
  await expect(page.getByText("This photo contains a GPS location tag.")).toBeVisible();
  const details = page.getByRole("region", { name: "Details found in your photo" });
  await expect(details).toContainText("Author");
  await expect(details).toContainText(privateText);
  await expect(details).toHaveAttribute("data-clarity-mask", "true");
  await expect(page.getByText("Format", { exact: true })).toBeVisible();
  await expect(page.getByText("Dimensions", { exact: true })).toBeVisible();
  await expect(page.getByText("96 × 64 px")).toBeVisible();
  await expectNoExportControls(page);
  // Reading is client side only: the only writes are anonymous analytics pings.
  expect(requests.filter(request => request.method !== "GET").every(request => new URL(request.url).hostname.endsWith("mixpanel.com"))).toBe(true);
  expect(requests.some(request => request.url.includes("private-address") || request.postData.includes(privateText))).toBe(false);
  // The chosen file is only ever read; nothing rewrites or re-saves the bytes.
  expect(source).toEqual(original);
  expect(await page.locator('img[alt="Your photo preview"]').getAttribute("data-clarity-mask")).toBe("true");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("shows camera, date, GPS and escaped text without offering a modified copy", async ({ page }) => {
  const text = '<img src="https://metadata.invalid/leak" onerror="window.metadataExecuted=true">';
  const source = await sharp({ create: { width: 100, height: 80, channels: 3, background: "white" } }).withMetadata({ orientation: 6 }).withExifMerge({
    IFD0: { Make: "Example camera", Model: "Test 900", Artist: privateText, ImageDescription: text + "x".repeat(3000) },
    IFD2: { DateTimeOriginal: "2026:10:17 12:34:56", LensModel: "Example lens" },
    IFD3: { GPSLatitudeRef: "N", GPSLatitude: "37/1 46/1 30/1", GPSLongitudeRef: "W", GPSLongitude: "122/1 25/1 10/1" },
  }).jpeg().toBuffer();
  const leaks: string[] = [];
  page.on("request", request => { if (request.url().includes("metadata.invalid")) leaks.push(request.url()); });
  await open(page);
  await page.getByLabel("Choose a photo", { exact: true }).setInputFiles({ name: "camera.jpg", mimeType: "image/jpeg", buffer: source });
  const details = page.getByRole("region", { name: "Details found in your photo" });
  for (const value of ["Example camera", "Test 900", privateText, "2026:10:17 12:34:56", "Example lens", "37, 46, 30", "122, 25, 10", text]) await expect(details).toContainText(value);
  await expect(details.locator("img,script,a")).toHaveCount(0);
  await expect(details.getByText("Orientation", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Display orientation", { exact: true })).toBeVisible();
  await expectNoExportControls(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(leaks).toEqual([]);
  expect(await page.evaluate(() => (window as unknown as { metadataExecuted?: boolean }).metadataExecuted ?? false)).toBe(false);
});

test("explains a photo that contains no metadata instead of inventing details", async ({ page }) => {
  await open(page);
  const buffer = await sharp({ create: { width: 40, height: 30, channels: 4, background: "red" } }).png().toBuffer();
  await page.getByLabel("Choose a photo", { exact: true }).setInputFiles({ name: "already-clean.png", mimeType: "image/png", buffer });
  await expect(page.getByRole("heading", { name: "No metadata found in this photo" })).toBeVisible();
  await expect(page.getByText("This photo has no readable EXIF, GPS, XMP or IPTC details.")).toBeVisible();
  await expect(page.getByText(/Many apps remove metadata when you share, screenshot or export/)).toBeVisible();
  await expect(page.getByRole("region", { name: "Details found in your photo" })).toHaveCount(0);
  await expect(page.getByText("This viewer is read-only and never changes your photo.")).toBeVisible();
  const remover = page.getByRole("link", { name: "photo metadata remover" });
  await expect(remover).toHaveAttribute("href", removeRoute);
  await expectNoExportControls(page);
});

test("rejects unsupported, empty, corrupt and animated files and recovers on the next photo", async ({ page }) => {
  await open(page);
  const source = await metadataFixture("png");
  const damaged = Buffer.from(source); damaged[40] ^= 1;
  const animated = Buffer.concat([source.subarray(0, 33), pngChunk("acTL", Buffer.from([0, 0, 0, 2, 0, 0, 0, 0])), source.subarray(33)]);
  for (const [buffer, message] of [[Buffer.from("<svg/>"), /not supported/], [Buffer.alloc(0), /empty/], [damaged, /damaged/], [animated, /Animated/]] as const) {
    await page.getByLabel("Choose a photo", { exact: true }).setInputFiles({ name: "renamed.jpg", mimeType: "image/jpeg", buffer });
    await expect(page.getByRole("alert")).toContainText(message);
    await expect(page.getByRole("region", { name: "Details found in your photo" })).toHaveCount(0);
    await expectNoExportControls(page);
  }
  await page.getByLabel("Choose a photo", { exact: true }).setInputFiles({ name: "valid.png", mimeType: "image/png", buffer: source });
  await expect(page.getByRole("heading", { name: "Photo details found" })).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("rejects excessive size and multiple-file drops before processing", async ({ page }) => {
  await open(page);
  await page.getByRole("region", { name: "Photo metadata viewer" }).evaluate(element => {
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File([new Uint8Array(25 * 1024 * 1024 + 1)], "large.jpg", { type: "image/jpeg" }));
    element.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer }));
  });
  await expect(page.getByRole("alert")).toContainText("smaller than 25 MB");
  await page.getByRole("region", { name: "Photo metadata viewer" }).evaluate(element => {
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File(["one"], "one.jpg")); dataTransfer.items.add(new File(["two"], "two.jpg"));
    element.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer }));
  });
  await expect(page.getByRole("alert")).toContainText("one photo at a time");
});

test("shows a controlled error when the browser cannot decode the photo", async ({ page }) => {
  await page.addInitScript(() => {
    HTMLImageElement.prototype.decode = () => Promise.reject(new DOMException("Decode failed", "EncodingError"));
  });
  await open(page);
  await page.getByLabel("Choose a photo", { exact: true }).setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: await metadataFixture("png") });
  await expect(page.getByRole("alert")).toContainText("could not open this photo");
  await expectNoExportControls(page);
  await expect(page.getByRole("button", { name: "Select photo" })).toBeEnabled();
});

test("explains a missing worker capability without leaving the tool stuck", async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(window, "Worker", { value: function () { throw new Error("Worker unavailable"); } }); });
  await open(page);
  await page.getByLabel("Choose a photo", { exact: true }).setInputFiles({ name: "photo.jpg", mimeType: "image/jpeg", buffer: await metadataFixture("jpeg") });
  await expect(page.getByRole("alert")).toContainText("could not start the photo reader");
  await expect(page.getByRole("button", { name: "Select photo" })).toBeEnabled();
});

test("cancellation discards a slow worker and a later photo can still be inspected", async ({ page }) => {
  await page.addInitScript(() => {
    const NativeWorker = window.Worker;
    window.Worker = class extends NativeWorker {
      postMessage(message: unknown) { setTimeout(() => super.postMessage(message), 500); }
    };
  });
  await open(page);
  const source = await metadataFixture("jpeg");
  await page.getByLabel("Choose a photo", { exact: true }).setInputFiles({ name: "cancel.jpg", mimeType: "image/jpeg", buffer: source });
  await expect(page.getByRole("heading", { name: "Reading your photo…" })).toBeVisible();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page.getByRole("button", { name: "Select photo" })).toBeVisible();
  await page.getByLabel("Choose a photo", { exact: true }).setInputFiles({ name: "new.png", mimeType: "image/png", buffer: await metadataFixture("png") });
  await expect(page.getByRole("heading", { name: "Photo details found" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Details found in your photo" })).toContainText(privateText);
  await page.getByRole("button", { name: "Choose another photo" }).click();
  await expect(page.getByRole("button", { name: "Select photo" })).toBeFocused();
});

test("supports keyboard selection and starts with a focused result heading", async ({ page, browserName }) => {
  await open(page);
  await page.getByRole("button", { name: "Select photo" }).focus();
  const choosing = page.waitForEvent("filechooser");
  await page.keyboard.press("Enter");
  await (await choosing).setFiles({ name: "photo.jpg", mimeType: "image/jpeg", buffer: await metadataFixture("jpeg") });
  await expect(page.getByRole("heading", { name: "Photo details found" })).toBeFocused();
  const nextControl = browserName === "webkit" ? "Alt+Tab" : "Tab";
  await page.keyboard.press(nextControl);
  await expect(page.getByRole("region", { name: "Details found in your photo" })).toBeFocused();
  await page.keyboard.press(nextControl);
  await expect(page.getByRole("link", { name: "photo metadata remover" })).toBeFocused();
});

test("sends no metadata values, coordinates or file names to analytics or the network", async ({ page }) => {
  const events: Array<{ event: string; properties: Record<string, unknown> }> = [];
  const requests: Request[] = [];
  page.on("request", request => requests.push(request));
  await page.route("**/*", async routeHandler => {
    const request = routeHandler.request();
    if (new URL(request.url()).hostname.endsWith("mixpanel.com")) {
      const body = request.postData() ?? "";
      const encoded = new URLSearchParams(body).get("data") ?? new URL(request.url()).searchParams.get("data");
      for (const value of [encoded ?? "", encoded ? Buffer.from(encoded, "base64").toString("utf8") : ""]) {
        try {
          const parsed = JSON.parse(value) as { event: string; properties: Record<string, unknown> } | Array<{ event: string; properties: Record<string, unknown> }>;
          events.push(...(Array.isArray(parsed) ? parsed : [parsed]));
          break;
        } catch {
          // Mixpanel can send either plain or base64 encoded JSON.
        }
      }
      await routeHandler.fulfill({ status: 200, contentType: "application/json", body: '{"status":1}' });
      return;
    }
    await routeHandler.fallback();
  });
  const source = await sharp({ create: { width: 90, height: 60, channels: 3, background: "white" } }).withExifMerge({
    IFD0: { Make: "Private Camera", Artist: privateText },
    IFD3: { GPSLatitudeRef: "N", GPSLatitude: "37/1 46/1 30/1", GPSLongitudeRef: "W", GPSLongitude: "122/1 25/1 10/1" },
  }).jpeg().toBuffer();
  await page.goto(`${route}?analytics_internal=1`);
  await page.locator('astro-island[component-url*="ExifViewer"]:not([ssr])').waitFor();
  await page.getByLabel("Choose a photo", { exact: true }).setInputFiles({ name: "private-address-and-name.jpg", mimeType: "image/jpeg", buffer: source });
  await expect(page.getByRole("region", { name: "Details found in your photo" })).toContainText(privateText);

  const serialized = JSON.stringify(events);
  for (const secret of [privateText, "Private Camera", "private-address-and-name", "37/1 46/1 30/1", "122/1 25/1 10/1", "37, 46, 30"]) {
    expect(serialized, `analytics must not contain ${secret}`).not.toContain(secret);
  }
  // Only the privacy-safe viewer lifecycle is emitted; the viewer has no export step.
  // This spec needs a build with PUBLIC_MIXPANEL_TOKEN set, like analytics-attribution.spec.ts.
  expect(events.some(event => event.event === "file_uploaded")).toBe(true);
  expect(events.some(event => ["export_started", "export_completed", "download_clicked"].includes(event.event))).toBe(false);
  const lifecycleEvents = events.filter(event => ["file_uploaded", "image_loaded"].includes(event.event));
  for (const event of lifecycleEvents) {
    expect(event.properties).not.toHaveProperty("filename");
    expect(event.properties).not.toHaveProperty("image_data");
    expect(event.properties).not.toHaveProperty("image_bytes");
    expect(event.properties).not.toHaveProperty("gps");
  }
  for (const request of requests) {
    const url = request.url();
    if (url.includes("private-address") || (request.postData() ?? "").includes(privateText)) throw new Error(`metadata leaked in request ${url}`);
  }
});

test("serves the complete SEO page without JavaScript and is discoverable from home", async ({ browser, page, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const staticPage = await context.newPage();
  await staticPage.route("**/*", request => request.request().url().startsWith(baseURL!) ? request.continue() : request.abort());
  await staticPage.goto(`${baseURL}${route}`);
  await expect(staticPage).toHaveTitle("Free EXIF Viewer - View Photo Metadata Online | SafeImageTools");
  await expect(staticPage.locator("h1")).toHaveText("View Photo EXIF and Metadata Online");
  await expect(staticPage.locator('link[rel="canonical"]')).toHaveAttribute("href", `https://safeimagetools.com${route}`);
  await expect(staticPage.locator('meta[property="og:url"]')).toHaveAttribute("content", `https://safeimagetools.com${route}`);
  await expect(staticPage.getByRole("heading", { name: "The metadata groups this viewer reads" })).toBeVisible();
  await expect(staticPage.getByRole("heading", { name: "Why a photo may show no metadata" })).toBeVisible();
  await expect(staticPage.locator(`a[href="${removeRoute}"]:visible`).first()).toBeVisible();
  await expect(staticPage.locator("noscript p")).toHaveText("Enable JavaScript to read photo metadata in your browser.");
  await expect(staticPage.locator("noscript p")).toBeVisible();
  const schema = await staticPage.locator('script[type="application/ld+json"]').allTextContents();
  expect(schema.join(" ")).toContain('"@type":"WebApplication"');
  expect(schema.join(" ")).not.toContain('"@type":"FAQPage"');
  expect(await staticPage.locator('meta[name="robots"]').getAttribute("content")).not.toContain("noindex");
  await context.close();
  await page.goto("/");
  await expect(page.locator(`a[data-catalogue-tool="${route}"]`)).toBeVisible();
  const sitemap = await page.request.get("/sitemap.txt");
  expect(await sitemap.text()).toContain(`https://safeimagetools.com${route}`);
});
