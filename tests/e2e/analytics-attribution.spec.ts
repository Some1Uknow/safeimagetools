import { test, expect, fixture } from "./helpers";
import type { Page } from "@playwright/test";

interface CapturedEvent {
  event: string;
  properties: Record<string, unknown>;
}

function decodeAnalyticsRequest(request: import("@playwright/test").Request): CapturedEvent[] {
  const body = request.postData() ?? "";
  const encoded = new URLSearchParams(body).get("data") ?? new URL(request.url()).searchParams.get("data");
  if (!encoded) {
    try {
      const parsed = JSON.parse(body) as CapturedEvent | CapturedEvent[];
      return Array.isArray(parsed) ? parsed : [parsed];
    } catch {
      return [];
    }
  }

  for (const value of [encoded, Buffer.from(encoded, "base64").toString("utf8")]) {
    try {
      const parsed = JSON.parse(value) as CapturedEvent | CapturedEvent[];
      return Array.isArray(parsed) ? parsed : [parsed];
    } catch {
      // Mixpanel can send either JSON or base64 encoded JSON.
    }
  }
  return [];
}

async function captureMixpanelEvents(page: Page) {
  const events: CapturedEvent[] = [];
  await page.route("**/*", async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.hostname.endsWith("mixpanel.com")) {
      events.push(...decodeAnalyticsRequest(request));
      await route.fulfill({ status: 200, contentType: "application/json", body: '{"status":1}' });
      return;
    }
    await route.fallback();
  });
  return events;
}

for (const route of ["/", "/advertise"]) {
  test(`defers landing analytics during the first render on ${route}`, async ({ page }) => {
    const events = await captureMixpanelEvents(page);
    await page.route("**/api/sponsorship/public", route => route.fulfill({
      json: {
        available: 9,
        total: 10,
        checkoutEnabled: false,
        traffic: { available: false, days: [], countries: [] },
        httpTraffic: { available: false },
      },
    }));
    await page.goto(route);
    await page.waitForTimeout(1_500);
    expect(events).toHaveLength(0);

    if (route === "/") {
      await page.locator('[data-related-tool="true"]').first().click();
      await expect.poll(() => events.some(event => event.event === "related_tool_clicked")).toBe(true);
      await expect.poll(() => events.some(event => event.event === "page_viewed" && event.properties.page_path === "/")).toBe(true);
    }
  });
}

function expectOrderedLifecycle(events: CapturedEvent[], expected: string[]) {
  const names = events.map(event => event.event);
  let cursor = -1;
  for (const eventName of expected) {
    const next = names.indexOf(eventName, cursor + 1);
    expect(next, `expected ${eventName} after ${names.slice(0, cursor + 1).join(", ")}`).toBeGreaterThan(cursor);
    cursor = next;
  }
}

test("tagged guide landing keeps attribution through tool navigation and a local export", async ({ page }) => {
  const events: CapturedEvent[] = [];
  const requests: Array<{ host: string; path: string; method: string; contentType?: string; bodyLength: number; hasData: boolean }> = [];
  await page.route("**/*", async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.hostname.endsWith("mixpanel.com")) {
      const body = request.postData() ?? "";
      requests.push({ host: url.hostname, path: url.pathname, method: request.method(), contentType: request.headers()["content-type"], bodyLength: body.length, hasData: url.searchParams.has("data") || new URLSearchParams(body).has("data") });
      events.push(...decodeAnalyticsRequest(request));
      await route.fulfill({ status: 200, contentType: "application/json", body: '{"status":1}' });
      return;
    }
    await route.fallback();
  });
  await page.addInitScript(() => {
    Object.defineProperty(window, "requestIdleCallback", { value: () => 0 });
  });
  const guidePath = "/guides/how-to-remove-metadata-from-photos";
  await page.goto(`${guidePath}?utm_source=github&utm_medium=gist%20source&utm_campaign=metadata-privacy&utm_content=remove-gps-01%2Finvalid&analytics_internal=1`);
  await page.locator('[data-guide-tool="how-to-remove-metadata-from-photos"]').click();
  await expect(page).toHaveURL(/\/remove-image-metadata$/);
  await page.evaluate(() => window.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })));

  await expect.poll(() => events.some(event => event.event === "related_tool_clicked")).toBe(true);
  const navigation = events.find(event => event.event === "related_tool_clicked");
  if (!navigation) throw new Error(`Mocked Mixpanel requests: ${JSON.stringify(requests)}; decoded events: ${JSON.stringify(events.map(event => event.event))}`);
  expect(navigation.properties.guide_slug).toBe("how-to-remove-metadata-from-photos");
  expect(navigation.properties.link_source).toBe("guide");
  expect(navigation.properties.canonical_slug).toBe("/remove-image-metadata");
  expect(navigation.properties.page_path).toBe(guidePath);
  expect(navigation.properties.landing_path).toBe(guidePath);
  expect(navigation.properties.acquisition_source).toBe("github");
  expect(navigation.properties.attribution_method).toBe("utm");
  expect(navigation.properties.utm_source).toBe("github");
  expect(navigation.properties.utm_medium).toBe("gist-source");
  expect(navigation.properties.utm_campaign).toBe("metadata-privacy");
  expect(navigation.properties).not.toHaveProperty("utm_content");
  expect(navigation.properties.is_internal).toBe(true);
  expect(typeof navigation.properties.session_id).toBe("string");

  await expect.poll(() => events.find(event => event.event === "tool_viewed")?.properties.tool_id).toBe("remove-image-metadata");
  const viewed = events.find(event => event.event === "tool_viewed")!;
  expect(viewed.properties.canonical_slug).toBe("/remove-image-metadata");
  expect(viewed.properties.landing_path).toBe(guidePath);
  expect(viewed.properties.session_id).toBe(navigation.properties.session_id);
  expect(viewed.properties.utm_source).toBe("github");
  expect(viewed.properties.is_internal).toBe(true);

  await page.locator('input[aria-label="Choose a photo"]').setInputFiles(await fixture("jpeg"));
  await expect(page.getByRole("heading", { name: /Photo details found|No removable metadata found/ })).toBeVisible();
  await page.getByRole("button", { name: "Prepare a clean copy" }).click();
  await expect(page.getByRole("heading", { name: "Your cleaned photo is ready" })).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download clean photo" }).click();
  await download;

  await expect.poll(() => events.some(event => event.event === "export_completed")).toBe(true);
  await expect.poll(() => events.some(event => event.event === "download_clicked")).toBe(true);
  const completed = events.find(event => event.event === "export_completed")!;
  const clicked = events.find(event => event.event === "download_clicked")!;
  expect(completed.properties.result).toBe("success");
  expect(typeof completed.properties.export_id).toBe("string");
  expect(clicked.properties.export_id).toBe(completed.properties.export_id);
  expect(clicked.properties.task_attempt_id).toBe(completed.properties.task_attempt_id);
  expect(clicked.properties.result).toBe("success");
  expect(clicked.properties).not.toHaveProperty("filename");
  expect(clicked.properties).not.toHaveProperty("image_bytes");
  expect(clicked.properties).not.toHaveProperty("image_data");
  expect(clicked.properties.landing_path).toBe(guidePath);
  expect(clicked.properties.utm_campaign).toBe("metadata-privacy");
  expect(clicked.properties.is_internal).toBe(true);
});

test("utility lifecycle emits privacy-safe events in order and tracks client navigation", async ({ page }) => {
  const events = await captureMixpanelEvents(page);
  await page.goto("/blur-face?analytics_internal=1");
  await page.locator('input[aria-label="Choose an image"]').setInputFiles(await fixture("png"));
  await expect(page.getByRole("button", { name: "Create result", exact: true })).toBeEnabled();
  await expect.poll(() => events.some(event => event.event === "file_uploaded")).toBe(true);
  await page.getByRole("button", { name: "Create result", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Image ready", exact: true })).toBeVisible({ timeout: 30_000 });
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download image", exact: true }).click();
  await download;
  await expect.poll(() => events.some(event => event.event === "download_clicked")).toBe(true);

  expectOrderedLifecycle(events, ["upload_started", "file_uploaded", "image_loaded", "export_started", "export_completed", "result_viewed", "download_clicked"]);
  const lifecycleEvents = events.filter(event => ["file_uploaded", "image_loaded", "export_started", "export_completed", "result_viewed", "download_clicked"].includes(event.event));
  for (const event of lifecycleEvents) {
    expect(event.properties.tool_id).toBe("blur-face");
    expect(event.properties.tool_category).toBe("privacy");
    expect(event.properties.product_id).toBe("safeimagetools");
    expect(event.properties).not.toHaveProperty("filename");
    expect(event.properties).not.toHaveProperty("file_name");
    expect(event.properties).not.toHaveProperty("image_data");
  }
  const completed = events.find(event => event.event === "export_completed")!;
  const viewed = events.find(event => event.event === "result_viewed")!;
  const clicked = events.find(event => event.event === "download_clicked")!;
  expect(completed.properties.success).toBe(true);
  expect(viewed.properties.export_id).toBe(completed.properties.export_id);
  expect(clicked.properties.export_id).toBe(completed.properties.export_id);
  expect(completed.properties.file_count).toBe(1);
  expect(completed.properties.processing_mode).toBe("client");

  await page.evaluate(() => history.pushState({}, "", "/resize-image"));
  await expect.poll(() => events.some(event => event.event === "page_viewed" && event.properties.page_path === "/resize-image")).toBe(true);
});

test("utility retry emits a failed attempt before the successful retry", async ({ page }) => {
  const events = await captureMixpanelEvents(page);
  await page.goto("/blur-face?analytics_internal=1");
  await page.locator('input[aria-label="Choose an image"]').setInputFiles(await fixture("png"));
  await page.evaluate(() => {
    const nativeToBlob = HTMLCanvasElement.prototype.toBlob;
    let failOnce = true;
    HTMLCanvasElement.prototype.toBlob = function(callback, type, quality) {
      if (failOnce) {
        failOnce = false;
        callback(null);
        return;
      }
      nativeToBlob.call(this, callback, type, quality);
    };
  });
  await page.getByRole("button", { name: "Create result", exact: true }).click();
  await expect(page.getByRole("alert")).toBeVisible({ timeout: 30_000 });
  await expect.poll(() => events.some(event => event.event === "export_failed")).toBe(true);
  await page.getByRole("button", { name: "Create result", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Image ready", exact: true })).toBeVisible({ timeout: 30_000 });
  await expect.poll(() => events.filter(event => event.event === "export_started").length).toBe(2);
  await expect.poll(() => events.some(event => event.event === "result_viewed")).toBe(true);

  expectOrderedLifecycle(events, ["file_uploaded", "image_loaded", "export_started", "export_failed", "export_started", "export_completed", "result_viewed"]);
  const failures = events.filter(event => event.event === "export_failed");
  expect(failures).toHaveLength(1);
  expect(failures[0]?.properties.success).toBe(false);
  expect(failures[0]?.properties.error_category).toBe("encoding_failure");
});

test("batch lifecycle covers upload, failure, retry, result, and download", async ({ page }) => {
  const events = await captureMixpanelEvents(page);
  const image = await fixture("png");
  const second = { ...image, name: "second.png" };
  await page.goto("/bulk-crop?analytics_internal=1");
  await page.locator('input[aria-label="Choose images to crop"]').setInputFiles([image, second]);
  await expect(page.getByRole("button", { name: "Crop 2 images", exact: true })).toBeEnabled({ timeout: 15_000 });
  await page.evaluate(() => {
    const nativeToBlob = HTMLCanvasElement.prototype.toBlob;
    let failOnce = true;
    HTMLCanvasElement.prototype.toBlob = function(callback, type, quality) {
      if (failOnce && this.width === 192) {
        failOnce = false;
        callback(null);
        return;
      }
      nativeToBlob.call(this, callback, type, quality);
    };
  });
  await page.getByRole("button", { name: "Crop 2 images", exact: true }).click();
  const results = page.locator('section[aria-labelledby="batch-results-heading"]');
  await expect(results.getByText("1 ready · 1 failed", { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect.poll(() => events.some(event => event.event === "export_failed")).toBe(true);
  await page.getByRole("button", { name: "Retry 1 failed image with original settings", exact: true }).click();
  await expect(results.getByText("2 ready · 0 failed", { exact: true })).toBeVisible({ timeout: 30_000 });
  const download = page.waitForEvent("download");
  await results.getByRole("button", { name: "Download", exact: true }).first().click();
  await download;
  await expect.poll(() => events.some(event => event.event === "download_clicked")).toBe(true);

  expectOrderedLifecycle(events, ["upload_started", "file_uploaded", "image_loaded", "export_started", "export_failed", "export_started", "export_completed", "result_viewed", "download_clicked"]);
  const batchEvents = events.filter(event => ["file_uploaded", "image_loaded", "export_started", "export_completed", "result_viewed", "download_clicked"].includes(event.event));
  for (const event of batchEvents) {
    expect(event.properties.tool_category).toBe("crop");
    expect(event.properties.processing_mode).toBe("batch");
    expect(event.properties.file_count).toBe(1);
  }
});

test("homepage copy and account labels remain readable at phone and desktop widths", async ({ page }) => {
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await expect(page.getByRole("heading", { name: "Free online image editor — resize, compress and convert images" })).toBeVisible();
    await expect(page.getByText("Edit, crop, resize, compress and convert images online. Free everyday image tools with no watermarks — most run in your browser, keeping your files on your device.", { exact: true })).toBeVisible();
    await expect(page.locator('[aria-label="Image tool features"]')).toHaveCount(0);
    await expect(page.getByText("No account required for free edits", { exact: true })).toBeVisible();
    await expect(page.getByText("Ordinary edits, single HEIC conversion, and AI previews need no sign-in. Billable batch items and full-size AI downloads need an account.", { exact: true })).toBeVisible();
  }
});
