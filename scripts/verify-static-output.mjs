import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const dist = path.resolve("dist");
const read = (file) => fs.readFileSync(path.join(dist, file), "utf8");
const exists = (file) => fs.existsSync(path.join(dist, file));
const expectedProductionOrigin = "https://www.iloveimg.fun";
const trustRoutes = ["/about", "/privacy", "/contact"];
const expectedToolRoutes = [
  "/editor",
  "/crop-image",
  "/adjust-image",
  "/image-filters",
  "/crop-image-1x1",
  "/crop-image-16x9",
  "/crop-image-9x16",
  "/brighten-image",
  "/darken-image",
  "/grayscale-image",
  "/invert-image",
  "/sepia-filter",
];

const vercelConfig = JSON.parse(fs.readFileSync(path.resolve("vercel.json"), "utf8"));
const toolsRedirect = vercelConfig.redirects?.find((redirect) => redirect.source === "/tools");
const globalHeaders = vercelConfig.headers?.find((entry) => entry.source === "/(.*)")?.headers ?? [];

assert.deepEqual(
  toolsRedirect,
  { source: "/tools", destination: "/", permanent: true },
  "/tools must permanently redirect to the homepage",
);
for (const [key, value] of [
  ["X-Content-Type-Options", "nosniff"],
  ["X-Frame-Options", "DENY"],
  ["Referrer-Policy", "strict-origin-when-cross-origin"],
  ["Permissions-Policy", "camera=(), microphone=(), geolocation=()"],
]) {
  assert.ok(
    globalHeaders.some((header) => header.key === key && header.value === value),
    "missing production security header: " + key,
  );
}

for (const file of ["index.html", "robots.txt", "sitemap.xml", "llms.txt", "site.webmanifest"]) {
  assert.ok(exists(file), `dist/${file} is missing`);
}
assert.ok(!exists("sitemap-index.xml"), "legacy sitemap-index.xml must not be generated");
assert.ok(!exists("sitemap-0.xml"), "legacy sitemap-0.xml must not be generated");
assert.ok(!exists("tools.html"), "/tools must not be generated; the homepage is the tools catalogue");

for (const asset of [
  "brand/iluvimage-wordmark.png",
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

const sitemap = read("sitemap.xml");
assert.match(sitemap, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
assert.match(sitemap, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
const sitemapUrls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => url);
const routes = sitemapUrls.map((url) => new URL(url).pathname.replace(/\/$/, "") || "/");
assert.equal(routes.length, 16, "sitemap must contain homepage, 12 tools, and 3 trust pages");
assert.equal(new Set(sitemapUrls).size, sitemapUrls.length, "sitemap URLs must be unique");
assert.equal(
  [...sitemap.matchAll(/<changefreq>daily<\/changefreq>/g)].length,
  sitemapUrls.length,
  "every sitemap URL must declare daily changefreq",
);
assert.ok(
  sitemapUrls.every((url) => new URL(url).origin === expectedProductionOrigin),
  "sitemap must use the production origin",
);
assert.ok(routes.includes("/"), "sitemap must include the homepage");
assert.ok(!routes.includes("/tools"), "sitemap must not include the redirected /tools route");
for (const route of [...expectedToolRoutes, ...trustRoutes]) {
  assert.ok(routes.includes(route), "sitemap is missing route: " + route);
}
assert.doesNotMatch(sitemap, /localhost|127\.0\.0\.1|\[::1\]/i, "sitemap uses a local origin");

const robots = read("robots.txt");
assert.match(robots, /User-agent:\s*\*\s*\nAllow:\s*\//s);
assert.match(robots, /Sitemap:\s+https:\/\/www\.iloveimg\.fun\/sitemap\.xml/);
assert.doesNotMatch(robots, /sitemap-index\.xml|sitemap-0\.xml/);
assert.doesNotMatch(robots, /localhost|127\.0\.0\.1|\[::1\]/i);

const homepage = read("index.html");
assert.match(homepage, /<title>iLoveIMG \| Free Online Image Tools<\/title>/);
assert.match(homepage, /<h1\b[^>]*>Free online image tools<\/h1>/);
assert.match(homepage, /Choose the image task you need and start editing for free\./);
assert.match(homepage, /Are these image tools free\?/);
assert.match(homepage, /<meta name="application-name" content="iLoveIMG"/);
assert.match(homepage, /<meta property="og:site_name" content="iLoveIMG"/);
assert.match(homepage, /<link rel="sitemap" href="https:\/\/www\.iloveimg\.fun\/sitemap\.xml"/);
assert.match(homepage, /"@type":"WebSite"/, "homepage is missing WebSite JSON-LD");
assert.match(homepage, /"@type":"WebApplication"/, "homepage is missing WebApplication JSON-LD");
assert.match(homepage, /"@type":"FAQPage"/, "homepage is missing FAQPage JSON-LD");
assert.match(homepage, /"alternateName":"iloveimg\.fun"/);
assert.match(homepage, /"applicationCategory":"MultimediaApplication"/);
assert.match(homepage, /"isAccessibleForFree":true/);
assert.doesNotMatch(homepage, /"@type":"Organization"/, "homepage must not invent Organization data");
assert.doesNotMatch(homepage, /pagead2\.googlesyndication\.com|ca-pub-3296648661856532|adsbygoogle/i);

const homepageImageTags = [...homepage.matchAll(/<img\b[^>]*>/g)].map(([tag]) => tag);
const highPriorityHomepageImages = homepageImageTags.filter((tag) => tag.includes('fetchpriority="high"'));
assert.equal(highPriorityHomepageImages.length, 1, "homepage must contain exactly one high-priority image");
assert.match(highPriorityHomepageImages[0], /editor-preview[^\"]*\.webp/);
assert.doesNotMatch(homepage, /images\.unsplash\.com/, "homepage must not request Unsplash images");

const catalogueSlugs = [...homepage.matchAll(/data-catalogue-tool="([^"]+)"/g)].map(([, slug]) => slug);
assert.equal(catalogueSlugs[0], "/editor", "editor must remain the first homepage catalogue card");
assert.equal(catalogueSlugs.length, new Set(catalogueSlugs).size, "catalogue must not duplicate tools");
assert.deepEqual([...catalogueSlugs].sort(), [...expectedToolRoutes].sort(), "catalogue and sitemap tools must match");

const expectedTitles = new Map([
  ["/editor", "Online Image Editor - Edit Images for Free | iLoveIMG"],
  ["/crop-image", "Crop Image Online for Free | iLoveIMG"],
  ["/adjust-image", "Adjust Image Online for Free | iLoveIMG"],
  ["/image-filters", "Free Online Photo Filters | iLoveIMG"],
  ["/crop-image-1x1", "Crop Image to 1:1 Online | iLoveIMG"],
  ["/crop-image-16x9", "Crop Image to 16:9 Online | iLoveIMG"],
  ["/crop-image-9x16", "Crop Image to 9:16 Online | iLoveIMG"],
  ["/brighten-image", "Brighten Image Online for Free | iLoveIMG"],
  ["/darken-image", "Darken Image Online for Free | iLoveIMG"],
  ["/grayscale-image", "Make an Image Grayscale Online | iLoveIMG"],
  ["/invert-image", "Invert Image Colors Online for Free | iLoveIMG"],
  ["/sepia-filter", "Free Online Sepia Filter | iLoveIMG"],
]);

const seenTitles = new Map();
const seenDescriptions = new Map();
const seenH1s = new Map();
for (const route of routes) {
  const file = route === "/" ? "index.html" : route.slice(1) + ".html";
  assert.ok(exists(file), "sitemap route is missing generated HTML: " + route);
  const html = read(file);
  const title = html.match(/<title>([^<]+)<\/title>/)?.[1];
  const description = html.match(/<meta name="description" content="([^"]+)"/)?.[1];
  const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
  const h1 = html.match(/<h1\b[^>]*>([^<]+)<\/h1>/)?.[1];

  assert.ok(title, route + " is missing a title");
  assert.ok(description, route + " is missing a meta description");
  assert.ok(canonical, route + " is missing a canonical URL");
  assert.ok(h1, route + " is missing an H1");
  assert.equal([...html.matchAll(/<h1\b/g)].length, 1, route + " must contain exactly one H1");
  assert.equal(new URL(canonical).origin, expectedProductionOrigin, route + " canonical uses wrong origin");
  assert.equal(new URL(canonical).pathname.replace(/\/$/, "") || "/", route, route + " canonical path is wrong");
  assert.doesNotMatch(html, /href="\/tools(?:["?#])/, route + " links to redirected /tools");
  assert.doesNotMatch(html, /sitemap-index\.xml|sitemap-0\.xml/, route + " references legacy sitemap files");
  assert.doesNotMatch(html, /pagead2\.googlesyndication\.com|ca-pub-3296648661856532|adsbygoogle/i, route + " still loads AdSense");
  assert.match(html, /"@type":"BreadcrumbList"/, route + " is missing BreadcrumbList JSON-LD");

  if (expectedToolRoutes.includes(route)) {
    assert.equal(title, expectedTitles.get(route), route + " has an unexpected title");
    assert.match(html, /"@type":"WebApplication"/, route + " is missing WebApplication JSON-LD");
    assert.match(html, /"@type":"FAQPage"/, route + " is missing FAQPage JSON-LD");
    assert.match(html, /"isAccessibleForFree":true/);
    assert.ok(html.includes("Questions"), route + " is missing visible FAQ content");
  }

  assert.ok(!seenTitles.has(title), route + " duplicates title used by " + seenTitles.get(title));
  assert.ok(!seenDescriptions.has(description), route + " duplicates description used by " + seenDescriptions.get(description));
  assert.ok(!seenH1s.has(h1), route + " duplicates H1 used by " + seenH1s.get(h1));
  seenTitles.set(title, route);
  seenDescriptions.set(description, route);
  seenH1s.set(h1, route);
}

const cropPage = read("crop-image.html");
assert.match(cropPage, /Select image/, "tool page must expose upload action in static HTML");
assert.doesNotMatch(cropPage, /Try sample/i, "tool page must not expose a sample-image CTA");
assert.doesNotMatch(cropPage, /Download image/i, "download must remain a post-export client state");

const privacy = read("privacy.html");
assert.match(privacy, /Privacy policy/);
assert.doesNotMatch(privacy, /Google AdSense|advertising technology/i, "privacy page still claims AdSense is loaded");

const notFound = read("404.html");
assert.match(notFound, /<meta name="robots" content="noindex,nofollow"/);
for (const href of ["/", "/sitemap.xml", "/llms.txt"]) {
  assert.match(notFound, new RegExp(`href="${href.replace(".", "\\.")}"`), "404 is missing recovery link: " + href);
}

const manifest = JSON.parse(read("site.webmanifest"));
assert.equal(manifest.name, "iLoveIMG");
assert.equal(manifest.short_name, "iLoveIMG");
assert.equal(manifest.start_url, "/");

const llms = read("llms.txt");
assert.match(llms, /^# iLoveIMG$/m);
assert.match(llms, /^iLoveIMG provides free, local-first online image editing tools\./m);
assert.match(llms, /^## Tools$/m);
assert.match(llms, /^## When to use iLoveIMG$/m);
assert.match(llms, /^## Limitations$/m);
assert.match(llms, /^## Policies$/m);
for (const route of ["/", ...expectedToolRoutes, ...trustRoutes]) {
  assert.match(
    llms,
    new RegExp(`\\]\\(https://www\\.iloveimg\\.fun${route.replaceAll(".", "\\.")}\\)`),
    `llms.txt is missing Markdown link for ${route}`,
  );
}

const astroAssets = fs.readdirSync(path.join(dist, "_astro"));
assert.ok(
  astroAssets.some((asset) => /^ImageEditor\..+\.js$/.test(asset)),
  "React editor island bundle is missing",
);

console.log(
  `Verified ${routes.length} canonical routes, single sitemap.xml, structured data, branding, and AdSense removal.`,
);
