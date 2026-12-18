import assert from "node:assert/strict";
import { getPublishedLocales, localePath, stripLocale } from "../lib/i18n/locales.ts";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { findGenericFiller, findInternalJargon } from "./seo/copy-quality.mjs";

const dist = path.resolve("dist");
const read = (file) => fs.readFileSync(path.join(dist, file), "utf8");
const exists = (file) => fs.existsSync(path.join(dist, file));
const expectedSiteOrigin = new URL(process.env.PUBLIC_SITE_URL ?? "https://safeimagetools.com").origin;
const indexNowKey = "9bc736b82c684cb5ad9fbe872c079f07";
assert.equal(read(`${indexNowKey}.txt`).trim(), indexNowKey, "the deployed IndexNow key file must match the submission key");
const isStagingBuild = process.env.PUBLIC_DEPLOYMENT_ENVIRONMENT === "staging";
function assertNoAdSense(html) {
  assert.doesNotMatch(html, /<script\b[^>]*(?:pagead2\.googlesyndication\.com|adsbygoogle\.js)/i, "AdSense scripts must not be injected");
}
const trustRoutes = ["/about", "/privacy", "/contact", "/brand", "/terms", "/faq", "/developers", "/advertise"];
const guideArticles = JSON.parse(fs.readFileSync("lib/guide-articles.json", "utf8"));
const guideRoutes = [
  "/guides",
  "/guides/image-aspect-ratios",
  "/guides/crop-vs-resize",
  "/guides/how-to-make-passport-size-photo",
  "/guides/how-to-resize-photo-for-a-form",
  ...guideArticles.map((guide) => `/guides/${guide.slug}`),
];
const expectedToolRoutes = [
  "/gemini-watermark-remover",
  "/redact-image",
  "/remove-image-metadata",
  "/exif-viewer",
  "/ai-image-detector",
  "/editor",
  "/compress-image",
  "/compress-image-to-50kb",
  "/compress-image-to-100kb",
  "/resize-image",
  "/square-image",
  "/square-image-cropper",
  "/passport-size-photo",
  "/passport-photo-maker",
  "/ai-image-detector",
  "/resize-image-1080x1920",
  "/resize-image-1920x1080",
  "/crop-image",
  "/adjust-image",
  "/image-filters",
  "/crop-image-4x5",
  "/crop-image-3x4",
  "/crop-image-4x3",
  "/crop-image-16x9",
  "/crop-image-9x16",
  "/brighten-image",
  "/image-enhancer",
  "/darken-image",
  "/grayscale-image",
  "/invert-image",
  "/sepia-filter",
  "/convert-image",
  "/jpg-to-png",
  "/png-to-jpg",
  "/jpg-to-webp",
  "/png-to-webp",
  "/webp-to-jpg",
  "/webp-to-png",
  "/heic-to-jpg",
  "/rotate-image",
  "/flip-image",
  "/background-remover",
  "/transparent-background-maker",
  "/white-background-maker",
  "/change-image-background-color",
  "/add-background-to-photo",
  "/blur-background",
];

for (const file of ["index.html", "robots.txt", "sitemap.xml", "sitemap.txt", "llms.txt", "site.webmanifest", "ads.txt"]) {
  assert.ok(exists(file), `dist/${file} is missing`);
}
assert.equal(
  read("ads.txt").trim(),
  "google.com, pub-3296648661856532, DIRECT, f08c47fec0942fa0",
  "ads.txt must contain the configured AdSense publisher entry",
);
assert.ok(!exists("sitemap-index.xml"), "legacy sitemap-index.xml must not be generated");
assert.ok(!exists("sitemap-0.xml"), "legacy sitemap-0.xml must not be generated");
assert.ok(!exists("tools.html"), "/tools must not be generated; the homepage is the tools catalogue");
for (const asset of [
  "safeimagetools-logo.png",
  "brand/safeimagetools-logo-wordmark-240.webp",
  "brand/safeimagetools-logo-wordmark-480.webp",
  "brand/safeimagetools-mark.png",
  "brand/safeimagetools-wordmark.png",
  "brand/safeimagetools-wordmark.svg",
  "brand/safeimagetools-icon.svg",
  "brand/iluvimage-wordmark.png",
  "og-image.svg",
  "favicon.ico",
  "favicon-16x16.png",
  "favicon-32x32.png",
  "apple-touch-icon.png",
  "icons/pwa-192x192.png",
  "icons/pwa-512x512.png",
  "icons/pwa-maskable-512x512.png",
  "og-image.png",
]) {
  assert.ok(exists(asset), "required production asset is missing: " + asset);
}

function pngDimensions(file) {
  const image = fs.readFileSync(path.join(dist, file));
  assert.deepEqual(
    [...image.subarray(0, 8)],
    [137, 80, 78, 71, 13, 10, 26, 10],
    `${file} must be a PNG`,
  );
  assert.equal(image.toString("ascii", 12, 16), "IHDR", `${file} must include a PNG IHDR`);
  return [image.readUInt32BE(16), image.readUInt32BE(20)];
}

for (const [file, width, height] of [
  ["safeimagetools-logo.png", 1254, 1254],
  ["brand/safeimagetools-mark.png", 192, 192],
  ["favicon-16x16.png", 16, 16],
  ["favicon-32x32.png", 32, 32],
  ["apple-touch-icon.png", 180, 180],
  ["icons/pwa-192x192.png", 192, 192],
  ["icons/pwa-512x512.png", 512, 512],
  ["icons/pwa-maskable-512x512.png", 512, 512],
  ["og-image.png", 1200, 630],
]) {
  assert.deepEqual(pngDimensions(file), [width, height], `${file} must be ${width}×${height}`);
}

for (const file of [
  "favicon-16x16.png",
  "favicon-32x32.png",
  "apple-touch-icon.png",
  "icons/pwa-192x192.png",
  "icons/pwa-512x512.png",
  "brand/safeimagetools-mark.png",
]) {
  const imagePath = path.join(dist, file);
  const metadata = await sharp(imagePath).metadata();
  const stats = await sharp(imagePath).stats();
  assert.equal(metadata.hasAlpha, true, `${file} must preserve the logo's transparent background`);
  assert.equal(stats.channels[3]?.min, 0, `${file} must contain transparent pixels around the mark`);
}

for (const [file, width, height] of [
  ["brand/safeimagetools-logo-wordmark-240.webp", 240, 68],
  ["brand/safeimagetools-logo-wordmark-480.webp", 480, 135],
]) {
  const metadata = await sharp(path.join(dist, file)).metadata();
  assert.deepEqual([metadata.width, metadata.height], [width, height], `${file} must be ${width}×${height}`);
  const outputAlphaMin = (await sharp(path.join(dist, file)).stats()).channels[3]?.min ?? 255;
  const sourceAlphaMin = (await sharp(path.join(dist, "SafeImageTools-logo_wordmark.png")).stats()).channels[3]?.min ?? 255;
  assert.equal(outputAlphaMin < 255, sourceAlphaMin < 255, `${file} must preserve the source wordmark background`);
}

const maskableStats = await sharp(path.join(dist, "icons/pwa-maskable-512x512.png")).stats();
assert.equal(maskableStats.channels[3]?.min, 255, "maskable app icon must have an opaque background");
const maskableCorner = await sharp(path.join(dist, "icons/pwa-maskable-512x512.png"))
  .extract({ left: 0, top: 0, width: 1, height: 1 })
  .removeAlpha()
  .raw()
  .toBuffer();
assert.deepEqual([...maskableCorner], [246, 246, 243], "maskable app icon background must match the app surface");

const ico = fs.readFileSync(path.join(dist, "favicon.ico"));
assert.equal(ico.readUInt16LE(0), 0, "favicon.ico must have a valid reserved field");
assert.equal(ico.readUInt16LE(2), 1, "favicon.ico must have the icon type");
const icoFrameCount = ico.readUInt16LE(4);
const icoSizes = Array.from({ length: icoFrameCount }, (_, index) => {
  const width = ico[6 + index * 16];
  return width === 0 ? 256 : width;
});
assert.deepEqual(icoSizes, [16, 32, 48], "favicon.ico must contain 16, 32, and 48px frames");

const sitemap = read("sitemap.xml");
assert.match(sitemap, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
assert.match(sitemap, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
const sitemapUrls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => url);
const routes = sitemapUrls.map((url) => new URL(url).pathname.replace(/\/$/, "") || "/").filter((route) => stripLocale(route) === route);
const batchRoutes = ["/batch-compress", "/batch-convert", "/batch-resize", "/bulk-background-remover"];
const collectionRoutes = ["/application-photo", "/bulk-tools", "/gaming-image-tools"];
const pricingRoute = "/pricing";
const sitemapToolRoutes = routes.filter(
  (route) => route !== "/" && route !== pricingRoute && !trustRoutes.includes(route) && !guideRoutes.includes(route) && !batchRoutes.includes(route) && !collectionRoutes.includes(route),
);
assert.equal(
  routes.length,
  2 + sitemapToolRoutes.length + batchRoutes.length + collectionRoutes.length + trustRoutes.length + guideRoutes.length,
  "the sitemap route count must match the homepage, pricing, tool, guide, and trust route sets",
);
assert.equal(new Set(sitemapUrls).size, sitemapUrls.length, "sitemap URLs must be unique");
assert.doesNotMatch(sitemap, /<changefreq>|<priority>/, "sitemap must not use ignored changefreq or priority tags");
const datedSitemapEntries = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/g)]
  .map(([, url, date]) => [new URL(url).pathname, date]);
const expectedGuideDates = guideArticles.filter((guide) => guide.updated)
  .map((guide) => [`/guides/${guide.slug}`, guide.updated]);
assert.deepEqual(datedSitemapEntries.sort(), expectedGuideDates.sort(), "sitemap dates must match the English guide inventory");
for (const [, date] of datedSitemapEntries) {
  assert.match(date, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(new Date(date).toISOString().slice(0, 10), date, "lastmod must be a valid calendar date");
}
assert.ok(
  sitemapUrls.every((url) => new URL(url).origin === expectedSiteOrigin),
  "sitemap must use the configured site origin",
);
assert.ok(routes.includes("/"), "sitemap must include the homepage");
assert.ok(routes.includes(pricingRoute), "sitemap must include the canonical pricing page");
for (const route of [...expectedToolRoutes, ...batchRoutes, ...collectionRoutes, ...guideRoutes, ...trustRoutes]) {
  assert.ok(routes.includes(route), "sitemap must include route: " + route);
}
assert.ok(!routes.includes("/tools"), "sitemap must not include the redirected /tools route");
for (const route of [
  "/crop-image-1x1",
  "/resize-image-1080x1080",
  "/resize-image-512x512",
  "/guides/how-to-make-a-photo-square-without-cropping",
]) {
  assert.ok(!routes.includes(route), `sitemap must not include retired square route ${route}`);
}
assert.deepEqual(
  routes.filter((route) => [
    "/square-image",
    "/square-image-cropper",
    "/resize-image-1080x1080",
    "/resize-image-512x512",
    "/guides/how-to-make-a-photo-square-without-cropping",
  ].includes(route)).sort(),
  ["/square-image", "/square-image-cropper"],
  "the sitemap must expose exactly two square-specific landing pages",
);
assert.doesNotMatch(sitemap, /localhost|127\.0\.0\.1|\[::1\]/i, "sitemap uses a local origin");

const sitemapText = read("sitemap.txt");
assert.ok(sitemapText.endsWith("\n"), "sitemap.txt must end with a newline");
assert.doesNotMatch(sitemapText, /<[^>]+>|^\s*#|\b(?:lastmod|changefreq|priority)\b/im, "sitemap.txt must contain URLs only");
const sitemapTextUrls = sitemapText.slice(0, -1).split("\n");
assert.deepEqual(sitemapTextUrls, sitemapUrls, "XML and TXT sitemaps must share the same URL inventory and order");
assert.equal(new Set(sitemapTextUrls).size, sitemapTextUrls.length, "sitemap.txt URLs must be unique");
assert.ok(
  sitemapTextUrls.every((url) => {
    const parsed = new URL(url);
    return parsed.origin === expectedSiteOrigin && parsed.protocol === "https:" && !parsed.search && !parsed.hash;
  }),
  "sitemap.txt must contain only absolute canonical site URLs",
);
assert.ok(sitemapTextUrls.includes(`${expectedSiteOrigin}/`), "sitemap.txt must include the homepage");
for (const route of [
  "/crop-image-4x5",
  "/compress-image-to-50kb",
  "/compress-image-to-100kb",
  "/guides/image-aspect-ratios",
  "/guides/crop-vs-resize",
  "/guides/how-to-make-passport-size-photo",
  "/guides/how-to-resize-photo-for-a-form",
]) {
  assert.ok(sitemapTextUrls.includes(`${expectedSiteOrigin}${route}`), "sitemap.txt must include route: " + route);
}

const homepage = read("index.html");
const popularTools = homepage.match(/<section\b[^>]*data-popular-section[^>]*>[\s\S]*?<\/section>/)?.[0] ?? "";
assert.match(popularTools, /<a\b[^>]*href="\/resize-cm-mm"[^>]*>Resize in cm or mm<\/a>/, "Popular tools should link to the cm/mm resizer in the English production build");
assert.match(homepage, /data-brand-placement="header"[^>]*><svg[^>]*viewBox="0 0 80 80"[^>]*aria-hidden="true"[\s\S]*?<span>SafeImageTools<\/span>/);
const homepageMarkdown = read("agent-markdown/index.md");
assert.match(homepageMarkdown, /^---\ntitle: "Free Online Image Editor – Resize, Compress & Convert"/);
assert.match(homepageMarkdown, /^# Free online image editor — resize, compress and convert images$/m);
assert.match(homepageMarkdown, new RegExp(`^source: "${expectedSiteOrigin.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/"$`, "m"));
assert.doesNotMatch(homepageMarkdown, /<script|<nav|<footer|astro-island/i);
assert.ok(homepageMarkdown.length < homepage.length / 3, "Markdown must be substantially leaner than HTML");
for (const route of ["account", "sign-in", "sign-up", "subscribe", "forgot-password", "reset-password", "billing/success", "404", "advertise/portal", "advertise/admin"]) {
  assert.equal(exists(`agent-markdown/${route}.md`), false, `${route} must not have a public Markdown asset`);
}
assert.match(read("agent-markdown/pricing.md"), /200 credits each month/);
assert.match(homepage, /<title>Free Online Image Editor – Resize, Compress &amp; Convert<\/title>/);
assert.match(homepage, /<h1\b[^>]*>Free online image editor — (?:<span>)?resize, compress and convert images(?:<\/span>)?<\/h1>/);
assert.ok(homepage.indexOf("<h1") < homepage.indexOf("<h2"), "homepage H1 must precede section headings in source order");
assert.match(homepage, /Free everyday image tools with no watermarks/);
assert.match(homepage, /Are these image tools free\?/);
assert.doesNotMatch(homepage, /<h2[^>]*>Choose a tool<\/h2>/, "homepage must not repeat the tool directory heading");
assert.doesNotMatch(homepage, /Choose the exact edit you need, or open the full editor\./, "homepage must not repeat the tool directory intro");
const homepageImageTags = [...homepage.matchAll(/<img\b[^>]*>/g)].map(([tag]) => tag);
const highPriorityHomepageImages = homepageImageTags.filter((tag) => tag.includes('fetchpriority="high"'));
assert.equal(highPriorityHomepageImages.length, 1, "homepage must contain exactly one high-priority image");
assert.equal(homepageImageTags.filter((tag) => tag.includes('loading="eager"')).length, 1, "only the editor preview should load eagerly");
assert.match(highPriorityHomepageImages[0], /src="\/tools\/thumbnails\/editor\.webp"/);
assert.match(highPriorityHomepageImages[0], /loading="eager"/);
assert.match(highPriorityHomepageImages[0], /decoding="async"/);
assert.doesNotMatch(homepage, /images\.unsplash\.com/, "homepage must not request Unsplash images");
const editorCardStart = homepage.indexOf('data-catalogue-tool="/editor"');
assert.notEqual(editorCardStart, -1, "editor must remain the first homepage card");
const editorCardEnd = homepage.indexOf("</a>", editorCardStart);
const editorCard = homepage.slice(editorCardStart, editorCardEnd);
assert.equal((editorCard.match(/<img\b/g) ?? []).length, 1, "editor card must contain one image");
assert.equal((editorCard.match(/fetchpriority="high"/g) ?? []).length, 1, "editor card must own the high-priority image");
assert.match(editorCard, /<source\b[^>]*type="image\/avif"[^>]*srcset="\/tools\/thumbnails\/editor-384\.avif 384w, \/tools\/thumbnails\/editor\.avif 720w"/);
await import("./verify-tool-thumbnails.mjs");
assert.doesNotMatch(homepage, /ImageEditor\./, "homepage should not ship the editor island");
assert.match(homepage, /<meta name="application-name" content="SafeImageTools"/);
assert.match(homepage, /<meta property="og:site_name" content="SafeImageTools"/);
assert.ok(homepage.includes('<meta property="og:image" content="' + expectedSiteOrigin + '/og-image.png?v=2"'));
assert.match(homepage, /<meta property="og:image:width" content="1200"/);
assert.match(homepage, /<meta property="og:image:height" content="630"/);
assert.match(homepage, /<meta name="twitter:card" content="summary_large_image"/);
assert.match(homepage, /<link rel="manifest" href="\/site\.webmanifest\?v=3"/);
assert.match(homepage, /<link rel="icon" type="image\/svg\+xml" href="\/brand\/safeimagetools-icon\.svg\?v=3"/);
assert.match(homepage, /<link rel="icon" type="image\/x-icon" href="\/favicon\.ico\?v=3" sizes="16x16 32x32 48x48"/);
assert.match(homepage, /<link rel="apple-touch-icon" sizes="180x180" href="\/apple-touch-icon\.png\?v=3"/);
assert.ok(homepage.includes('<link rel="sitemap" href="' + expectedSiteOrigin + '/sitemap.xml"'));
assert.match(homepage, /"@type":"WebSite"/, "homepage is missing WebSite JSON-LD");
assert.match(homepage, /"@type":"WebApplication"/, "homepage is missing WebApplication JSON-LD");
assert.match(homepage, /"@type":"Organization"/, "homepage is missing Organization JSON-LD");
assert.ok(homepage.includes('"@id":"' + expectedSiteOrigin + '/#logo","url":"' + expectedSiteOrigin + '/safeimagetools-logo.png"'), "Organization logo must use the master image mark");
assert.match(homepage, /"name":"Sekora Studios"/, "homepage is missing the operator identity");
assert.match(homepage, /"name":"SafeImageTools"/, "homepage is missing the SafeImageTools product identity");
assert.match(homepage, /"email":"safeimagetools@proton\.me"/, "homepage is missing the support email in Organization JSON-LD");
assert.ok(homepage.includes('"publisher":{"@id":"' + expectedSiteOrigin + '/#organization"}'), "WebSite must reference the Organization entity");
assert.doesNotMatch(homepage, /"@type":"FAQPage"/, "homepage must not emit unsupported FAQPage JSON-LD");
assert.doesNotMatch(homepage, /"@type":"BreadcrumbList"/, "homepage should not emit a one-item breadcrumb schema");
assert.doesNotMatch(homepage, /"alternateName":"iloveimg\.fun"/);
assert.match(homepage, /"applicationCategory":"MultimediaApplication"/);
assert.match(homepage, /"isAccessibleForFree":true/);
assertNoAdSense(homepage);
for (const section of ["How to use this tool", "Best for", "Privacy", "Limitations", "Questions"]) {
  assert.ok(homepage.includes(section), "homepage is missing static section: " + section);
}
const homepageFooter = homepage.match(/<footer\b[\s\S]*?<\/footer>/)?.[0];
assert.ok(homepageFooter, "homepage is missing the full-width site footer");
for (const route of sitemapToolRoutes) {
  assert.match(homepage, new RegExp(`href="${route.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`), `homepage is missing tool link: ${route}`);
}
for (const category of ["Editor", "Compress", "Resize", "Crop", "Adjustments", "Filters", "Convert", "Transform", "AI image tools"]) {
  assert.match(homepageFooter, new RegExp(`>${category}</a>`), `footer is missing compact tool category link: ${category}`);
}
assert.doesNotMatch(homepageFooter, /href="\/resize-image"/, "footer must not repeat the full tool directory");
assert.match(homepageFooter, /href="\/brand"[^>]*>Brand &amp; assets<\/a>/, "footer is missing the Brand & assets link");
assert.match(homepageFooter, /href="\/guides"[^>]*>Guides<\/a>/, "footer is missing the Guides link");
assert.match(homepage, /id="launch-directories-heading"/, "homepage is missing the launch directory badges section");
assert.doesNotMatch(homepage, /<h2[^>]*>Related tools<\/h2>/, "tool pages must use the site footer instead of Related tools sections");

const cropPage = read("crop-image.html");
assert.match(cropPage, /Select image/, "tool page must expose the upload action in static HTML");
assert.doesNotMatch(cropPage, /id="launch-directories-heading"/, "launch directory badges must only appear on the homepage");
assert.doesNotMatch(cropPage, /nicklaunches\.com|startupfa\.me|smollaunch\.com|huzzler\.so|usefulshelf\.co|saasbison\.com|foundrlist\.com|startupbase\.io|fazier\.com|findly\.tools|sumodir\.com/, "tool page footer must not repeat launch directory badges");
assert.doesNotMatch(cropPage, /Try sample/i, "tool page must not expose a sample-image CTA");
assert.doesNotMatch(cropPage, /Download image/i, "download must be a post-export client state");

for (const [file, mode, siblingPath, siblingLabel] of [
  ["rotate-image.html", "rotate", "/flip-image", "Open Flip Image"],
  ["flip-image.html", "flip", "/rotate-image", "Open Rotate Image"],
]) {
  const html = read(file);
  assert.match(html, new RegExp(`data-transform-mode="${mode}"`), `${file} is missing its route-specific transform mode`);
  assert.match(html, new RegExp(`href="${siblingPath}"[^>]*>[\\s\\S]*?${siblingLabel}`), `${file} is missing its contextual sibling-tool link`);
  assert.match(html, /animated[\s\S]{0,80}GIFs[\s\S]{0,40}use the first frame/i, `${file} must disclose animated GIF flattening near upload`);
  assert.match(html, /SVG[\s\S]{0,40}inputs are rasterized on export/i, `${file} must disclose SVG rasterization`);
  assert.equal(html.includes('"name":"Tools","item":"' + expectedSiteOrigin + '/"'), false, file + " has a duplicate homepage breadcrumb");
}

for (const [file, parentPath, familyLabel] of [
  ["square-image-cropper.html", "/crop-image", "Crop"],
  ["crop-image-4x5.html", "/crop-image", "Crop"],
  ["crop-image-3x4.html", "/crop-image", "Crop"],
  ["crop-image-4x3.html", "/crop-image", "Crop"],
  ["crop-image-16x9.html", "/crop-image", "Crop"],
  ["crop-image-9x16.html", "/crop-image", "Crop"],
  ["brighten-image.html", "/adjust-image", "Adjustments"],
  ["image-enhancer.html", "/adjust-image", "Adjustments"],
  ["darken-image.html", "/adjust-image", "Adjustments"],
  ["grayscale-image.html", "/image-filters", "Filters"],
  ["invert-image.html", "/image-filters", "Filters"],
  ["sepia-filter.html", "/image-filters", "Filters"],
  ["resize-image-1080x1920.html", "/resize-image", "Resize"],
  ["resize-image-1920x1080.html", "/resize-image", "Resize"],
  ["jpg-to-png.html", "/convert-image", "Convert"],
  ["png-to-jpg.html", "/convert-image", "Convert"],
  ["jpg-to-webp.html", "/convert-image", "Convert"],
  ["png-to-webp.html", "/convert-image", "Convert"],
  ["webp-to-jpg.html", "/convert-image", "Convert"],
  ["webp-to-png.html", "/convert-image", "Convert"],
]) {
  const html = read(file);
  assert.match(
    html,
    new RegExp(`aria-label="Breadcrumb"[\\s\\S]*href="${parentPath}"[\\s\\S]*>${familyLabel}<\\/a>`),
    file + " is missing its registry-derived family breadcrumb",
  );
}

const catalogue = homepage;
assert.match(catalogue, /data-popular-section/, "catalogue must provide a popular tools section");
assert.match(catalogue, /data-filter-results-section/, "catalogue must provide an accessible filtered-results section");
const catalogueSlugs = [...catalogue.matchAll(/data-catalogue-tool="([^"]+)"/g)].map(([, slug]) => slug);
const popularSectionMarker = catalogue.indexOf('aria-labelledby="popular-tools-heading"');
const firstPopularCard = catalogue.slice(popularSectionMarker).match(/data-catalogue-tool="([^"]+)"/)?.[1];
assert.equal(firstPopularCard, "/editor", "editor must remain the first popular homepage catalogue card");
const hotSectionHtml = catalogue.slice(0, popularSectionMarker);
const hotSlugs = [...hotSectionHtml.matchAll(/data-catalogue-tool="([^"]+)"/g)].map(([, slug]) => slug);
assert.ok(hotSlugs.every((slug) => sitemapToolRoutes.includes(slug)), "hot catalogue cards must point to indexable tool routes");
assert.ok(hotSlugs.length <= 4, "the hot section stays a small curated set");
const popularSectionStart = catalogue.indexOf('aria-labelledby="popular-tools-heading"');
const categorySectionStart = catalogue.indexOf("data-all-categories", popularSectionStart);
const popularSectionHtml = catalogue.slice(popularSectionStart, categorySectionStart);
assert.equal((popularSectionHtml.match(/data-catalogue-tool=/g) ?? []).length, 5, "the popular tools section must show five tools");
const indexableToolRoutes = sitemapToolRoutes;
assert.ok(indexableToolRoutes.length > 0, "the sitemap must expose at least one indexable tool");
assert.equal(
  catalogueSlugs.length,
  new Set(catalogueSlugs).size,
  "catalogue must contain one card per tool route",
);
assert.deepEqual(
  [...new Set(catalogueSlugs)].sort(),
  [...indexableToolRoutes, ...batchRoutes].sort(),
  "catalogue cards must match the current indexable tool routes",
);
for (const slug of catalogueSlugs) {
  assert.ok(routes.includes(slug), "catalogue card points to a non-indexable route: " + slug);
}
const primaryCatalogueRoutes = new Set([
  ...batchRoutes,
  "/bulk-crop",
  "/bulk-watermark",
  "/watermark-image",
  "/gemini-watermark-remover",
  "/redact-image",
  "/remove-image-metadata",
  "/exif-viewer",
  "/ai-image-detector",
  "/editor",
  "/compress-image",
  "/resize-image",
  "/crop-image",
  "/adjust-image",
  "/image-filters",
  "/convert-image",
  "/rotate-image",
  "/flip-image",
  "/background-remover",
  "/transparent-background-maker",
  "/white-background-maker",
  "/change-image-background-color",
  "/add-background-to-photo",
  "/blur-background",
  "/gta-6-thumbnail-maker",
  "/gta-6-wallpaper-maker",
  "/gta-6-screenshot-compressor",
  "/discord-image-compressor",
  "/4k-screenshot-resizer",
  "/gaming-screenshot-enhancer",
  "/gta-online-crew-emblem-resizer",
  "/gaming-avatar-cropper",
  "/fivem-server-logo-resizer",
  "/fivem-loading-screen-resizer",
  "/gta-6-filters",
  "/gta-wasted-banner",
]);
for (const route of [...indexableToolRoutes, ...batchRoutes]) {
  const marker = `data-catalogue-tool="${route}"`;
  const markerIndex = homepage.indexOf(marker);
  assert.notEqual(markerIndex, -1, route + " is missing its catalogue card");
  const cardStart = homepage.lastIndexOf("<a", markerIndex);
  const cardEnd = homepage.indexOf("</a>", markerIndex);
  const card = homepage.slice(cardStart, cardEnd);
  const cardTag = homepage.slice(cardStart, homepage.indexOf(">", cardStart) + 1);
  if (primaryCatalogueRoutes.has(route)) {
    assert.match(card, /data-catalogue-primary="true"/, route + " must remain a primary catalogue tool");
  } else {
    assert.match(card, /data-catalogue-primary="false"/, route + " must be marked as a category variant");
  }
  assert.doesNotMatch(cardTag, /\shidden(?:=|\s|>)/, route + " must remain available in the All catalogue");
  assert.match(cardTag, /data-catalogue-group="[^"]+"/, route + " must belong to a category group");
}
assert.match(homepage, /data-tool-filter="bulk"/, "the catalogue must expose the Bulk filter");
for (const route of ["/bulk-crop", "/bulk-watermark"]) {
  const markerIndex = homepage.indexOf(`data-catalogue-tool="${route}"`);
  const cardStart = homepage.lastIndexOf("<a", markerIndex);
  const cardTag = homepage.slice(cardStart, homepage.indexOf(">", cardStart) + 1);
  assert.match(cardTag, /data-catalogue-family="bulk"/, `${route} must appear in the Bulk filter`);
  assert.match(cardTag, /data-catalogue-primary="true"/, `${route} must remain a primary tool card`);
}
for (const [slug, variant, effect] of [
  ["/exif-viewer", "metadata-viewer", "Details shown"],
  ["/passport-photo-maker", "passport", "300 PPI"],
  ["/crop-image-4x5", "4:5", "aspect-\\[4/5\\]"],
  ["/crop-image-3x4", "3:4", "aspect-\\[3/4\\]"],
  ["/crop-image-4x3", "4:3", "aspect-\\[4/3\\]"],
  ["/crop-image-16x9", "16:9", "aspect-\\[16/9\\]"],
  ["/crop-image-9x16", "9:16", "aspect-\\[9/16\\]"],
  ["/darken-image", "brightness--28", "brightness\\(0\\.72\\)"],
  ["/grayscale-image", "grayscale", "grayscale\\(1\\)"],
  ["/invert-image", "invert", "invert\\(1\\)"],
  ["/compress-image", "compression", "Smaller file"],
  ["/compress-image-to-50kb", "compression-50kb", "50 KB"],
  ["/compress-image-to-100kb", "compression-100kb", "100 KB"],
  ["/resize-image", "resize", "resize-image\\.webp"],
  ["/resize-image-1080x1920", "resize-1080x1920", "1080 × 1920"],
  ["/resize-image-1920x1080", "resize-1920x1080", "1920 × 1080"],
  ["/convert-image", "conversion", "Input"],
  ["/jpg-to-png", "conversion-jpeg-to-png", "JPG"],
  ["/png-to-jpg", "conversion-png-to-jpeg", "PNG"],
  ["/jpg-to-webp", "conversion-jpeg-to-webp", "JPG"],
  ["/png-to-webp", "conversion-png-to-webp", "PNG"],
  ["/webp-to-jpg", "conversion-webp-to-jpeg", "WebP"],
  ["/webp-to-png", "conversion-webp-to-png", "WebP"],
  ["/rotate-image", "transform", "Rotate"],
  ["/flip-image", "transform-flip", "↔"],
  ["/background-remover", "portrait-ai-remove-background", "background-remover\\.webp"],
  ["/blur-background", "portrait-ai-blur-background", "blur-background\\.webp"],
]) {
  const cardStart = catalogue.indexOf(`data-catalogue-tool="${slug}"`);
  assert.notEqual(cardStart, -1, slug + " is missing its catalogue card");
  const cardEnd = catalogue.indexOf("</a>", cardStart);
  const card = catalogue.slice(cardStart, cardEnd);
  assert.match(card, new RegExp(`data-demo-variant="${variant.replace(":", "\\:")}"`), slug + " uses the wrong demo variant");
  const thumbnailPath = `/tools/thumbnails${slug}.webp`;
  if (card.includes(`src="${thumbnailPath}"`)) {
    // Raster examples replace the old text/CSS demos; verify the exact tool asset.
    assert.match(card, /<picture><source\b[^>]*type="image\/avif"/, slug + " must retain responsive AVIF delivery");
  } else {
    assert.match(card, new RegExp(effect), slug + " does not visually demonstrate its real effect or ratio");
  }
}

// Every thumbnail referenced by the catalogue must be present in the release,
// with the same bytes as the reviewed source asset.
for (const asset of new Set([...homepage.matchAll(/src="(\/tools\/thumbnails\/[^"?]+\.webp)"/g)].map(match => match[1]))) {
  const relative = asset.slice(1);
  assert.ok(exists(relative), `missing catalogue thumbnail: ${asset}`);
  assert.deepEqual(fs.readFileSync(path.join(dist, relative)), fs.readFileSync(path.join("public", relative)), `stale catalogue thumbnail: ${asset}`);
}

const newUtilityThumbnailSlugs = [
  "bulk-crop", "image-to-avif", "blur-face", "resize-pixels-kb", "signature-resizer",
  "combine-images", "resize-cm-mm", "circle-crop", "photo-collage", "watermark-image",
  "bulk-watermark", "image-to-pdf", "pdf-to-image", "favicon-generator", "og-image-generator",
  "image-to-base64", "gif-maker", "video-to-gif", "compress-gif",
];
let totalUtilityThumbnailBytes = 0;
for (const slug of newUtilityThumbnailSlugs) {
  const asset = `/tools/thumbnails/${slug}.webp`;
  const cardStart = homepage.indexOf(`data-catalogue-tool="/${slug}"`);
  assert.notEqual(cardStart, -1, `${slug} must have a homepage catalogue card`);
  const cardEnd = homepage.indexOf("</a>", cardStart);
  const imageTag = homepage.slice(cardStart, cardEnd).match(/<img\b[^>]*>/)?.[0];
  assert.ok(imageTag, `${slug} must render its illustration as a real image`);
  for (const attribute of [`src="${asset}"`, 'width="720"', 'height="405"', 'loading="lazy"', 'decoding="async"']) {
    assert.ok(imageTag.includes(attribute), `${slug} thumbnail must retain ${attribute}`);
  }
  const file = path.join(dist, asset.slice(1));
  const stat = fs.statSync(file);
  const metadata = await sharp(file).metadata();
  assert.equal(metadata.format, "webp", `${slug} thumbnail must be WebP`);
  assert.deepEqual([metadata.width, metadata.height], [720, 405], `${slug} thumbnail must match catalogue dimensions`);
  assert.ok(stat.size <= 40 * 1024, `${slug} thumbnail must stay at or below 40 KiB`);
  totalUtilityThumbnailBytes += stat.size;
}
assert.ok(totalUtilityThumbnailBytes <= 512_000, "new utility thumbnails must stay under the combined 512 KB budget");

const expectedTitles = new Map([
  ["/gemini-watermark-remover", "Gemini Watermark Remover Online | SafeImageTools"],
  ["/redact-image", "Redact Images Online for Free | SafeImageTools"],
  ["/remove-image-metadata", "Remove EXIF Data &amp; Photo Metadata Online | SafeImageTools"],
  ["/exif-viewer", "Free EXIF Viewer - View Photo Metadata Online | SafeImageTools"],
  ["/editor", "Online Image Editor - Edit Images for Free | SafeImageTools"],
  ["/compress-image", "Compress Image Online – Free KB Compressor | SafeImageTools"],
  ["/compress-image-to-50kb", "Compress Image to 50KB Online | SafeImageTools"],
  ["/compress-image-to-100kb", "Compress Image to 100KB Online | SafeImageTools"],
  ["/resize-image", "Resize Image Online for Free | SafeImageTools"],
  ["/square-image", "Square Image Maker – Make Any Image Square Online"],
  ["/square-image-cropper", "Square Image Cropper – Crop Images to 1:1 Online"],
  ["/passport-size-photo", "Passport Photo Cropper: 600 × 600 pixels | SafeImageTools"],
  ["/passport-photo-maker", "Passport Photo Maker: Print Sheets at 300 PPI | SafeImageTools"],
  ["/ai-image-detector", "AI Image Detector Online - Local Neural Analysis | SafeImageTools"],
  ["/resize-image-1080x1920", "Resize Image to 1080x1920 Online | SafeImageTools"],
  ["/resize-image-1920x1080", "Resize Image to 1920x1080 Online | SafeImageTools"],
  ["/crop-image", "Crop Image Online for Free | SafeImageTools"],
  ["/adjust-image", "Adjust Image Online for Free | SafeImageTools"],
  ["/image-filters", "Free Online Photo Filters | SafeImageTools"],
  ["/crop-image-4x5", "Crop Image to 4:5 Online | SafeImageTools"],
  ["/crop-image-3x4", "Crop Image to 3:4 Online | SafeImageTools"],
  ["/crop-image-4x3", "Crop Image to 4:3 Online | SafeImageTools"],
  ["/crop-image-16x9", "Crop Image to 16:9 Online | SafeImageTools"],
  ["/crop-image-9x16", "Crop Image to 9:16 Online | SafeImageTools"],
  ["/brighten-image", "Brighten Image Online for Free | SafeImageTools"],
  ["/image-enhancer", "Manual Image Enhancer Online | SafeImageTools"],
  ["/batch-convert", "Batch Image Converter Online | SafeImageTools"],
  ["/darken-image", "Darken Image Online for Free | SafeImageTools"],
  ["/grayscale-image", "Make an Image Grayscale Online | SafeImageTools"],
  ["/invert-image", "Invert Image Colors Online for Free | SafeImageTools"],
  ["/sepia-filter", "Free Online Sepia Filter | SafeImageTools"],
  ["/convert-image", "Convert Image Online for Free | SafeImageTools"],
  ["/heic-to-jpg", "HEIC to JPG Converter – Free &amp; Private | SafeImageTools"],
  ["/jpg-to-pdf", "JPG to PDF Converter – Free Online | SafeImageTools"],
  ["/png-to-pdf", "PNG to PDF Converter – Free Online | SafeImageTools"],
  ["/pdf-to-jpg", "PDF to JPG Converter – Free Online | SafeImageTools"],
  ["/pdf-to-png", "PDF to PNG Converter – Free Online | SafeImageTools"],
  ["/jpg-to-png", "JPG to PNG Converter - Convert Images Online | SafeImageTools"],
  ["/png-to-jpg", "PNG to JPG Converter - Convert Images Online | SafeImageTools"],
  ["/jpg-to-webp", "JPG to WebP Converter - Convert Images Online | SafeImageTools"],
  ["/png-to-webp", "PNG to WebP Converter - Convert Images Online | SafeImageTools"],
  ["/webp-to-jpg", "WebP to JPG Converter - Convert Images Online | SafeImageTools"],
  ["/webp-to-png", "WebP to PNG Converter – Free Online | SafeImageTools"],
  ["/rotate-image", "Rotate Image Online - 90°, 180° or 270° | SafeImageTools"],
  ["/flip-image", "Flip Image Online - Horizontal or Vertical | SafeImageTools"],
  ["/background-remover", "Remove Image Background – Free AI Preview | SafeImageTools"],
  ["/transparent-background-maker", "Transparent Background Maker | SafeImageTools"],
  ["/white-background-maker", "White Background Maker for Photos | SafeImageTools"],
  ["/change-image-background-color", "Change Image Background Color | SafeImageTools"],
  ["/add-background-to-photo", "Add a Background to a Photo | SafeImageTools"],
  ["/blur-background", "Blur Photo Background Online Free | SafeImageTools"],
]);
const expectedApplicationNames = new Map([
  ["/gemini-watermark-remover", "Gemini watermark remover | SafeImageTools"],
  ["/redact-image", "Redact Image | SafeImageTools"],
  ["/remove-image-metadata", "Remove Metadata | SafeImageTools"],
  ["/exif-viewer", "EXIF Viewer | SafeImageTools"],
  ["/editor", "Image Editor | SafeImageTools"],
  ["/compress-image", "Compress Image | SafeImageTools"],
  ["/compress-image-to-50kb", "Compress Image to 50KB | SafeImageTools"],
  ["/compress-image-to-100kb", "Compress Image to 100KB | SafeImageTools"],
  ["/resize-image", "Resize Image | SafeImageTools"],
  ["/square-image", "Make an Image Square | SafeImageTools"],
  ["/square-image-cropper", "Square Image Cropper | SafeImageTools"],
  ["/passport-size-photo", "Passport Photo Cropper | SafeImageTools"],
  ["/passport-photo-maker", "Passport Photo Maker | SafeImageTools"],
  ["/ai-image-detector", "AI Image Detector | SafeImageTools"],
  ["/resize-image-1080x1920", "Resize to 1080 × 1920 | SafeImageTools"],
  ["/resize-image-1920x1080", "Resize to 1920 × 1080 | SafeImageTools"],
  ["/crop-image", "Crop Image | SafeImageTools"],
  ["/adjust-image", "Adjust Image | SafeImageTools"],
  ["/image-filters", "Image Filters | SafeImageTools"],
  ["/crop-image-4x5", "Crop Image to 4:5 | SafeImageTools"],
  ["/crop-image-3x4", "Crop Image to 3:4 | SafeImageTools"],
  ["/crop-image-4x3", "Crop Image to 4:3 | SafeImageTools"],
  ["/crop-image-16x9", "Crop Image to 16:9 | SafeImageTools"],
  ["/crop-image-9x16", "Crop Image to 9:16 | SafeImageTools"],
  ["/brighten-image", "Brighten Image | SafeImageTools"],
  ["/image-enhancer", "Image Enhancer | SafeImageTools"],
  ["/darken-image", "Darken Image | SafeImageTools"],
  ["/grayscale-image", "Grayscale Image | SafeImageTools"],
  ["/invert-image", "Invert Image | SafeImageTools"],
  ["/sepia-filter", "Sepia Filter | SafeImageTools"],
  ["/convert-image", "Convert Image | SafeImageTools"],
  ["/heic-to-jpg", "HEIC to JPG | SafeImageTools"],
  ["/jpg-to-pdf", "JPG to PDF | SafeImageTools"],
  ["/png-to-pdf", "PNG to PDF | SafeImageTools"],
  ["/pdf-to-jpg", "PDF to JPG | SafeImageTools"],
  ["/pdf-to-png", "PDF to PNG | SafeImageTools"],
  ["/jpg-to-png", "JPG to PNG | SafeImageTools"],
  ["/png-to-jpg", "PNG to JPG | SafeImageTools"],
  ["/jpg-to-webp", "JPG to WebP | SafeImageTools"],
  ["/png-to-webp", "PNG to WebP | SafeImageTools"],
  ["/webp-to-jpg", "WebP to JPG | SafeImageTools"],
  ["/webp-to-png", "WebP to PNG | SafeImageTools"],
  ["/rotate-image", "Rotate Image | SafeImageTools"],
  ["/flip-image", "Flip Image | SafeImageTools"],
  ["/background-remover", "Background Remover | SafeImageTools"],
  ["/transparent-background-maker", "Transparent Background Maker | SafeImageTools"],
  ["/white-background-maker", "White Background Maker | SafeImageTools"],
  ["/change-image-background-color", "Change Image Background Color | SafeImageTools"],
  ["/add-background-to-photo", "Add Background to Photo | SafeImageTools"],
  ["/blur-background", "Blur Photo Background | SafeImageTools"],
]);
const focusedStateExpectations = new Map([
  [
    "/compress-image",
    [
      "&quot;activeTool&quot;:[0,&quot;compress&quot;]",
      "&quot;operation&quot;:[0,&quot;compression&quot;]",
      "&quot;allowedTools&quot;:[1,[[0,&quot;compress&quot;]]]",
    ],
  ],
  [
    "/compress-image-to-50kb",
    [
      "&quot;activeTool&quot;:[0,&quot;compress&quot;]",
      "&quot;operation&quot;:[0,&quot;compression&quot;]",
      "&quot;allowedTools&quot;:[1,[[0,&quot;compress&quot;]]]",
      "&quot;compressionTargetKb&quot;:[0,50]",
      "&quot;compressionTargetBytes&quot;:[0,50000]",
    ],
  ],
  [
    "/compress-image-to-100kb",
    [
      "&quot;activeTool&quot;:[0,&quot;compress&quot;]",
      "&quot;operation&quot;:[0,&quot;compression&quot;]",
      "&quot;allowedTools&quot;:[1,[[0,&quot;compress&quot;]]]",
      "&quot;compressionTargetKb&quot;:[0,100]",
      "&quot;compressionTargetBytes&quot;:[0,100000]",
    ],
  ],
  [
    "/resize-image",
    [
      "&quot;activeTool&quot;:[0,&quot;resize&quot;]",
      "&quot;operation&quot;:[0,&quot;resize&quot;]",
      "&quot;allowedTools&quot;:[1,[[0,&quot;resize&quot;]]]",
    ],
  ],
  [
    "/square-image",
    [
      "&quot;activeTool&quot;:[0,&quot;resize&quot;]",
      "&quot;operation&quot;:[0,&quot;resize&quot;]",
      "&quot;allowedTools&quot;:[1,[[0,&quot;resize&quot;]]]",
      "&quot;defaultResizeDimensions&quot;:[0,{&quot;width&quot;:[0,1080],&quot;height&quot;:[0,1080]}]",
      "&quot;resizeMode&quot;:[0,&quot;fit&quot;]",
      "&quot;squareOutput&quot;:[0,true]",
    ],
  ],
  [
    "/square-image-cropper",
    [
      "&quot;activeTool&quot;:[0,&quot;crop&quot;]",
      "&quot;operation&quot;:[0,&quot;crop&quot;]",
      "&quot;lockedAspectRatio&quot;:[0,&quot;1:1&quot;]",
    ],
  ],
  [
    "/passport-size-photo",
    [
      "&quot;activeTool&quot;:[0,&quot;crop&quot;]",
      "&quot;operation&quot;:[0,&quot;resize&quot;]",
      "&quot;allowedTools&quot;:[1,[[0,&quot;crop&quot;]]]",
    ],
  ],
  [
    "/resize-image-1080x1920",
    [
      "&quot;activeTool&quot;:[0,&quot;resize&quot;]",
      "&quot;operation&quot;:[0,&quot;resize&quot;]",
      "&quot;allowedTools&quot;:[1,[[0,&quot;resize&quot;]]]",
    ],
  ],
  [
    "/resize-image-1920x1080",
    [
      "&quot;activeTool&quot;:[0,&quot;resize&quot;]",
      "&quot;operation&quot;:[0,&quot;resize&quot;]",
      "&quot;allowedTools&quot;:[1,[[0,&quot;resize&quot;]]]",
    ],
  ],
  [
    "/crop-image-16x9",
    [
      "&quot;activeTool&quot;:[0,&quot;crop&quot;]",
      "&quot;aspectRatio&quot;:[0,&quot;16:9&quot;]",
      "&quot;lockedAspectRatio&quot;:[0,&quot;16:9&quot;]",
    ],
  ],
  [
    "/crop-image-4x5",
    [
      "&quot;activeTool&quot;:[0,&quot;crop&quot;]",
      "&quot;aspectRatio&quot;:[0,&quot;4:5&quot;]",
      "&quot;lockedAspectRatio&quot;:[0,&quot;4:5&quot;]",
      "&quot;allowedAspectRatios&quot;:[1,[[0,&quot;4:5&quot;]]]",
    ],
  ],
  [
    "/crop-image-3x4",
    [
      "&quot;activeTool&quot;:[0,&quot;crop&quot;]",
      "&quot;aspectRatio&quot;:[0,&quot;3:4&quot;]",
      "&quot;lockedAspectRatio&quot;:[0,&quot;3:4&quot;]",
      "&quot;allowedAspectRatios&quot;:[1,[[0,&quot;3:4&quot;]]]",
    ],
  ],
  [
    "/crop-image-4x3",
    [
      "&quot;activeTool&quot;:[0,&quot;crop&quot;]",
      "&quot;aspectRatio&quot;:[0,&quot;4:3&quot;]",
      "&quot;lockedAspectRatio&quot;:[0,&quot;4:3&quot;]",
      "&quot;allowedAspectRatios&quot;:[1,[[0,&quot;4:3&quot;]]]",
    ],
  ],
  [
    "/crop-image-9x16",
    [
      "&quot;activeTool&quot;:[0,&quot;crop&quot;]",
      "&quot;aspectRatio&quot;:[0,&quot;9:16&quot;]",
      "&quot;lockedAspectRatio&quot;:[0,&quot;9:16&quot;]",
    ],
  ],
  [
    "/grayscale-image",
    [
      "&quot;activeTool&quot;:[0,&quot;filters&quot;]",
      "&quot;filterId&quot;:[0,&quot;grayscale&quot;]",
      "&quot;filterIds&quot;:[1,[[0,&quot;grayscale&quot;]]]",
    ],
  ],
  [
    "/invert-image",
    [
      "&quot;activeTool&quot;:[0,&quot;filters&quot;]",
      "&quot;filterId&quot;:[0,&quot;invert&quot;]",
      "&quot;filterIds&quot;:[1,[[0,&quot;invert&quot;]]]",
    ],
  ],
  [
    "/darken-image",
    [
      "&quot;activeTool&quot;:[0,&quot;adjustments&quot;]",
      "&quot;brightness&quot;:[0,-28]",
      "&quot;adjustmentKeys&quot;:[1,[[0,&quot;brightness&quot;]]]",
    ],
  ],
]);
const seenTitles = new Map();
const seenDescriptions = new Map();
const seenH1s = new Map();
const seenUploadHeadings = new Map();
const expectedCoreDescriptions = new Map([
  [
    "/editor",
    "Edit images online for free without uploading them. Crop, adjust, filter, draw, add text, and download as PNG, JPG, or WebP.",
  ],
  [
    "/resize-image",
    "Resize an image to exact pixel dimensions in your browser. Crop to fill, fit without cropping, or choose to stretch the image, then download PNG, JPG, or WebP.",
  ],
  [
    "/crop-image",
    "Crop freely or lock an image to 1:1, 4:5, 3:4, 4:3, 16:9, 3:2, 2:3, or 9:16. Adjust the frame in your browser and export as PNG, JPG, or WebP.",
  ],
  [
    "/adjust-image",
    "Adjust brightness, contrast, exposure, saturation, color, and sharpness in your browser, then download as PNG, JPG, or WebP.",
  ],
  [
    "/image-filters",
    "Apply grayscale, sepia, vintage, vivid, and other photo filters in your browser, then download the result as PNG, JPG, or WebP.",
  ],
]);
const pageEntries = routes.map((route) => ({
  route,
  file: route === "/" ? "index.html" : route.slice(1) + ".html",
}));

for (const { route, file } of pageEntries) {
  assert.ok(exists(file), "sitemap route is missing generated HTML: " + route);
  const html = read(file);
  const title = html.match(/<title>([^<]+)<\/title>/)?.[1];
  const description = html.match(/<meta name="description" content="([^"]+)"/)?.[1];
  const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
  const h1 = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/)?.[1]?.replace(/<[^>]+>/g, "").trim();
  const h1Count = [...html.matchAll(/<h1\b/g)].length;
  assert.ok(title, route + " is missing a title");
  assert.ok(description, route + " is missing a meta description");
  if (expectedCoreDescriptions.has(route)) {
    assert.equal(description, expectedCoreDescriptions.get(route), route + " has an unexpected core meta description");
  }
  assert.ok(h1, route + " is missing an H1");
  assert.ok(canonical, route + " is missing a canonical link");
  assert.doesNotMatch(html, /href="\/tools(?:["?#])/, route + " still links to the redirected /tools route");
  const htmlWithoutPublicSourceLinks = route === "/about"
    ? html.replace(/href="https:\/\/github\.com\/Some1Uknow\/safeimagetools(?:\/tree\/[0-9a-f]{40})?"/gi, "")
    : html;
  assert.doesNotMatch(htmlWithoutPublicSourceLinks, /github\.com\/Some1Uknow\//i, route + " references an unapproved source repository");
  assert.doesNotMatch(html, /raghav\.codes/i, route + " still references the old production origin");
  assert.doesNotMatch(html, /data-canonical-slug="\/tools"/, route + " still treats /tools as a canonical internal target");
  assert.doesNotMatch(html, /sitemap-index\.xml|sitemap-0\.xml/, route + " references legacy sitemap files");
  assertNoAdSense(html);
  assert.doesNotMatch(html, /iLuvImage/, route + " still exposes the obsolete iLuvImage name");
  if (route !== "/" && route !== pricingRoute) {
    assert.match(html, /"@type":"BreadcrumbList"/, route + " is missing BreadcrumbList JSON-LD");
  }
  if (batchRoutes.includes(route)) {
    for (const { code } of getPublishedLocales()) {
      const page = localePath(route, code);
      const localized = read(page.slice(1) + ".html");
      const crumbs = [...localized.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
        .map((match) => JSON.parse(match[1]))
        .filter((schema) => schema["@type"] === "BreadcrumbList");
      assert.equal(crumbs.length, 1, page + " needs one breadcrumb trail");
      assert.deepEqual(
        crumbs[0].itemListElement.map(({ position, item }) => [position, item]),
        ["/", "/bulk-tools", route].map((path, index) => [index + 1, expectedSiteOrigin + localePath(path, code)]),
        page + " breadcrumb URLs must match the visible localized trail",
      );
    }
  }
  if (route === "/batch-convert") assert.equal(title, expectedTitles.get(route));
  if (expectedToolRoutes.includes(route)) {
    assert.doesNotMatch(html, /component-export="SponsoredUnit"/, "Tools must not mount sponsorship units");
    assert.equal(title, expectedTitles.get(route), route + " title does not match the requested value");
    assert.match(html, /"@type":"WebApplication"/, route + " is missing WebApplication JSON-LD");
    assert.doesNotMatch(html, /"@type":"FAQPage"/, route + " must not emit unsupported FAQPage JSON-LD");
    assert.match(html, /"isAccessibleForFree":true/);
    assert.ok(html.includes(`"name":"${expectedApplicationNames.get(route)}"`), route + " has the wrong WebApplication name");
    assert.ok(html.includes('"isPartOf":{"@id":"' + expectedSiteOrigin + '/#application"}'), route + " must link its application schema to the homepage application");
    assert.ok(html.includes('"provider":{"@id":"' + expectedSiteOrigin + '/#organization"}'), route + " must link its application schema to the Organization entity");
  }
  for (const expectedState of focusedStateExpectations.get(route) ?? []) {
    assert.ok(html.includes(expectedState), route + " is missing focused state: " + expectedState);
  }

  const canonicalUrl = new URL(canonical);
  assert.equal(canonicalUrl.origin, expectedSiteOrigin, route + " canonical uses the wrong configured site origin");
  assert.equal(canonicalUrl.pathname.replace(/\/$/, "") || "/", route, route + " canonical path is wrong");
  assert.equal(h1Count, 1, route + " must contain exactly one H1");
  assert.ok(title.length >= 20 && title.length <= 65, route + " title length is outside 20-65 characters");
  assert.ok(
    description.length >= 70 && description.length <= 170,
    route + " meta description length is outside 70-170 characters",
  );
  assert.doesNotMatch(canonical, /localhost|127\.0\.0\.1|\[::1\]/i, route + " canonical uses a local origin");
  const jargon = findInternalJargon(html);
  assert.equal(jargon, null, route + " contains internal implementation language" + (jargon ? `: "${jargon[0]}"` : ""));
  const filler = findGenericFiller(`${description} ${h1 ?? ""}`);
  assert.equal(filler, null, route + " contains generic or placeholder filler in its summary copy" + (filler ? `: "${filler[0]}"` : ""));
  if (route !== pricingRoute) {
    for (const trustRoute of trustRoutes) {
      assert.match(html, new RegExp(`href="${trustRoute}"`), route + " footer is missing " + trustRoute);
    }
  }
  if (route === "/bulk-background-remover") {
    assert.match(html, /data-testid="bulk-background-remover"/, "bulk background remover must hydrate its sequential tool");
    assert.match(html, /up to 20 static JPG, PNG, or WebP photos/i, "bulk background remover must disclose its supported queue size");
    assert.match(html, /100 MiB total input/i, "bulk background remover must disclose its aggregate input cap");
    assert.match(html, /uses one credit after successful processing/i, "bulk background remover must disclose the HD credit rule");
  }

  assert.ok(!seenTitles.has(title), route + " duplicates the title used by " + seenTitles.get(title));
  assert.ok(
    !seenDescriptions.has(description),
    route + " duplicates the description used by " + seenDescriptions.get(description),
  );
  assert.ok(!seenH1s.has(h1), route + " duplicates the H1 used by " + seenH1s.get(h1));
  seenTitles.set(title, route);
  seenDescriptions.set(description, route);
  seenH1s.set(h1, route);
}

for (const route of indexableToolRoutes) {
  const html = read(route.slice(1) + ".html");
  const uploadHeadingMarkup = html.match(/<h2\b[^>]*data-upload-heading[^>]*>([\s\S]*?)<\/h2>/)?.[1];
  const uploadHeading = uploadHeadingMarkup?.replace(/<[^>]*>/g, "");
  const h1 = html.match(/<h1\b[^>]*>([^<]+)<\/h1>/)?.[1];
  assert.ok(uploadHeading, route + " is missing a rendered upload heading");
  assert.match(uploadHeading, /^(?:Choose (?:an image|images|two images|a PDF|a video|an animated GIF|a (?:JPG|PNG|WebP|HEIC)|a (?:portrait )?photo)\b|Create an Open Graph image$)/, route + " upload heading must be a task-focused instruction");
  assert.notEqual(uploadHeading, h1, route + " upload heading must not repeat the page H1");
  assert.ok(
    !seenUploadHeadings.has(uploadHeading),
    route + " duplicates the upload heading used by " + seenUploadHeadings.get(uploadHeading),
  );
  seenUploadHeadings.set(uploadHeading, route);
  assert.match(html, /type="application\/ld\+json"/, route + " is missing structured data");
  assert.doesNotMatch(html, /"@type":"FAQPage"/, route + " must not emit unsupported FAQ schema");
  for (const section of ["How to use this tool", "Best for", "Privacy", ...(route === "/gemini-watermark-remover" ? [] : ["Limitations"]), "Questions"]) {
    assert.ok(html.includes(section), route + " is missing static section: " + section);
  }
  assert.match(
    html,
    /<(?:h2|summary)[^>]*>Privacy<\/(?:h2|summary)>[\s\S]*href="\/privacy"/,
    route + " privacy section must link to the privacy policy",
  );
}

for (const [route, h1, requiredCopy] of [
  ["/about", "About SafeImageTools", "Sekora Studios"],
  ["/privacy", "Privacy policy", "Effective date:"],
  ["/contact", "Contact SafeImageTools", "safeimagetools@proton.me"],
  ["/brand", "Brand &amp; assets", "Available assets"],
  ["/terms", "Terms &amp; Conditions", "Effective date:"],
]) {
  const html = read(route.slice(1) + ".html");
  assert.match(html, new RegExp(`<h1\\b[^>]*>${h1.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}<\\/h1>`), route + " has the wrong H1");
  assert.ok(html.includes(requiredCopy), route + " is missing factual trust copy");
  assert.match(html, /"@type":"BreadcrumbList"/, route + " is missing breadcrumb schema");
}

const guidePageExpectations = new Map([
  ["/guides", ["Image Editing Guides | SafeImageTools", "Guides"]],
  ["/guides/image-aspect-ratios", ["Image Aspect Ratios Explained | SafeImageTools", "Image aspect ratios explained"]],
  ["/guides/crop-vs-resize", ["Cropping vs Resizing Images | SafeImageTools", "Cropping vs resizing an image"]],
  ["/guides/how-to-make-passport-size-photo", ["How to Make a Passport-Size Photo | SafeImageTools", "How to make a passport-size photo"]],
  ["/guides/how-to-resize-photo-for-a-form", ["How to Resize a Photo for an Online Form | SafeImageTools", "How to resize a photo for an online form"]],
]);
for (const guide of guideArticles) {
  guidePageExpectations.set(`/guides/${guide.slug}`, [guide.seoTitle, guide.title]);
  const html = read(`guides/${guide.slug}.html`);
  assert.match(html, /"@type":"Article"/, `${guide.slug} needs Article schema`);
  const translatedPath = `fr/guides/${guide.slug}.html`;
  if (exists(translatedPath)) {
    const article = [...read(translatedPath).matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs)]
      .map((match) => JSON.parse(match[1])).find((item) => item["@type"] === "Article");
    assert.equal(article?.inLanguage, "fr", translatedPath);
    assert.equal(new URL(article["@id"]).pathname, `/fr/guides/${guide.slug}`, translatedPath);
  }
  if (guide.published) assert.ok(html.includes(`datetime="${guide.published}"`), `${guide.slug} needs its recorded publish date`);
  if (guide.updated) assert.ok(html.includes(`datetime="${guide.updated}"`), `${guide.slug} needs its recorded update date`);
  if (!guide.published && !guide.updated) assert.doesNotMatch(html, /dateModified|<time\b/, `${guide.slug} must not invent dates`);
  assert.ok(html.includes("data-guide-attribution"), `${guide.slug} needs visible attribution`);
  assert.ok(read("llms.txt").includes(`/guides/${guide.slug}`), `${guide.slug} is absent from llms.txt`);
  for (const [, href] of html.matchAll(/href="(\/[a-z0-9/-]+)"/g)) {
    assert.ok(href === "/" || exists(`${href.slice(1)}.html`), `${guide.slug} links to missing route ${href}`);
  }
}
for (const [route, [title, h1]] of guidePageExpectations) {
  const html = read(`${route.slice(1)}.html`);
  assert.equal(html.match(/<title>([^<]+)<\/title>/)?.[1], title, `${route} has the wrong title`);
  assert.match(html, new RegExp(`<h1\\b[^>]*>${h1.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}<\\/h1>`), `${route} has the wrong H1`);
  assert.match(html, /"@type":"WebPage"/, `${route} is missing WebPage schema`);
  assert.match(html, /"@type":"BreadcrumbList"/, `${route} is missing breadcrumb schema`);
  assert.doesNotMatch(html, /ImageEditor/, `${route} must remain static without editor hydration`);
  for (const [tag] of html.matchAll(/<astro-island\b[^>]*>/g)) {
    const component = tag.match(/component-url="([^"]+)"/)?.[1] ?? "";
    const editorialSponsor = guideArticles.some(guide => route === `/guides/${guide.slug}`) &&
      /component-export="SponsoredUnit"/.test(tag) && /\/Sponsorship\.[^/]+\.js$/.test(component);
    assert.ok(editorialSponsor || /\/NavAccount\.[^/]+\.js$/.test(component), `${route} may hydrate account navigation and its editorial sponsor only`);
  }
}

const guidesIndexBody = read("guides.html").match(/<article\b[\s\S]*?<\/article>/)?.[0];
assert.ok(guidesIndexBody, "/guides is missing its static guide list");
const listedGuides = [...guidesIndexBody.matchAll(/href="(\/guides\/[a-z0-9-]+)"/g)].map(([, href]) => href);
assert.deepEqual(
  listedGuides.sort(),
  [
    "/guides/crop-vs-resize",
    "/guides/how-to-make-passport-size-photo",
    "/guides/how-to-resize-photo-for-a-form",
    "/guides/image-aspect-ratios",
    ...guideArticles.map((guide) => `/guides/${guide.slug}`),
  ].sort(),
  "/guides must list every static guide exactly once",
);

const aspectGuide = read("guides/image-aspect-ratios.html");
for (const ratio of ["1:1", "4:5", "3:4", "4:3", "9:16", "16:9", "3:2", "2:3"]) {
  assert.ok(aspectGuide.includes(ratio), `/guides/image-aspect-ratios is missing ${ratio}`);
}
for (const route of [
  "/square-image-cropper",
  "/square-image",
  "/crop-image-4x5",
  "/crop-image-3x4",
  "/crop-image-4x3",
  "/crop-image-9x16",
  "/crop-image-16x9",
  "/crop-image",
]) {
  assert.match(aspectGuide, new RegExp(`href="${route}"`), `/guides/image-aspect-ratios is missing ${route}`);
}

const cropResizeGuide = read("guides/crop-vs-resize.html");
for (const route of [
  "/crop-image",
  "/square-image-cropper",
  "/square-image",
  "/crop-image-4x5",
  "/crop-image-3x4",
  "/crop-image-4x3",
  "/crop-image-16x9",
  "/resize-image",
  "/square-image",
  "/resize-image-1920x1080",
  "/guides/image-aspect-ratios",
]) {
  assert.match(cropResizeGuide, new RegExp(`href="${route}"`), `/guides/crop-vs-resize is missing ${route}`);
}

const cropParent = read("crop-image.html");
for (const route of [
  "/square-image-cropper",
  "/crop-image-4x5",
  "/crop-image-3x4",
  "/crop-image-4x3",
  "/crop-image-16x9",
  "/crop-image-9x16",
  "/guides/image-aspect-ratios",
  "/guides/crop-vs-resize",
]) {
  assert.match(cropParent, new RegExp(`href="${route}"`), `/crop-image is missing ${route}`);
}
assert.match(read("compress-image.html"), /href="\/compress-image-to-50kb"/);
assert.match(read("compress-image.html"), /href="\/compress-image-to-100kb"/);
assert.match(read("compress-image-to-50kb.html"), /href="\/compress-image"/);
assert.match(read("compress-image-to-100kb.html"), /href="\/compress-image"/);
assert.match(read("resize-image.html"), /href="\/guides\/crop-vs-resize"/);
assert.match(read("square-image.html"), /Make an Image Square/);
assert.match(read("passport-size-photo.html"), /Crop a passport photo to 600 × 600 pixels/);
const passportGuide = read("guides/how-to-make-passport-size-photo.html");
assert.match(passportGuide, /travel\.state\.gov\/en\/passports\/apply\/help\/photos\.html/);
assert.match(passportGuide, /href="\/passport-size-photo"/);
assert.match(passportGuide, /does not validate pose|does not verify pose/i);
const formGuide = read("guides/how-to-resize-photo-for-a-form.html");
for (const route of ["/resize-image", "/crop-image", "/compress-image", "/square-image"]) {
  assert.match(formGuide, new RegExp(`href="${route}"`), `/guides/how-to-resize-photo-for-a-form is missing ${route}`);
}

assert.match(read("about.html"), /"@type":"AboutPage"/, "about page is missing AboutPage schema");
assert.match(read("contact.html"), /"@type":"ContactPage"/, "contact page is missing ContactPage schema");
assert.match(read("privacy.html"), /"@type":"WebPage"/, "privacy page is missing WebPage schema");
assert.match(read("brand.html"), /"@type":"WebPage"/, "brand page is missing WebPage schema");
assert.match(read("terms.html"), /"@type":"WebPage"/, "terms page is missing WebPage schema");
const brand = read("brand.html");
for (const asset of [
  "/safeimagetools-logo.png",
  "/brand/safeimagetools-mark.png",
  "/brand/safeimagetools-wordmark.png",
  "/brand/safeimagetools-wordmark.svg",
  "/brand/safeimagetools-icon.svg",
  "/og-image.png",
  "/favicon.ico",
  "/favicon-16x16.png",
  "/favicon-32x32.png",
  "/apple-touch-icon.png",
  "/icons/pwa-192x192.png",
  "/icons/pwa-512x512.png",
  "/icons/pwa-maskable-512x512.png",
]) {
  assert.match(brand, new RegExp(`href="${asset.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`), `brand page is missing asset link: ${asset}`);
}
const privacy = read("privacy.html");
assert.match(privacy, /Google AdSense/, "privacy page must disclose AdSense");
assert.match(privacy, /Google AdSense is currently disabled/, "privacy page must describe current advertising status");
for (const page of ["sign-in", "sign-up", "forgot-password", "reset-password", "account", "pricing", "billing/success", "404"]) {
  assertNoAdSense(read(`${page}.html`));
}

const notFound = read("404.html");
assert.match(notFound, /<meta name="robots" content="noindex,nofollow"/);
for (const href of ["/", "/sitemap.xml", "/llms.txt"]) {
  assert.match(notFound, new RegExp(`href="${href.replace(".", "\\.")}"`), "404 is missing recovery link: " + href);
}

const robots = read("robots.txt");
if (isStagingBuild) {
  assert.match(robots, /^User-agent: \*\s*\nDisallow: \/\s*$/);
  for (const { route, file } of pageEntries) {
    const html = read(file);
    assert.match(html, /<meta name="robots" content="noindex,nofollow"/, route + " staging page must be noindex,nofollow");
    assertNoAdSense(html);
  }
  if (exists("subscribe.html")) {
    assert.match(read("subscribe.html"), /<meta name="robots" content="noindex,nofollow"/, "subscribe staging page must be noindex,nofollow");
    assertNoAdSense(read("subscribe.html"));
  }
} else {
assert.match(robots, /^User-agent: \*\nAllow: \/\n\n/);
assert.doesNotMatch(robots, /Content-Signal/, "production robots.txt must not publish unknown robot directives");
const robotsSitemap = robots.match(/Sitemap:\s+([^\s]+)/)?.[1];
assert.ok(robotsSitemap, "robots.txt must reference the sitemap");
assert.equal(new URL(robotsSitemap).origin, expectedSiteOrigin, "robots.txt must use the configured site origin");
assert.match(robotsSitemap, /sitemap\.xml$/);
assert.doesNotMatch(robots, /sitemap-index\.xml|sitemap-0\.xml/);
assert.doesNotMatch(robots, /localhost|127\.0\.0\.1|\[::1\]/i, "robots.txt uses a local origin");
}

const manifest = JSON.parse(read("site.webmanifest"));
assert.equal(manifest.name, "SafeImageTools");
assert.equal(manifest.short_name, "SafeImageTools");
assert.equal(manifest.start_url, "/");
assert.deepEqual(
  manifest.icons.map(({ src, sizes, purpose }) => ({ src, sizes, purpose })),
  [
    { src: "/icons/pwa-192x192.png?v=3", sizes: "192x192", purpose: "any" },
    { src: "/icons/pwa-512x512.png?v=3", sizes: "512x512", purpose: "any" },
    { src: "/icons/pwa-maskable-512x512.png?v=3", sizes: "512x512", purpose: "maskable" },
  ],
);

const llms = read("llms.txt");
assert.equal([...llms.matchAll(/^# /gm)].length, 1, "llms.txt must contain exactly one H1 heading");
assert.match(llms, /^# SafeImageTools$/m);
assert.match(llms, /^SafeImageTools is a free online image toolkit from Sekora Studios\b/m);
assert.match(llms, /Unused subscription credits do not roll over\./);
assert.match(llms, /one-time purchases and these credits never expire\./);
assert.match(llms, /^## Tools$/m);
assert.match(llms, /^## When to use SafeImageTools$/m);
assert.match(llms, /local browser-side processing/);
assert.match(llms, /^## Limitations$/m);
assert.match(llms, /image that the user selects from their own device/);
assert.match(llms, /browser website does not provide a remote file-processing API/);
assert.match(llms, /^## Policies$/m);
for (const route of ["/", ...expectedToolRoutes, ...guideRoutes, ...trustRoutes]) {
  assert.ok(
    llms.includes("](" + expectedSiteOrigin + route + ")"),
    "llms.txt is missing Markdown link for " + route,
  );
}
assert.doesNotMatch(llms, /iLuvImage/);
assert.doesNotMatch(llms, /raghav\.codes/i);
assert.match(llms, /Most tools process images on your device/);
assert.match(llms, /Background removal and blur upload supported photos securely for processing on the server under a 24-hour retention and deletion policy/);
assert.doesNotMatch(llms, /\b(?:ranking|optimization|GEO|AEO)\b/i);

const astroAssets = fs.readdirSync(path.join(dist, "_astro"));
assert.ok(
  astroAssets.some((asset) => /^ImageEditor\..+\.js$/.test(asset)),
  "React editor island bundle is missing",
);
for (const staleAsset of ["next.svg", "vercel.svg", "file.svg", "globe.svg", "window.svg"]) {
  assert.ok(!exists(staleAsset), "stale starter asset remains: " + staleAsset);
}

console.log(
  "Verified " + routes.length + " canonical routes in matching XML and TXT sitemaps, structured data, restored SEO regressions, and the editor island bundle.",
);

assert.ok(exists("faq.html"), "General FAQ remains available");
assert.match(read("faq.html"), /Frequently asked|Questions|questions/);

// Check every generated page, including routes not covered by the content assertions above.
function assertNoAdsInTree(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) assertNoAdsInTree(file);
    else if (entry.name.endsWith(".html")) assertNoAdSense(fs.readFileSync(file, "utf8"));
  }
}
assertNoAdsInTree(dist);
