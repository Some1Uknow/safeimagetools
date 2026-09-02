import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const dist = path.resolve("dist");
const read = (file) => fs.readFileSync(path.join(dist, file), "utf8");
const compressor = read("compress-image.html");

assert.equal(
  (compressor.match(/<h1\b/g) ?? []).length,
  1,
  "compress-image must contain exactly one H1",
);
assert.match(compressor, /<title>Compress Image Online for Free \| iLuvImage<\/title>/);
assert.match(compressor, /<link rel="canonical" href="https:\/\/www\.iloveimg\.fun\/compress-image"/);

for (const heading of [
  "How target-size image compression works",
  "Why a very small KB limit can reduce image dimensions",
  "JPEG and WebP compression",
]) {
  assert.ok(compressor.includes(heading), `compress-image is missing the section: ${heading}`);
}

for (const marker of ["20 KB", "50 KB", "100 KB", "200 KB", "JPEG", "WebP"]) {
  assert.ok(compressor.includes(marker), `compress-image is missing compressor-specific copy: ${marker}`);
}

const faqQuestions = [
  "How do I compress an image to 100 KB?",
  "Can I choose the exact file-size limit?",
  "Does compressing an image reduce quality?",
  "Does compression change image dimensions?",
  "Which output formats can I use?",
  "Is my image uploaded to a server?",
];

const structuredData = [...compressor.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
  .flatMap(([, block]) => {
    const parsed = JSON.parse(block);
    return Array.isArray(parsed) ? parsed : [parsed];
  });
const webApplication = structuredData.find((item) => item["@type"] === "WebApplication");
const faqPage = structuredData.find((item) => item["@type"] === "FAQPage");
assert.ok(webApplication, "compress-image is missing WebApplication JSON-LD data");
assert.ok(faqPage, "compress-image is missing FAQPage JSON-LD data");
assert.equal(webApplication.url, "https://www.iloveimg.fun/compress-image");
assert.equal(webApplication.applicationCategory, "MultimediaApplication");
assert.equal(webApplication.isAccessibleForFree, true);
assert.equal(webApplication.offers?.price, "0");
assert.deepEqual(
  faqPage.mainEntity.map((question) => question.name),
  faqQuestions,
  "FAQ JSON-LD questions must exactly match the requested compressor FAQ set",
);
for (const question of faqQuestions) {
  const occurrences = compressor.match(new RegExp(question.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g")) ?? [];
  assert.ok(occurrences.length >= 2, `FAQ is not visible and schema-matched: ${question}`);
}

assert.match(compressor, /"@type":"WebApplication"/);
assert.match(compressor, /"name":"Compress Image \| iLuvImage"/);
assert.match(compressor, /"applicationCategory":"MultimediaApplication"/);
assert.match(compressor, /"isAccessibleForFree":true/);
assert.match(compressor, /"price":"0"/);
assert.match(compressor, /"@type":"FAQPage"/);

const relatedStart = compressor.indexOf(">Related tools</h2>");
assert.notEqual(relatedStart, -1, "compress-image is missing its related-tools section");
const relatedEnd = compressor.indexOf("</section>", relatedStart);
const relatedSection = compressor.slice(relatedStart, relatedEnd);
const relatedUrls = [...relatedSection.matchAll(/href="(\/[^"#?]+)"/g)]
  .map(([, href]) => href)
  .filter((href) => href !== "/");
assert.deepEqual(
  [...new Set(relatedUrls)].sort(),
  ["/adjust-image", "/crop-image", "/editor"].sort(),
  "compress-image related tools do not match the scoped cluster",
);

assert.match(read("adjust-image.html"), /href="\/compress-image"/);
for (const route of [
  "/compress-image-to-20kb",
  "/compress-image-to-50kb",
  "/compress-image-to-100kb",
  "/compress-image-to-200kb",
  "/reduce-image-size",
  "/image-compressor",
  "/resize-image",
]) {
  assert.doesNotMatch(compressor, new RegExp(`href="${route}"`), `compress-image links to an unearned route: ${route}`);
}

console.log("Verified compressor-specific static depth, FAQ parity, schema, and related tools.");
