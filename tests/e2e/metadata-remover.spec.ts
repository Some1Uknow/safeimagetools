import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { test, expect } from "./helpers";
import { metadataFixture, privateText, pngChunk } from "../fixtures/metadata";

const route = "/remove-image-metadata";
async function open(page: import("@playwright/test").Page) {
  await page.goto(route);
  await page.locator('astro-island[component-url*="MetadataRemover"]:not([ssr])').waitFor();
}

for (const format of ["jpeg", "png", "webp"] as const) test(`${format}: downloads a verified clean copy with unchanged pixels and no image upload`, async ({ page }) => {
  const source = await metadataFixture(format);
  const requests: { url: string; method: string; data: string }[] = [];
  page.on("request", request => requests.push({ url: request.url(), method: request.method(), data: request.postData() ?? "" }));
  await open(page);
  const original = Buffer.from(source);
  await page.getByLabel("Choose a photo", { exact: true }).setInputFiles({ name: `private-address-and-name.${format}`, mimeType: `image/${format}`, buffer: source });
  await expect(page.getByRole("heading", { name: "Photo details found" })).toBeVisible();
  await expect(page.getByText("This photo contains a GPS location tag.")).toBeVisible();
  await expect(page.locator("details").filter({ has: page.getByText("What will be removed?", { exact: true }) })).toHaveAttribute("open", "");
  const details = page.getByRole("region", { name: "Details found in your photo" });
  await expect(details).toContainText("Author");
  await expect(details).toContainText(privateText);
  await expect(details).toHaveAttribute("data-clarity-mask", "true");
  await expect(page.getByText("Location data (GPS)", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Remove metadata", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Your cleaned photo is ready" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Details found in your photo" })).toHaveCount(0);
  const downloading = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download clean photo" }).click();
  const download = await downloading;
  const filename = `photo-clean.${format === "jpeg" ? "jpg" : format}`;
  expect(download.suggestedFilename()).toBe(filename);
  const cleaned = await readFile((await download.path())!);
  expect(cleaned.includes(Buffer.from(privateText))).toBe(false);
  const metadata = await sharp(cleaned).metadata();
  expect(metadata.format).toBe(format);
  expect(metadata.exif).toBeUndefined(); expect(metadata.xmp).toBeUndefined(); expect(metadata.iptc).toBeUndefined();
  expect(await sharp(cleaned).ensureAlpha().raw().toBuffer()).toEqual(await sharp(source).ensureAlpha().raw().toBuffer());
  expect(source).toEqual(original);
  expect(requests.filter(request => request.method !== "GET")).toEqual([]);
  expect(requests.some(request => request.url.includes("private-address") || request.data.includes(privateText))).toBe(false);
  expect(await page.locator('img[alt="Your photo preview"]').getAttribute("data-clarity-mask")).toBe("true");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("shows this photo's camera, date, GPS and escaped text with a usable mobile layout", async ({ page }) => {
  const text = '<img src="https://metadata.invalid/leak" onerror="window.metadataExecuted=true">';
  const source = await sharp({ create: { width: 100, height: 80, channels: 3, background: "white" } }).withMetadata({ orientation: 6 }).withExifMerge({
    IFD0: { Make: "Example camera", Model: "Test 900", Artist: "Example author", ImageDescription: text + "x".repeat(3000) },
    IFD2: { DateTimeOriginal: "2026:10:17 12:34:56", LensModel: "Example lens" },
    IFD3: { GPSLatitudeRef: "N", GPSLatitude: "37/1 46/1 30/1", GPSLongitudeRef: "W", GPSLongitude: "122/1 25/1 10/1" },
  }).jpeg().toBuffer();
  const leaks: string[] = [];
  page.on("request", request => { if (request.url().includes("metadata.invalid")) leaks.push(request.url()); });
  await open(page);
  await page.getByLabel("Choose a photo", { exact: true }).setInputFiles({ name: "camera.jpg", mimeType: "image/jpeg", buffer: source });
  const details = page.getByRole("region", { name: "Details found in your photo" });
  for (const value of ["Example camera", "Test 900", "Example author", "2026:10:17 12:34:56", "Example lens", "37, 46, 30", "122, 25, 10", text]) await expect(details).toContainText(value);
  await expect(details.locator("img,script,a")).toHaveCount(0);
  await expect(details.getByText("Orientation", { exact: true })).toHaveCount(0);
  await expect(page.getByText(/Kept in this image:.*Display orientation/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove metadata", exact: true })).toBeVisible();
  expect(await details.evaluate(element => element.scrollHeight > element.clientHeight)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(leaks).toEqual([]);
  await page.getByRole("button", { name: "Choose another photo" }).click();
  await page.getByLabel("Choose a photo", { exact: true }).setInputFiles({ name: "new.png", mimeType: "image/png", buffer: await metadataFixture("png") });
  await expect(page.getByRole("region", { name: "Details found in your photo" })).not.toContainText("Example camera");
  await expect(page.getByRole("region", { name: "Details found in your photo" })).toContainText(privateText);
});

test("preserves a rotated photograph, chooses encoding from file bytes, and uses a neutral filename", async ({ page }) => {
  const photo = await readFile("public/examples/compression/landscape-original.jpg");
  const source = await sharp(photo).resize(320, 180).withMetadata({ orientation: 6 }).withExifMerge({ IFD0: { Artist: privateText } }).jpeg().toBuffer();
  await open(page);
  // File extensions and reported MIME types cannot establish the image's real encoding.
  await page.getByLabel("Choose a photo", { exact: true }).setInputFiles({ name: "private-location.png", mimeType: "image/png", buffer: source });
  await expect(page.getByRole("heading", { name: "Photo details found" })).toBeVisible();
  const before = await page.getByAltText("Your photo preview").evaluate(image => ({ width: (image as HTMLImageElement).naturalWidth, height: (image as HTMLImageElement).naturalHeight }));
  expect(before).toEqual({ width: 180, height: 320 });
  await page.getByRole("button", { name: "Remove metadata", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Your cleaned photo is ready" })).toBeVisible();
  const after = await page.getByAltText("Your photo preview").evaluate(image => ({ width: (image as HTMLImageElement).naturalWidth, height: (image as HTMLImageElement).naturalHeight }));
  expect(after).toEqual(before);
  const downloading = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download clean photo" }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe("photo-clean.jpg");
  const clean = await readFile((await download.path())!);
  expect((await sharp(clean).metadata()).orientation).toBe(6);
  expect(clean.includes(Buffer.from(privateText))).toBe(false);
  expect(await sharp(clean).autoOrient().raw().toBuffer()).toEqual(await sharp(source).autoOrient().raw().toBuffer());
  expect((await sharp(clean).metadata()).icc).toEqual((await sharp(source).metadata()).icc);
});

test("reports an already clean image honestly and supports choosing another photo", async ({ page }) => {
  await open(page);
  const buffer = await sharp({ create: { width: 40, height: 30, channels: 4, background: "red" } }).png().toBuffer();
  const upload = page.getByLabel("Choose a photo", { exact: true });
  await upload.setInputFiles({ name: "already-clean.png", mimeType: "image/png", buffer });
  await expect(page.getByRole("heading", { name: "No removable metadata found" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove metadata", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Prepare a clean copy" }).click();
  await expect(page.getByRole("heading", { name: "Your cleaned photo is ready" })).toBeVisible();
  const downloading = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download clean photo" }).click();
  expect(await readFile((await (await downloading).path())!)).toEqual(buffer);
  await page.getByRole("button", { name: "Choose another photo" }).click();
  await expect(page.getByRole("button", { name: "Select photo" })).toBeFocused();
  await expect(page.getByRole("link", { name: "Download clean photo" })).toHaveCount(0);
  await upload.setInputFiles({ name: "next.jpg", mimeType: "image/jpeg", buffer: await metadataFixture("jpeg") });
  await expect(page.getByRole("heading", { name: "Photo details found" })).toBeVisible();
});

test("rejects unsupported, empty, corrupt and animated files and recovers without a stale download", async ({ page }) => {
  await open(page);
  const source = await metadataFixture("png");
  const damaged = Buffer.from(source); damaged[40] ^= 1;
  const animated = Buffer.concat([source.subarray(0, 33), pngChunk("acTL", Buffer.from([0, 0, 0, 2, 0, 0, 0, 0])), source.subarray(33)]);
  for (const [buffer, message] of [[Buffer.from("<svg/>"), /not supported/], [Buffer.alloc(0), /empty/], [damaged, /damaged/], [animated, /Animated/]] as const) {
    await page.getByLabel("Choose a photo", { exact: true }).setInputFiles({ name: "renamed.jpg", mimeType: "image/jpeg", buffer });
    await expect(page.getByRole("alert")).toContainText(message);
    await expect(page.getByRole("link", { name: "Download clean photo" })).toHaveCount(0);
  }
  await page.getByLabel("Choose a photo", { exact: true }).setInputFiles({ name: "valid.png", mimeType: "image/png", buffer: source });
  await expect(page.getByRole("heading", { name: "Photo details found" })).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("rejects excessive size and multiple-file drops before processing", async ({ page }) => {
  await open(page);
  await page.getByRole("region", { name: "Photo metadata remover" }).evaluate(element => {
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File([new Uint8Array(25 * 1024 * 1024 + 1)], "large.jpg", { type: "image/jpeg" }));
    element.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer }));
  });
  await expect(page.getByRole("alert")).toContainText("smaller than 25 MB");
  await page.getByRole("region", { name: "Photo metadata remover" }).evaluate(element => {
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File(["one"], "one.jpg")); dataTransfer.items.add(new File(["two"], "two.jpg"));
    element.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer }));
  });
  await expect(page.getByRole("alert")).toContainText("one photo at a time");
});

test("rejects a header-only JPEG without reporting a clean photo", async ({ page }) => {
  await open(page);
  const buffer = Buffer.from([255, 216, 255, 192, 0, 11, 8, 0, 1, 0, 1, 1, 1, 17, 0, 255, 218, 0, 8, 1, 1, 0, 0, 63, 0, 255, 217]);
  await page.getByLabel("Choose a photo", { exact: true }).setInputFiles({ name: "broken.jpg", mimeType: "image/jpeg", buffer });
  await expect(page.getByRole("alert")).toContainText("damaged");
  await expect(page.getByRole("heading", { name: "No removable metadata found" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Download clean photo" })).toHaveCount(0);
});

test("shows a controlled error when the browser cannot decode the photo", async ({ page }) => {
  await page.addInitScript(() => {
    HTMLImageElement.prototype.decode = () => Promise.reject(new DOMException("Decode failed", "EncodingError"));
  });
  await open(page);
  await page.getByLabel("Choose a photo", { exact: true }).setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: await metadataFixture("png") });
  await expect(page.getByRole("alert")).toContainText("could not open this photo");
  await expect(page.getByRole("link", { name: "Download clean photo" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Select photo" })).toBeEnabled();
});

test("explains a missing worker capability without leaving the tool stuck", async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(window, "Worker", { value: function () { throw new Error("Worker unavailable"); } }); });
  await open(page);
  await page.getByLabel("Choose a photo", { exact: true }).setInputFiles({ name: "photo.jpg", mimeType: "image/jpeg", buffer: await metadataFixture("jpeg") });
  await expect(page.getByRole("alert")).toContainText("could not start the photo reader");
  await expect(page.getByRole("button", { name: "Select photo" })).toBeEnabled();
});

test("cancellation discards a slow worker and a later file can complete", async ({ page }) => {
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
  await page.getByRole("button", { name: "Remove metadata", exact: true }).click();
  await expect(page.getByRole("link", { name: "Download clean photo" })).toHaveAttribute("download", "photo-clean.png");
});

test("supports keyboard selection and cleaning", async ({ page, browserName }) => {
  await open(page);
  await page.getByRole("button", { name: "Select photo" }).focus();
  const choosing = page.waitForEvent("filechooser");
  await page.keyboard.press("Enter");
  await (await choosing).setFiles({ name: "photo.jpg", mimeType: "image/jpeg", buffer: await metadataFixture("jpeg") });
  await expect(page.getByRole("heading", { name: "Photo details found" })).toBeFocused();
  const nextControl = browserName === "webkit" ? "Alt+Tab" : "Tab";
  await page.keyboard.press(nextControl);
  await expect(page.getByText("What will be removed?", { exact: true })).toBeFocused();
  await page.keyboard.press(nextControl);
  await expect(page.getByRole("region", { name: "Details found in your photo" })).toBeFocused();
  await page.keyboard.press(nextControl);
  await expect(page.getByRole("button", { name: "Remove metadata", exact: true })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Your cleaned photo is ready" })).toBeFocused();
});

test("serves the complete SEO page without JavaScript and is discoverable from home", async ({ browser, page, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const staticPage = await context.newPage();
  await staticPage.route("**/*", request => request.request().url().startsWith(baseURL!) ? request.continue() : request.abort());
  await staticPage.goto(`${baseURL}${route}`);
  await expect(staticPage).toHaveTitle("Remove EXIF Data & Photo Metadata Online | SafeImageTools");
  await expect(staticPage.locator("h1")).toHaveText("Remove EXIF Data & GPS Metadata from Photos");
  await expect(staticPage.locator('link[rel="canonical"]')).toHaveAttribute("href", `https://safeimagetools.com${route}`);
  await expect(staticPage.locator('meta[property="og:url"]')).toHaveAttribute("content", `https://safeimagetools.com${route}`);
  await expect(staticPage.getByRole("heading", { name: "Remove EXIF Data, GPS and Photo Metadata" })).toBeVisible();
  await expect(staticPage.locator("noscript p")).toHaveText("Enable JavaScript to remove photo metadata in your browser.");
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

for (const format of ["jpeg", "png", "webp"] as const) test(`${format}: optional colour profile removal is explicit and resets for the next photo`, async ({ page }) => {
  const buffer = await sharp({ create: { width: 96, height: 64, channels: 3, background: "#915632" } }).withMetadata({ orientation: 6 }).toFormat(format).toBuffer();
  await open(page);
  const upload = page.getByLabel("Choose a photo", { exact: true });
  await upload.setInputFiles({ name: `profile.${format}`, mimeType: `image/${format}`, buffer });
  const option = page.getByRole("checkbox", { name: /Also remove colour profiles/ });
  await expect(option).not.toBeChecked();
  await option.check();
  await expect(page.getByText(/Kept in this image:/)).not.toContainText("Colour profile");
  await expect(page.getByText(/Picture data is not recompressed/)).toBeVisible();
  await page.getByRole("button", { name: "Remove metadata", exact: true }).click();
  const downloading = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download clean photo" }).click();
  const result = await sharp(await readFile((await (await downloading).path())!)).metadata();
  expect(result.icc).toBeUndefined();
  expect(result.orientation).toBe(6);
  await page.getByRole("button", { name: "Choose another photo" }).click();
  await upload.setInputFiles({ name: `next.${format}`, mimeType: `image/${format}`, buffer });
  await expect(option).not.toBeChecked();
});
