import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const dist = path.resolve("dist");
const read = (file) => fs.readFileSync(path.join(dist, file), "utf8");

const homepage = read("index.html");
const about = read("about.html");
const privacy = read("privacy.html");
const llms = read("llms.txt");

const homepageDescription =
  "Free online image tools to crop, brighten, adjust, filter, and edit pictures directly in your browser. No account required, with local image processing.";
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
  /<meta name="twitter:site" content="@iloveimgdotfun"/,
  "homepage must identify the iLoveIMG X account in Twitter card metadata",
);
assert.doesNotMatch(
  homepage,
  /<meta name="twitter:creator"/,
  "product pages should not invent an individual twitter:creator identity",
);
const xProfileLinks = [...homepage.matchAll(/href="https:\/\/x\.com\/iloveimgdotfun"/g)];
assert.equal(xProfileLinks.length, 1, "homepage footer must contain exactly one iLoveIMG X profile link");
assert.match(
  homepage,
  /<a href="https:\/\/x\.com\/iloveimgdotfun" rel="me noopener noreferrer"[^>]*>X<\/a>/,
  "homepage footer must expose the verified X profile link with safe relationship metadata",
);

for (const copy of [
  "Processed in your browser",
  "No account required",
  "Free to use",
  "PNG · JPG · WebP",
  "Free image editing directly in your browser",
  "Your image stays on your device",
]) {
  assert.ok(homepage.includes(copy), `homepage is missing content foundation copy: ${copy}`);
}

const homepageFaqQuestions = [
  "Are these image tools free?",
  "Do I need to create an account?",
  "Are my images uploaded to a server for editing?",
  "Which image formats can I download?",
  "Can I use iLoveIMG on my phone?",
  "Should I use the full image editor or an individual tool?",
];
for (const question of homepageFaqQuestions) {
  assert.ok(homepage.includes(question), `homepage is missing visible FAQ: ${question}`);
  assert.ok(
    homepage.includes(`"name":${JSON.stringify(question)}`),
    `homepage FAQ schema is missing question: ${question}`,
  );
}
assert.equal(
  [...homepage.matchAll(/"@type":"Question"/g)].length,
  homepageFaqQuestions.length,
  "homepage FAQ schema must contain exactly the visible homepage FAQ set",
);

for (const copy of [
  "What you can do",
  "How image editing works",
  "What iLoveIMG is built for",
  "Privacy by design",
  "Your browser reads the selected image locally.",
  "Export creates a new PNG, JPG, or WebP file for you to download.",
]) {
  assert.ok(about.includes(copy), `about page is missing trust content: ${copy}`);
}
assert.match(about, /href="\/privacy"/, "about page must link to the privacy policy");

for (const heading of [
  "Image processing",
  "Product analytics",
  "Hosting and request logs",
  "External links",
  "Questions and updates",
]) {
  assert.ok(privacy.includes(heading), `privacy page is missing section: ${heading}`);
}
assert.ok(
  privacy.includes("Analytics is not initialized when no PostHog key is configured."),
  "privacy page must describe the analytics initialization boundary",
);
assert.ok(
  privacy.includes("The analytics event properties do not include image files or image contents."),
  "privacy page must keep image content separate from product analytics",
);
assert.doesNotMatch(privacy, /Google AdSense|adsbygoogle|advertising technology/i);

for (const copy of [
  "## Privacy and processing",
  "Images selected for editing are read and processed locally in the browser.",
  "No account is required for the current image tools.",
  "do not include image files or image contents as event properties",
]) {
  assert.ok(llms.includes(copy), `llms.txt is missing privacy guidance: ${copy}`);
}

console.log("Verified homepage depth, FAQ parity, social metadata, viewport hygiene, and factual trust/privacy content.");
