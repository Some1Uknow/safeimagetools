import { test, expect, fixture } from "./helpers";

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

test("homepage processing and account labels remain readable at phone and desktop widths", async ({ page }) => {
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await expect(page.getByLabel("Image tool features").getByText("Most edits stay local", { exact: true })).toBeVisible();
    await expect(page.getByText("Free edits & previews", { exact: true })).toBeVisible();
    await expect(page.getByText("No account required for free edits", { exact: true })).toBeVisible();
    await expect(page.getByText("Ordinary edits, single HEIC conversion, and AI previews need no sign-in. Billable batch items and full-size AI downloads need an account.", { exact: true })).toBeVisible();

    const features = await page.locator('[aria-label="Image tool features"]').evaluate((element) => {
      const style = window.getComputedStyle(element);
      const labels = [...element.querySelectorAll("li")];
      return {
        overflowX: style.overflowX,
        labels: labels.map((label) => ({
          text: label.innerText.trim(),
          clipped: label.scrollWidth > label.clientWidth || label.scrollHeight > label.clientHeight,
        })),
      };
    });

    expect(features.overflowX).toBe("auto");
    expect(features.labels).toHaveLength(6);
    expect(features.labels.every((label) => !label.clipped)).toBe(true);
  }
});
