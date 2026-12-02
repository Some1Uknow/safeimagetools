import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const dist = path.resolve("dist");
const read = (file) => fs.readFileSync(path.join(dist, file), "utf8");
const expectedSiteOrigin = new URL(process.env.PUBLIC_SITE_URL ?? "https://safeimagetools.com").origin;

const homepage = read("index.html");
const homepageVisibleText = homepage.replace(/<[^>]*>/g, "");
const about = read("about.html");
const contact = read("contact.html");
const privacy = read("privacy.html");
const brand = read("brand.html");
const terms = read("terms.html");
const llms = read("llms.txt");

const homepageDescription =
  "Edit, crop, resize, compress and convert images online. Free tools for JPG, PNG and WebP with no watermarks — most tools run in your browser.";
assert.match(
  homepage,
  new RegExp(`<meta name="description" content="${homepageDescription.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`),
  "homepage meta description is missing the local-processing value proposition",
);
assert.match(
  homepage,
  /<meta name="viewport" content="width=device-width, initial-scale=1"/,
  "homepage must keep the explicit mobile viewport scale",
);
assert.match(
  homepage,
  /<meta name="twitter:site" content="@safeimagetools"/,
  "homepage must identify the SafeImageTools X account in Twitter card metadata",
);
assert.doesNotMatch(
  homepage,
  /<meta name="twitter:creator"/,
  "product pages should not invent an individual twitter:creator identity",
);
const xProfileLinks = [...homepage.matchAll(/href="https:\/\/x\.com\/safeimagetools"/g)];
assert.equal(xProfileLinks.length, 1, "homepage footer must contain exactly one SafeImageTools X profile link");
assert.match(
  homepage,
  /<a href="https:\/\/x\.com\/safeimagetools" rel="me noopener noreferrer"[^>]*>X<\/a>/,
  "homepage footer must expose the verified X profile link with safe relationship metadata",
);

for (const copy of [
  "Most edits stay local",
  "No account required",
  "Free to use",
  "PNG · JPG · WebP",
  "Free online image editing without watermarks",
  "Most edits stay on your device",
]) {
  assert.ok(homepageVisibleText.includes(copy), `homepage is missing content foundation copy: ${copy}`);
}

const homepageFaqQuestions = [
  "Are these image tools free?",
  "Do I need to create an account?",
  "Are my images uploaded to a server for editing?",
  "Which image formats can I download?",
  "Can I use SafeImageTools on my phone?",
  "Should I use the full image editor or an individual tool?",
];
for (const question of homepageFaqQuestions) {
  assert.ok(homepage.includes(question), `homepage is missing visible FAQ: ${question}`);
}
assert.doesNotMatch(homepage, /"@type":"FAQPage"|"@type":"Question"/, "homepage must keep FAQ content visible without FAQ JSON-LD");

for (const copy of [
  "Simple tools for everyday image edits",
  "Built to get the job done quickly",
  "Where your image is processed",
  "Most tools process your image on your device.",
  "Sekora Studios",
]) {
  assert.ok(about.includes(copy), `about page is missing product-facing trust content: ${copy}`);
}
assert.match(about, /href="\/privacy"/, "about page must link to the privacy policy");
assert.match(
  about,
  /href="https:\/\/x\.com\/safeimagetools"/,
  "about page must link to the official SafeImageTools X account",
);
const publicSourceUrl = "https://github.com/Some1Uknow/safeimagetools";
assert.ok(about.includes(`href="${publicSourceUrl}"`), "about page must link to the public source repository");
const release = process.env.PUBLIC_RELEASE_VERSION?.trim();
if (release && /^[0-9a-f]{40}$/i.test(release)) {
  assert.ok(about.includes(`href="${publicSourceUrl}/tree/${release}"`), "about page must link to the source for the built revision");
}

assert.match(
  contact,
  /href="https:\/\/x\.com\/safeimagetools"/,
  "contact page must link to the official SafeImageTools X account",
);
assert.match(contact, /href="mailto:safeimagetools@proton\.me"/, "contact page must expose private email support");
assert.ok(contact.includes("safeimagetools@proton.me"), "contact page must display private email support");
assert.ok(contact.includes("Public posts and replies on X can be visible to others."), "contact page is missing its public-channel privacy warning");
assert.doesNotMatch(contact, /github\.com|GitHub/i, "contact page must not reference private repository support");

for (const heading of [
  "Image processing",
  "ChatGPT MCP image tools",
  "Product analytics",
  "Hosting and request logs",
  "External links",
  "Questions and updates",
]) {
  assert.ok(privacy.includes(heading), `privacy page is missing section: ${heading}`);
}
assert.ok(
  privacy.includes("Analytics is not initialized when no Mixpanel token is configured."),
  "privacy page must describe the analytics initialization boundary",
);
assert.ok(
  /\b(?:They|These events) do not include the selected filename, image file or pixels/.test(privacy),
  "privacy page must keep image content separate from product analytics",
);
assert.ok(
  privacy.includes("Microsoft Clarity project ID") && privacy.includes("clicks, scrolling, pointer movement"),
  "privacy page must disclose Clarity's session and interaction data",
);
assert.ok(
  privacy.includes("not loaded on sign-in, account, password-reset, or billing pages") &&
    privacy.includes("unrecognized query parameter"),
  "privacy page must disclose Clarity's sensitive-page and query-string exclusions",
);
assert.ok(
  privacy.includes("the European Economic Area, the United Kingdom, and Switzerland") &&
    privacy.includes("cookieless, limited mode"),
  "privacy page must explain Clarity's default consent behavior in relevant regions",
);
assert.ok(privacy.includes("Effective date:"), "privacy page must include an effective date");
assert.ok(privacy.includes("safeimagetools@proton.me"), "privacy page must include the privacy support email");
assert.match(privacy, /Google AdSense/, "privacy page must disclose advertising");
assert.match(privacy, /https:\/\/policies\.google\.com\/technologies\/partner-sites/);

assert.ok(brand.includes("Brand &amp; assets"), "brand page must expose its heading");
assert.ok(brand.includes("Sekora Studios"), "brand page must identify the product operator");
assert.match(brand, /href="\/brand\/safeimagetools-wordmark\.png"/, "brand page must link the SafeImageTools wordmark asset");
assert.match(brand, /href="\/og-image\.png"/, "brand page must link the Open Graph asset");
assert.match(brand, /href="\/icons\/pwa-512x512\.png"/, "brand page must link the app icon asset");
assert.match(brand, /href="mailto:safeimagetools@proton\.me"/, "brand page must expose the support email");

for (const copy of [
  "Terms &amp; Conditions",
  "Acceptable use",
  "Images and processing",
  "Availability and changes",
  "Intellectual property",
  "No warranty",
  "Effective date:",
  "safeimagetools@proton.me",
]) {
  assert.ok(terms.includes(copy), `terms page is missing required copy: ${copy}`);
}

for (const copy of [
  "## Privacy and processing",
  "Most ordinary editing tools process images locally in the browser.",
  "Background removal and blur upload supported photos securely for processing on the server under a 24-hour retention and deletion policy.",
  "Ordinary editing and resized AI previews are available without Premium",
  "do not include image files or image contents as event properties",
  "Terms & conditions",
]) {
  assert.ok(llms.includes(copy), `llms.txt is missing privacy guidance: ${copy}`);
}
assert.match(llms, /^## Guides$/m, "llms.txt must have a concise Guides section");
for (const route of [
  "/guides/image-aspect-ratios",
  "/guides/crop-vs-resize",
]) {
  assert.ok(
    llms.includes(`${expectedSiteOrigin}${route}`),
    `llms.txt is missing the guide link: ${route}`,
  );
}

console.log("Verified homepage depth, visible FAQ content, product-facing trust pages, social metadata, viewport hygiene, and factual privacy content.");
