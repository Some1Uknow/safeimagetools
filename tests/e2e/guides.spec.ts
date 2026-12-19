import { mkdir, copyFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
const articles: Array<{ slug: string; title: string; published?: string; updated?: string; tool: { label: string; href: string } }> = JSON.parse(readFileSync("lib/guide-articles.json", "utf8"));
import { guideCovers } from "../../lib/guide-covers";
import { test, expect, openImage, activate } from "./helpers";

const fileFormatGuideCount = Object.values(guideCovers).filter((cover) => cover.category === "File formats").length;

test("guide grid loads thumbnails and filters topics at every screen size", async ({ page }) => {
  await page.goto("/guides");
  await expect(page.locator("[data-guide-card]")).toHaveCount(articles.length + 4);
  for (const width of [1440, 768, 390]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
    const columns = await page.locator(".guide-grid").evaluate(grid => getComputedStyle(grid).gridTemplateColumns.split(" ").length);
    expect(columns).toBe(width === 1440 ? 3 : width === 768 ? 2 : 1);
  }
  for (const img of await page.locator(".guide-card img").all()) {
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate(image => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0)).toBe(true);
  }
  await page.getByRole("button", { name: "File formats", exact: true }).click();
  await expect(page.locator("[data-guide-card]:visible")).toHaveCount(fileFormatGuideCount);
  await page.getByRole("button", { name: "All guides", exact: true }).click();
  await expect(page.locator("[data-guide-card]:visible")).toHaveCount(articles.length + 4);
});

test("question guides render without JavaScript and lead to working tools", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.route("**/*", route => route.request().url().startsWith(baseURL!) ? route.continue() : route.abort());
  for (const guide of articles) {
    const response = await page.goto(`${baseURL}/guides/${guide.slug}`);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(guide.title);
    const dates = [guide.published, guide.updated].filter((date): date is string => !!date);
    const times = page.locator("[data-guide-attribution] time");
    await expect(times).toHaveCount(dates.length);
    for (const [i, date] of dates.entries()) {
      const label = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));
      await expect(times.nth(i)).toHaveAttribute("datetime", date);
      await expect(times.nth(i)).toHaveText(label);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
    const schemas = await page.locator('script[type="application/ld+json"]').allTextContents();
    expect(schemas.map(text => JSON.parse(text)).some(schema => schema["@type"] === "Article")).toBe(true);
    const toolLink = page.locator(`[data-guide-tool="${guide.slug}"]`);
    await expect(toolLink).toHaveAccessibleName(guide.tool.label);
    await expect(toolLink).toHaveAttribute("href", guide.tool.href);
    for (const img of await page.locator("article img").all()) {
      await img.scrollIntoViewIfNeeded();
      await expect.poll(() => img.evaluate(image => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0)).toBe(true);
    }
  }
  await context.close();
});

test("capture genuine photo edits for tutorial illustrations", async ({ page }, testInfo) => {
  test.skip(process.env.CAPTURE_GUIDE_DEMOS !== "1" || testInfo.project.name !== "desktop-chrome", "Explicit local asset preparation only");
  await mkdir("public/examples/guides", { recursive: true });
  for (const slug of ["flip-image", "invert-image", "brighten-image"]) {
    await openImage(page, slug, { name: "landscape-original.jpg", mimeType: "image/jpeg", buffer: await (await import("node:fs/promises")).readFile("public/examples/compression/landscape-original.jpg") });
    if (slug === "flip-image") await activate(page, page.locator("[data-transform-action=flip-horizontal]"));
    const action = page.getByRole("button", { name: /^(Create result|Flip image)/ }).last();
    await action.scrollIntoViewIfNeeded();
    await activate(page, action);
    const event = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download image", exact: true }).or(page.getByRole("link", { name: /^Download/ })).click();
    const download = await event;
    await copyFile((await download.path())!, `public/examples/guides/${slug}.${download.suggestedFilename().split(".").pop()}`);
  }
});
