import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const dist = path.resolve("dist");
const read = (file) => fs.readFileSync(path.join(dist, file), "utf8");
const exists = (file) => fs.existsSync(path.join(dist, file));

assert.ok(exists("index.html"), "dist/index.html is missing");
assert.ok(exists("robots.txt"), "dist/robots.txt is missing");
assert.ok(exists("sitemap-index.xml"), "dist/sitemap-index.xml is missing");
assert.ok(exists("sitemap-0.xml"), "dist/sitemap-0.xml is missing");

const homepage = read("index.html");
assert.match(homepage, /<h1\b[^>]*>Free online image editor<\/h1>/);
assert.match(
  homepage,
  /Crop, adjust, filter and convert images directly in your browser\./,
);
assert.doesNotMatch(homepage, /ImageEditor\./, "homepage should not ship the editor island");

const cropPage = read("crop-image.html");
assert.match(cropPage, /Select image/, "tool page must expose the upload action in static HTML");
assert.doesNotMatch(cropPage, /Try sample/i, "tool page must not expose a sample-image CTA");
assert.doesNotMatch(cropPage, /Download image/i, "download must be a post-export client state");

const sitemap = read("sitemap-0.xml");
const routes = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
  ([, url]) => new URL(url).pathname.replace(/\/$/, "") || "/",
);
assert.ok(routes.includes("/"), "sitemap must include the homepage");
assert.ok(routes.includes("/crop-image-1x1"), "sitemap must include the focused crop page");
assert.ok(routes.includes("/brighten-image"), "sitemap must include the focused adjustment page");
assert.ok(routes.includes("/sepia-filter"), "sitemap must include the focused filter page");

for (const route of routes) {
  if (route === "/") continue;

  const file = route.slice(1) + ".html";
  assert.ok(exists(file), "sitemap route is missing generated HTML: " + route);
  const html = read(file);
  assert.match(html, /<h1\b[^>]*>[^<]+<\/h1>/, route + " is missing an H1");
  assert.match(html, /rel="canonical"/, route + " is missing a canonical link");
  assert.match(html, /type="application\/ld\+json"/, route + " is missing structured data");
  for (const section of ["How to use this tool", "Best for", "Privacy", "Limitations", "Questions", "Related tools"]) {
    assert.ok(html.includes(section), route + " is missing static section: " + section);
  }
}

const robots = read("robots.txt");
assert.match(robots, /User-agent:\s*\*\s*\nAllow:\s*\//s);
assert.match(robots, /Sitemap:\s+[^\s]+sitemap-index\.xml/);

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
