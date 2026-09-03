import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const dist = path.resolve("dist");
const read = (file) => fs.readFileSync(path.join(dist, file), "utf8");
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const expectations = {
  "/compress-image": {
    headings: [
      "How target-size image compression works",
      "Why a very small KB limit can reduce image dimensions",
      "JPEG and WebP compression",
    ],
    markers: ["20 KB", "50 KB", "100 KB", "200 KB", "JPEG", "WebP"],
    faqs: [
      "How do I compress an image to 100 KB?",
      "Can I choose the exact file-size limit?",
      "Does compressing an image reduce quality?",
      "Does compression change image dimensions?",
      "Which output formats can I use?",
      "Is my image uploaded to a server?",
    ],
    related: ["/resize-image", "/editor", "/crop-image"],
  },
  "/resize-image": {
    headings: [
      "Resize an image by width and height",
      "Resize vs crop vs compress",
      "Common exact pixel sizes",
    ],
    markers: ["512 × 512", "1080 × 1080", "1080 × 1350", "1080 × 1920", "1920 × 1080"],
    faqs: [
      "How do I resize an image online?",
      "Can I resize an image to exact pixels?",
      "How do I resize an image without stretching it?",
      "What happens if I turn off aspect ratio?",
      "What is the difference between resizing and cropping?",
      "Is my image uploaded when I resize it?",
    ],
    related: ["/resize-image-1080x1080", "/compress-image", "/crop-image"],
  },
  "/resize-image-1080x1080": {
    headings: ["What does 1080 × 1080 mean?", "Resize to 1080 × 1080 vs crop to 1:1"],
    markers: ["1080 × 1080", "1:1"],
    faqs: [
      "How do I resize an image to 1080 × 1080?",
      "Will the result always be exactly 1080 × 1080 pixels?",
      "Is 1080 × 1080 a square image?",
      "Will a rectangular image be stretched to 1080 × 1080?",
      "Which formats can I download at 1080 × 1080?",
      "Is the 1080 × 1080 resize processed locally?",
    ],
    related: ["/resize-image", "/resize-image-512x512", "/crop-image-1x1"],
  },
  "/resize-image-1080x1920": {
    headings: ["What does 1080 × 1920 mean?", "Exact vertical resize vs a 9:16 crop"],
    markers: ["1080 × 1920", "9:16"],
    faqs: [
      "How do I resize an image to 1080 × 1920?",
      "Will the output be exactly 1080 × 1920 pixels?",
      "Is 1080 × 1920 a 9:16 image?",
      "Will a landscape image be stretched?",
      "Which formats can I download at 1080 × 1920?",
      "Is my image uploaded for this resize?",
    ],
    related: ["/resize-image", "/resize-image-1920x1080", "/crop-image-9x16"],
  },
  "/resize-image-1920x1080": {
    headings: ["What does 1920 × 1080 mean?", "Exact widescreen resize vs a 16:9 crop"],
    markers: ["1920 × 1080", "16:9"],
    faqs: [
      "How do I resize an image to 1920 × 1080?",
      "Will the result always be exactly 1920 × 1080 pixels?",
      "Is 1920 × 1080 a 16:9 image?",
      "Will a portrait image be stretched?",
      "Which formats can I download at 1920 × 1080?",
      "Is the 1920 × 1080 resize processed in my browser?",
    ],
    related: ["/resize-image", "/resize-image-1080x1920", "/crop-image-16x9"],
  },
  "/resize-image-512x512": {
    headings: ["What does 512 × 512 mean?", "Resize to 512 × 512 vs crop to a square"],
    markers: ["512 × 512", "1:1"],
    faqs: [
      "How do I resize an image to 512 × 512?",
      "Will the output always be 512 × 512 pixels?",
      "Is 512 × 512 a square image?",
      "Will a rectangular image be stretched to 512 × 512?",
      "Which formats can I download at 512 × 512?",
      "Is my image uploaded to make the 512 × 512 version?",
    ],
    related: ["/resize-image", "/resize-image-1080x1080", "/crop-image-1x1"],
  },
  "/editor": {
    headings: ["What can you do in the image editor?", "When to use the full editor"],
    faqs: [
      "Is the online image editor free?",
      "Do I need an account to edit an image?",
      "Which image formats can I export?",
      "Is my image uploaded for editing?",
      "When should I use the full editor instead of a focused tool?",
    ],
    related: ["/crop-image", "/adjust-image", "/image-filters"],
  },
  "/crop-image": {
    headings: ["Cropping an image vs resizing it", "Choosing an aspect ratio"],
    faqs: [
      "How do I crop an image online?",
      "What is the difference between cropping and resizing?",
      "Can I crop an image to a square?",
      "Which crop ratio should I choose?",
      "Does cropping reduce the number of pixels in an image?",
      "Is the image uploaded when I crop it?",
    ],
    related: ["/crop-image-1x1", "/crop-image-16x9", "/crop-image-9x16"],
  },
  "/crop-image-1x1": {
    headings: ["What does a 1:1 image mean?", "Common square image sizes", "Square cropping does not stretch the image"],
    markers: ["512 × 512", "1080 × 1080", "1200 × 1200", "2048 × 2048"],
    faqs: [
      "What is a 1:1 aspect ratio?",
      "What size is a square image?",
      "Is 1080 × 1080 a 1:1 image?",
      "Will a 1:1 crop stretch my image?",
      "Can I make a rectangular photo square?",
      "Which formats can I download after a square crop?",
    ],
    related: ["/crop-image", "/crop-image-16x9", "/crop-image-9x16"],
  },
  "/crop-image-16x9": {
    headings: ["What is a 16:9 image?", "Common 16:9 image sizes", "When to use a 16:9 crop"],
    markers: ["1280 × 720", "1920 × 1080", "2560 × 1440", "3840 × 2160"],
    faqs: [
      "What size is a 16:9 image?",
      "Is 1920 × 1080 a 16:9 image?",
      "Can I crop any image to 16:9?",
      "Does cropping to 16:9 resize the image?",
      "Will part of my image be removed in a 16:9 crop?",
      "Is my image uploaded to make the 16:9 crop?",
    ],
    related: ["/crop-image", "/crop-image-9x16", "/crop-image-1x1"],
  },
  "/crop-image-9x16": {
    headings: ["What is a 9:16 image?", "Common 9:16 image sizes", "Cropping a landscape image to 9:16"],
    markers: ["720 × 1280", "1080 × 1920", "1440 × 2560"],
    faqs: [
      "What size is a 9:16 image?",
      "Is 1080 × 1920 a 9:16 image?",
      "Can I crop a landscape photo to 9:16?",
      "Is 9:16 a portrait aspect ratio?",
      "Why does a 9:16 crop remove so much of a wide photo?",
      "Which formats can I download after a 9:16 crop?",
    ],
    related: ["/crop-image", "/crop-image-16x9", "/crop-image-1x1"],
  },
  "/adjust-image": {
    headings: ["What the image adjustment controls change", "Brightness vs exposure"],
    faqs: [
      "Which image settings can I adjust?",
      "What is the difference between brightness and exposure?",
      "What is the difference between saturation and vibrance?",
      "Can I reset image adjustments before downloading?",
      "Are image adjustments processed locally?",
      "Which formats can I export after adjusting an image?",
    ],
    related: ["/brighten-image", "/darken-image", "/editor"],
  },
  "/brighten-image": {
    headings: ["How to brighten a dark image", "Brightness vs exposure"],
    faqs: [
      "How can I brighten a dark image?",
      "What is the difference between brightness and exposure?",
      "Why can a brightened image look washed out?",
      "Can I reset the brightness change?",
      "Which formats can I download after brightening?",
      "Is the image uploaded when I brighten it?",
    ],
    related: ["/adjust-image", "/darken-image", "/editor"],
  },
  "/darken-image": {
    headings: ["How to darken an image without losing too much detail", "When the Adjust Image tool is better"],
    faqs: [
      "How do I make an image darker online?",
      "Why can darkening hide shadow detail?",
      "Is lowering brightness the same as increasing contrast?",
      "Can I undo the starting darkening?",
      "Which formats can I download after darkening?",
      "Is the image uploaded when I darken it?",
    ],
    related: ["/adjust-image", "/brighten-image", "/editor"],
  },
  "/image-filters": {
    headings: ["Photo filters vs manual adjustments", "Filter styles available in the editor"],
    faqs: [
      "What is the difference between a photo filter and an adjustment?",
      "Can I preview a filter before downloading?",
      "Does trying a filter replace my original file?",
      "Which filter styles are available?",
      "Which formats can I export after adding a filter?",
      "Are filter previews processed locally?",
    ],
    related: ["/grayscale-image", "/invert-image", "/sepia-filter"],
  },
  "/grayscale-image": {
    headings: ["What does grayscale do to an image?", "Grayscale vs lowering saturation"],
    faqs: [
      "What does grayscale mean in an image?",
      "Does grayscale keep the light and dark detail?",
      "Is grayscale the same as lowering saturation?",
      "Can I adjust contrast after making an image grayscale?",
      "Which formats can I download in grayscale?",
      "Is my image uploaded for the grayscale filter?",
    ],
    related: ["/image-filters", "/sepia-filter", "/invert-image"],
  },
  "/invert-image": {
    headings: ["What happens when you invert image colors?", "Inverting is different from recoloring"],
    faqs: [
      "What does it mean to invert image colors?",
      "Is an inverted image the same as a negative?",
      "Is inverting the same as recoloring an object?",
      "Does the invert preview change my original file?",
      "Which formats can I download after inverting?",
      "Is image inversion processed locally?",
    ],
    related: ["/image-filters", "/grayscale-image", "/sepia-filter"],
  },
  "/sepia-filter": {
    headings: ["What is a sepia filter?", "Sepia vs grayscale"],
    faqs: [
      "What does a sepia filter do?",
      "What is the difference between sepia and grayscale?",
      "Does a sepia filter restore an old photo?",
      "Can I try other filters instead of sepia?",
      "Which formats can I download after adding sepia?",
      "Is the sepia filter processed locally?",
    ],
    related: ["/image-filters", "/grayscale-image", "/invert-image"],
  },
};

function findFaqSchema(html, route) {
  const scripts = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs)];
  for (const match of scripts) {
    const data = JSON.parse(match[1]);
    const graph = Array.isArray(data?.["@graph"]) ? data["@graph"] : [data];
    const faq = graph.find((entry) => entry?.["@type"] === "FAQPage");
    if (faq) return faq;
  }
  assert.fail(`${route} is missing FAQPage structured data`);
}

for (const [route, expected] of Object.entries(expectations)) {
  const html = read(`${route.slice(1)}.html`);

  for (const heading of expected.headings) {
    assert.ok(html.includes(heading), `${route} is missing intent-specific section: ${heading}`);
  }
  for (const marker of expected.markers ?? []) {
    assert.ok(html.includes(marker), `${route} is missing expected factual marker: ${marker}`);
  }

  assert.ok(expected.faqs.length >= 4 && expected.faqs.length <= 6, `${route} must have 4–6 useful FAQs`);
  const faqSchema = findFaqSchema(html, route);
  const schemaQuestions = (faqSchema.mainEntity ?? []).map((item) => item.name);
  assert.deepEqual(schemaQuestions, expected.faqs, `${route} FAQ schema must match the intended visible FAQ set`);

  for (const question of expected.faqs) {
    assert.match(
      html,
      new RegExp(`<h3\\b[^>]*>${escapeRegex(question)}<\\/h3>`),
      `${route} is missing visible FAQ: ${question}`,
    );
  }

  const relatedHeadingIndex = html.lastIndexOf(">Related tools</h2>");
  assert.ok(relatedHeadingIndex >= 0, `${route} is missing the Related tools section`);
  const relatedHtml = html.slice(relatedHeadingIndex);
  for (const related of expected.related) {
    assert.ok(relatedHtml.includes(`href="${related}"`), `${route} is missing related intent link: ${related}`);
  }
}

const oneByOne = read("crop-image-1x1.html");
const sixteenByNine = read("crop-image-16x9.html");
const nineBySixteen = read("crop-image-9x16.html");
const resizeSquare = read("resize-image-1080x1080.html");
const resizePortrait = read("resize-image-1080x1920.html");
const resizeWidescreen = read("resize-image-1920x1080.html");
assert.ok(oneByOne.includes("1080 × 1080"));
assert.ok(sixteenByNine.includes("1920 × 1080"));
assert.ok(nineBySixteen.includes("1080 × 1920"));
assert.ok(resizeSquare.includes("1080 × 1080"));
assert.ok(resizePortrait.includes("1080 × 1920"));
assert.ok(resizeWidescreen.includes("1920 × 1080"));

const contentRenderer = fs.readFileSync(path.resolve("src/components/ContentSections.astro"), "utf8");
assert.doesNotMatch(contentRenderer, /client:(?:load|idle|visible|only|media)/, "static SEO content must not add client hydration");

console.log("Verified 18 tool intents, factual depth, related links, and visible/schema FAQ parity.");
