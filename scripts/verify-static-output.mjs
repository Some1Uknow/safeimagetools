import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const dist = path.resolve("dist");
const read = (file) => fs.readFileSync(path.join(dist, file), "utf8");
const exists = (file) => fs.existsSync(path.join(dist, file));
const expectedProductionOrigin = "https://www.iloveimg.fun";
const expectedToolRoutes = [
  "/editor",
  "/compress-image",
  "/crop-image",
  "/crop-image-1x1",
  "/crop-image-16x9",
  "/crop-image-9x16",
  "/adjust-image",
  "/brighten-image",
  "/darken-image",
  "/image-filters",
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

assert.ok(exists("index.html"), "dist/index.html is missing");
assert.ok(exists("robots.txt"), "dist/robots.txt is missing");
assert.ok(exists("sitemap-index.xml"), "dist/sitemap-index.xml is missing");
assert.ok(exists("sitemap-0.xml"), "dist/sitemap-0.xml is missing");
assert.ok(exists("llms.txt"), "dist/llms.txt is missing");
assert.ok(exists("site.webmanifest"), "dist/site.webmanifest is missing");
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
assert.ok(!exists("tools.html"), "/tools must not be generated; the homepage is the tools catalogue");

const homepage = read("index.html");
assert.match(homepage, /<h1\b[^>]*>Free online image tools<\/h1>/);
assert.match(homepage, /Choose the image task you need and start editing for free\./);
assert.match(homepage, /Are these image tools free\?/);
const homepageImageTags = [...homepage.matchAll(/<img\b[^>]*>/g)].map(([tag]) => tag);
const highPriorityHomepageImages = homepageImageTags.filter((tag) => tag.includes('fetchpriority="high"'));
assert.equal(highPriorityHomepageImages.length, 1, "homepage must contain exactly one high-priority image");
assert.match(highPriorityHomepageImages[0], /editor-preview[^\"]*\.webp/);
assert.match(highPriorityHomepageImages[0], /loading="eager"/);
assert.match(highPriorityHomepageImages[0], /decoding="sync"/);
assert.doesNotMatch(homepage, /images\.unsplash\.com/, "homepage must not request Unsplash images");
const editorCardStart = homepage.indexOf('data-catalogue-tool="/editor"');
assert.notEqual(editorCardStart, -1, "editor must remain the first homepage card");
const editorCardEnd = homepage.indexOf("</a>", editorCardStart);
const editorCard = homepage.slice(editorCardStart, editorCardEnd);
assert.equal((editorCard.match(/<img\b/g) ?? []).length, 1, "editor card must contain one image");
assert.equal((editorCard.match(/fetchpriority="high"/g) ?? []).length, 1, "editor card must own the high-priority image");
assert.doesNotMatch(homepage, /ImageEditor\./, "homepage should not ship the editor island");
assert.match(homepage, /<meta property="og:site_name" content="iLuvImage"/);
assert.match(homepage, /<meta property="og:image" content="https:\/\/www\.iloveimg\.fun\/og-image\.png"/);
assert.match(homepage, /<meta property="og:image:width" content="1200"/);
assert.match(homepage, /<meta property="og:image:height" content="630"/);
assert.match(homepage, /<meta name="twitter:card" content="summary_large_image"/);
assert.match(homepage, /<link rel="manifest" href="\/site\.webmanifest"/);
assert.match(homepage, /<link rel="apple-touch-icon" sizes="180x180" href="\/apple-touch-icon\.png"/);
assert.match(homepage, /"@type":"WebSite"/, "homepage is missing WebSite JSON-LD");
assert.match(homepage, /"@type":"WebApplication"/, "homepage is missing WebApplication JSON-LD");
assert.match(homepage, /"applicationCategory":"MultimediaApplication"/);
assert.match(homepage, /"isAccessibleForFree":true/);
assert.doesNotMatch(homepage, /"@type":"Organization"/, "homepage must not invent Organization data");
for (const section of ["How to use this tool", "Best for", "Privacy", "Limitations", "Questions", "Related tools"]) {
  assert.ok(homepage.includes(section), "homepage is missing static section: " + section);
}

const cropPage = read("crop-image.html");
assert.match(cropPage, /Select image/, "tool page must expose the upload action in static HTML");
assert.doesNotMatch(cropPage, /Try sample/i, "tool page must not expose a sample-image CTA");
assert.doesNotMatch(cropPage, /Download image/i, "download must be a post-export client state");

for (const [file, parentPath, familyLabel] of [
  ["crop-image-1x1.html", "/crop-image", "Crop"],
  ["crop-image-16x9.html", "/crop-image", "Crop"],
  ["crop-image-9x16.html", "/crop-image", "Crop"],
  ["brighten-image.html", "/adjust-image", "Adjustments"],
  ["darken-image.html", "/adjust-image", "Adjustments"],
  ["grayscale-image.html", "/image-filters", "Filters"],
  ["invert-image.html", "/image-filters", "Filters"],
  ["sepia-filter.html", "/image-filters", "Filters"],
]) {
  const html = read(file);
  assert.match(
    html,
    new RegExp(`aria-label="Breadcrumb"[\\s\\S]*href="${parentPath}"[\\s\\S]*>${familyLabel}<\\/a>`),
    file + " is missing its registry-derived family breadcrumb",
  );
}

const sitemap = read("sitemap-0.xml");
const sitemapUrls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => url);
const routes = sitemapUrls.map((url) => new URL(url).pathname.replace(/\/$/, "") || "/");
const trustRoutes = ["/about", "/privacy", "/contact"];
assert.equal(routes.length, 17, "the sitemap must contain the homepage, 13 tools, and 3 trust pages");
assert.ok(
  sitemapUrls.every((url) => new URL(url).origin === expectedProductionOrigin),
  "sitemap must use the final production origin",
);
assert.ok(routes.includes("/"), "sitemap must include the homepage");
for (const route of trustRoutes) {
  assert.ok(routes.includes(route), "sitemap must include trust route: " + route);
}
assert.ok(!routes.includes("/tools"), "sitemap must not include the redirected /tools route");
assert.ok(routes.includes("/crop-image-1x1"), "sitemap must include the focused crop page");
assert.ok(routes.includes("/crop-image-16x9"), "sitemap must include the 16:9 crop page");
assert.ok(routes.includes("/crop-image-9x16"), "sitemap must include the 9:16 crop page");
assert.ok(routes.includes("/brighten-image"), "sitemap must include the focused adjustment page");
assert.ok(routes.includes("/darken-image"), "sitemap must include the darken page");
assert.ok(routes.includes("/grayscale-image"), "sitemap must include the grayscale page");
assert.ok(routes.includes("/invert-image"), "sitemap must include the invert page");
assert.ok(routes.includes("/sepia-filter"), "sitemap must include the focused filter page");
assert.ok(routes.includes("/compress-image"), "sitemap must include the compression page");
assert.equal(
  (sitemap.match(/https:\/\/www\.iloveimg\.fun\/compress-image/g) ?? []).length,
  1,
  "sitemap must contain /compress-image exactly once",
);
const compressionSitemapEntry = sitemap.match(/<url><loc>https:\/\/www\.iloveimg\.fun\/compress-image<\/loc>[\s\S]*?<\/url>/)?.[0];
assert.match(compressionSitemapEntry ?? "", /<changefreq>daily<\/changefreq>/, "compress-image must have daily sitemap frequency");
const indexableToolRoutes = routes.filter((route) => route !== "/" && !trustRoutes.includes(route));
assert.deepEqual(
  [...indexableToolRoutes].sort(),
  [...expectedToolRoutes].sort(),
  "sitemap must match the expected indexable tool routes",
);

const catalogue = homepage;
assert.doesNotMatch(catalogue, /Popular tools/i, "catalogue must not contain a popularity section");
const catalogueSlugs = [...catalogue.matchAll(/data-catalogue-tool="([^"]+)"/g)].map(([, slug]) => slug);
assert.equal(catalogueSlugs[0], "/editor", "editor must remain the first homepage catalogue card");
assert.equal(indexableToolRoutes.length, 13, "the catalogue must expose exactly 13 indexable tools");
assert.equal(
  catalogueSlugs.length,
  new Set(catalogueSlugs).size,
  "catalogue must contain one card per tool route",
);
assert.deepEqual(
  [...new Set(catalogueSlugs)].sort(),
  [...indexableToolRoutes].sort(),
  "catalogue cards must match the current indexable tool routes",
);
for (const slug of catalogueSlugs) {
  assert.ok(routes.includes(slug), "catalogue card points to a non-indexable route: " + slug);
}
for (const [slug, variant, effect] of [
  ["/compress-image", "compression", "Smaller file"],
  ["/crop-image-16x9", "16:9", "aspect-\\[16/9\\]"],
  ["/crop-image-9x16", "9:16", "aspect-\\[9/16\\]"],
  ["/darken-image", "brightness--28", "brightness\\(0\\.72\\)"],
  ["/grayscale-image", "grayscale", "grayscale\\(1\\)"],
  ["/invert-image", "invert", "invert\\(1\\)"],
]) {
  const cardStart = catalogue.indexOf(`data-catalogue-tool="${slug}"`);
  assert.notEqual(cardStart, -1, slug + " is missing its catalogue card");
  const cardEnd = catalogue.indexOf("</a>", cardStart);
  const card = catalogue.slice(cardStart, cardEnd);
  assert.match(card, new RegExp(`data-demo-variant="${variant.replace(":", "\\:")}"`), slug + " uses the wrong demo variant");
  assert.match(card, new RegExp(effect), slug + " does not visually demonstrate its real effect or ratio");
}

const seenTitles = new Map();
const seenDescriptions = new Map();
const seenH1s = new Map();
const expectedTitleChanges = new Map([
  ["/editor", "Online Image Editor - Edit Images for Free | iLuvImage"],
  ["/adjust-image", "Free Online Image Adjuster | iLuvImage"],
  ["/image-filters", "Free Online Photo Filters | iLuvImage"],
  ["/crop-image-1x1", "1:1 Image Cropper Online | iLuvImage"],
  ["/crop-image-16x9", "Crop Image to 16:9 Online | iLuvImage"],
  ["/crop-image-9x16", "Free 9:16 Image Cropper | iLuvImage"],
  ["/darken-image", "Darken an Image Online | iLuvImage"],
  ["/grayscale-image", "Make an Image Grayscale Online | iLuvImage"],
  ["/invert-image", "Invert Image Colors Online for Free | iLuvImage"],
  ["/sepia-filter", "Free Online Sepia Filter | iLuvImage"],
  ["/compress-image", "Compress Image Online for Free | iLuvImage"],
]);
const expectedApplicationNames = new Map([
  ["/compress-image", "Compress Image | iLuvImage"],
]);
const focusedStateExpectations = new Map([
  [
    "/crop-image-16x9",
    [
      "&quot;activeTool&quot;:[0,&quot;crop&quot;]",
      "&quot;aspectRatio&quot;:[0,&quot;16:9&quot;]",
      "&quot;lockedAspectRatio&quot;:[0,&quot;16:9&quot;]",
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
  [
    "/compress-image",
    [
      "&quot;activeTool&quot;:[0,&quot;compress&quot;]",
      "&quot;operation&quot;:[0,&quot;compression&quot;]",
      "&quot;allowedTools&quot;:[1,[[0,&quot;compress&quot;]]]",
    ],
  ],
]);
const internalCopyPattern =
  /shared preset library|preset library|continuous adjustment|Canvas-based editor engine|client-side editor engine|shared editing engine|task-specific entry points|direct export path|focused control|and other images/i;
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
  const h1 = html.match(/<h1\b[^>]*>([^<]+)<\/h1>/)?.[1];
  const h1Count = [...html.matchAll(/<h1\b/g)].length;
  const htmlWithoutRepositoryUrl = html.replaceAll(
    "https://github.com/Some1Uknow/FastEdit-Fully_Client_side_image_editor",
    "",
  );

  assert.ok(title, route + " is missing a title");
  assert.ok(description, route + " is missing a meta description");
  assert.ok(h1, route + " is missing an H1");
  assert.doesNotMatch(html, /href="\/tools(?:["?#])/, route + " still links to the removed /tools route");
  assert.doesNotMatch(htmlWithoutRepositoryUrl, /FastEdit/, route + " still exposes the previous brand name");
  assert.doesNotMatch(html, /fastedit\.raghav\.codes/, route + " still references the old production origin");
  assert.doesNotMatch(html, /data-canonical-slug="\/tools"/, route + " still treats /tools as a canonical internal target");
  assert.match(html, /"@type":"BreadcrumbList"/, route + " is missing BreadcrumbList JSON-LD");
  if (indexableToolRoutes.includes(route)) {
    assert.match(html, /"@type":"WebApplication"/, route + " is missing WebApplication JSON-LD");
    assert.match(html, /"@type":"FAQPage"/, route + " is missing FAQPage JSON-LD");
  }
  if (expectedTitleChanges.has(route)) {
    assert.equal(title, expectedTitleChanges.get(route), route + " title does not match the requested value");
  }
  for (const expectedState of focusedStateExpectations.get(route) ?? []) {
    assert.ok(html.includes(expectedState), route + " is missing focused state: " + expectedState);
  }
  if (expectedApplicationNames.has(route)) {
    assert.match(
      html,
      new RegExp(`"name":"${expectedApplicationNames.get(route)}"`),
      route + " has the wrong WebApplication name",
    );
  }
  assert.ok(canonical, route + " is missing a canonical link");
  const canonicalUrl = new URL(canonical);
  assert.equal(canonicalUrl.origin, expectedProductionOrigin, route + " canonical uses the wrong production origin");
  assert.notEqual(canonicalUrl.pathname, "/tools", route + " canonicalizes to the redirected /tools route");
  assert.equal(h1Count, 1, route + " must contain exactly one H1");
  assert.ok(title.length >= 20 && title.length <= 65, route + " title length is outside 20-65 characters");
  assert.ok(
    description.length >= 70 && description.length <= 170,
    route + " meta description length is outside 70-170 characters",
  );
  assert.doesNotMatch(canonical, /localhost|127\.0\.0\.1|\[::1\]/i, route + " canonical uses a local origin");
  assert.doesNotMatch(html, internalCopyPattern, route + " contains internal implementation language");
  for (const trustRoute of trustRoutes) {
    assert.match(html, new RegExp(`href="${trustRoute}"`), route + " footer is missing " + trustRoute);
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

  const file = route.slice(1) + ".html";
  const html = read(file);
  assert.match(html, /type="application\/ld\+json"/, route + " is missing structured data");
  for (const section of ["How to use this tool", "Best for", "Privacy", "Limitations", "Questions", "Related tools"]) {
    assert.ok(html.includes(section), route + " is missing static section: " + section);
  }
}

for (const [route, h1, requiredCopy] of [
  ["/about", "About iLuvImage", "processed locally by the editor"],
  ["/privacy", "Privacy policy", "The site loads Google AdSense"],
  ["/contact", "Contact iLuvImage", "GitHub issues are public"],
]) {
  const html = read(route.slice(1) + ".html");
  assert.match(html, new RegExp(`<h1\\b[^>]*>${h1}<\\/h1>`), route + " has the wrong H1");
  assert.ok(html.includes(requiredCopy), route + " is missing factual trust copy");
  assert.match(html, /"@type":"BreadcrumbList"/, route + " is missing breadcrumb schema");
}

const notFound = read("404.html");
assert.match(notFound, /<meta name="robots" content="noindex,nofollow"/);
for (const href of ["/", "/sitemap-index.xml", "/llms.txt"]) {
  assert.match(notFound, new RegExp(`href="${href.replace(".", "\\.")}"`), "404 is missing recovery link: " + href);
}

const robots = read("robots.txt");
assert.match(robots, /User-agent:\s*\*\s*\nAllow:\s*\//s);
const robotsSitemap = robots.match(/Sitemap:\s+([^\s]+)/)?.[1];
assert.ok(robotsSitemap, "robots.txt must reference the sitemap");
assert.equal(new URL(robotsSitemap).origin, expectedProductionOrigin, "robots.txt must use the final production origin");
assert.match(robotsSitemap, /sitemap-index\.xml$/);
assert.doesNotMatch(robots, /localhost|127\.0\.0\.1|\[::1\]/i, "robots.txt uses a local origin");
assert.doesNotMatch(sitemap, /localhost|127\.0\.0\.1|\[::1\]/i, "sitemap uses a local origin");

const manifest = JSON.parse(read("site.webmanifest"));
assert.equal(manifest.name, "iLuvImage");
assert.equal(manifest.start_url, "/");
assert.deepEqual(
  manifest.icons.map(({ src, sizes, purpose }) => ({ src, sizes, purpose })),
  [
    { src: "/icons/pwa-192x192.png", sizes: "192x192", purpose: "any" },
    { src: "/icons/pwa-512x512.png", sizes: "512x512", purpose: "any" },
    { src: "/icons/pwa-maskable-512x512.png", sizes: "512x512", purpose: "maskable" },
  ],
);

const llms = read("llms.txt");
assert.equal([...llms.matchAll(/^# /gm)].length, 1, "llms.txt must contain exactly one H1 heading");
assert.match(llms, /^# iLuvImage$/m);
assert.match(llms, /^iLuvImage provides free, local-first online image editing tools\./m);
assert.match(llms, /^## Tools$/m);
assert.match(llms, /^## When to use iLuvImage$/m);
assert.match(llms, /local browser-side processing/);
assert.match(llms, /^## Limitations$/m);
assert.match(llms, /image that the user selects from their own device/);
assert.match(llms, /does not provide a remote file-processing API/);
assert.match(llms, /^## Policies$/m);
for (const route of [
  "/",
  "/editor",
  "/crop-image",
  "/crop-image-1x1",
  "/crop-image-16x9",
  "/crop-image-9x16",
  "/adjust-image",
  "/brighten-image",
  "/darken-image",
  "/image-filters",
  "/grayscale-image",
  "/invert-image",
  "/sepia-filter",
  "/about",
  "/privacy",
  "/contact",
]) {
  assert.match(llms, new RegExp(`\\]\\(https://www\\.iloveimg\\.fun${route.replaceAll(".", "\\.")}\\)`), `llms.txt is missing Markdown link for ${route}`);
}
assert.doesNotMatch(llms, /fastedit\.raghav\.codes/);
assert.doesNotMatch(llms, /\b(?:AI|ranking|optimization|GEO|AEO)\b/i);

const astroAssets = fs.readdirSync(path.join(dist, "_astro"));
assert.ok(
  astroAssets.some((asset) => /^ImageEditor\..+\.js$/.test(asset)),
  "React editor island bundle is missing",
);
for (const staleAsset of ["next.svg", "vercel.svg", "file.svg", "globe.svg", "window.svg"]) {
  assert.ok(!exists(staleAsset), "stale starter asset remains: " + staleAsset);
}

console.log(
  "Verified " + routes.length + " canonical routes, static SEO sections, sitemap, robots.txt, and the editor island bundle.",
);
