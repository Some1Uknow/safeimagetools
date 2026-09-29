import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const dist = path.resolve("dist");
const read = (file) => fs.readFileSync(path.join(dist, file), "utf8");
const visibleText = (html) => html.replace(/<!--[\s\S]*?-->/g, "").replace(/<[^>]*>/g, "");

const expectations = {
  "/compress-image": {
    headings: [
      "How target-size image compression works",
      "Why a very small KB limit can reduce image dimensions",
      "JPEG and WebP compression",
    ],
    markers: ["20 KB", "50 KB", "100 KB", "200 KB", "500 KB", "1 MB", "JPEG", "WebP"],
    faqs: [
      "How do I compress an image to 100 KB?",
      "Can I choose the exact file-size limit?",
      "Does compressing an image reduce quality?",
      "Does compression change image dimensions?",
      "Which output formats can I use?",
      "Is my image uploaded to a server?",
    ],
  },
  "/compress-image-to-50kb": {
    headings: [
      "A target-size compressor differs from a quality slider",
      "What the 50 KB target means for your image",
      "JPEG and WebP output behavior",
    ],
    markers: ["50 KB", "JPEG", "WebP", "PNG"],
    faqs: [
      "Will a successful result be 50 KB or less?",
      "Why can a target-size compressor reduce image quality?",
      "Can the 50 KB target change image dimensions?",
      "Can I create a 50 KB PNG?",
      "What if my image is already below 50 KB?",
      "Is my image uploaded to compress it to 50 KB?",
    ],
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
  },
  "/square-image": {
    headings: ["Choose between a square crop and a square canvas", "Pick the output size after choosing the shape", "Padding background options"],
    markers: ["1:1", "white", "transparent", "512 × 512", "1080 × 1080"],
    faqs: [
      "How do I make a photo square without cropping it?",
      "Is this different from the 1:1 crop tool?",
      "Can I make a custom square size?",
      "Will a square image be stretched?",
      "Can I add transparent padding?",
      "Is the square-image tool processed locally?",
    ],
  },
  "/passport-size-photo": {
    headings: ["Use the crop for composition, not compliance checking", "Passport-size requirements vary", "What this page does and does not do"],
    markers: ["600 × 600", "1:1", "JPEG", "not a universal passport-photo requirement"],
    faqs: [
      "Is this a passport photo validator?",
      "Is 600 × 600 a universal passport-photo size?",
      "Can I reposition the square crop?",
      "Does this tool change the background to white?",
      "Where can I check U.S. passport photo rules?",
      "Is my photo uploaded?",
    ],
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
  },
  "/crop-image-4x5": {
    headings: [
      "What does a 4:5 image mean?",
      "Common 4:5 pixel dimensions",
      "Cropping to 4:5 without stretching",
    ],
    markers: ["800 × 1000", "1080 × 1350", "1200 × 1500"],
    faqs: [
      "What does a 4:5 aspect ratio mean?",
      "Which pixel dimensions preserve a 4:5 ratio?",
      "Will a 4:5 crop stretch or distort my image?",
      "What happens when I crop a wide image to 4:5?",
      "Does a 4:5 crop create an exact pixel size?",
      "Is my image uploaded when I crop it to 4:5?",
    ],
  },
  "/crop-image-3x4": {
    headings: [
      "How a 3:4 portrait crop is measured",
      "Pixel dimensions that match 3:4",
      "Keep the subject inside the portrait frame",
    ],
    markers: ["600 × 800", "900 × 1200", "1200 × 1600"],
    faqs: [
      "Is 3:4 a portrait aspect ratio?",
      "What pixel sizes are 3:4?",
      "How is 3:4 different from 4:5?",
      "Does a 3:4 crop stretch the source image?",
      "Will cropping to 3:4 set the final pixel width and height?",
      "Is this 3:4 crop processed on a server?",
    ],
  },
  "/crop-image-4x3": {
    headings: [
      "What a 4:3 image looks like",
      "Common 4:3 pixel sizes",
      "Reframing a portrait source to 4:3",
    ],
    markers: ["800 × 600", "1200 × 900", "1600 × 1200", "2048 × 1536"],
    faqs: [
      "Is 4:3 a landscape image ratio?",
      "Which dimensions match 4:3?",
      "What happens if I crop a portrait image to 4:3?",
      "Does cropping to 4:3 resize my image?",
      "Will a 4:3 crop stretch or add borders?",
      "Is my image uploaded to make a 4:3 crop?",
    ],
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
  },
  "/png-to-jpg": {
    headings: ["PNG vs JPG", "Transparent PNGs need a background", "When to keep PNG"],
    faqs: [
      "How do I convert PNG to JPG?",
      "Will PNG transparency be preserved in JPG?",
      "Does converting PNG to JPG reduce quality?",
      "Will the JPG have the same dimensions as the PNG?",
      "Is my PNG uploaded to convert it?",
    ],
  },
  "/convert-image": {
    headings: ["Choose the right output format", "Popular image conversions", "Conversion happens in your browser"],
    faqs: [
      "Which image formats can I convert?",
      "How do I convert an image to another format?",
      "Will conversion change my image dimensions?",
      "Can I choose the output quality?",
      "Will transparency be preserved?",
      "Is my image uploaded to convert it?",
    ],
  },
  "/jpg-to-png": {
    headings: ["JPG vs PNG", "JPG to PNG does not create transparency", "When to use PNG output"],
    faqs: [
      "How do I convert JPG to PNG?",
      "Will JPG to PNG make my image transparent?",
      "Will the PNG have the same dimensions as the JPG?",
      "Will JPG to PNG improve image quality?",
      "Can JPG to PNG make the file smaller?",
      "Is my JPG uploaded to convert it?",
    ],
  },
  "/jpg-to-webp": {
    headings: ["Why convert JPG to WebP?", "Choose WebP quality for the right trade-off", "Check WebP support before publishing"],
    faqs: [
      "How do I convert JPG to WebP?",
      "Is WebP smaller than JPG?",
      "Will JPG to WebP preserve the image dimensions?",
      "Can JPG to WebP create a transparent background?",
      "Does WebP quality affect the file size?",
      "Is my JPG uploaded to convert it?",
    ],
  },
  "/png-to-webp": {
    headings: ["PNG to WebP can keep transparency", "Choose between file size and detail", "When WebP is a good fit"],
    faqs: [
      "How do I convert PNG to WebP?",
      "Will PNG transparency be preserved in WebP?",
      "Is PNG to WebP lossless?",
      "Will the WebP have the same dimensions as the PNG?",
      "Can PNG to WebP reduce file size?",
      "Is my PNG uploaded to convert it?",
    ],
  },
  "/webp-to-jpg": {
    headings: ["Why convert WebP to JPG?", "Transparent WebP pixels need a background", "Set JPG quality before download"],
    faqs: [
      "How do I convert WebP to JPG?",
      "Will WebP transparency be preserved in JPG?",
      "Can I choose the JPG quality?",
      "Will the JPG have the same dimensions as the WebP?",
      "Does WebP to JPG improve compatibility?",
      "Is my WebP uploaded to convert it?",
    ],
  },
  "/webp-to-png": {
    headings: ["Why convert WebP to PNG?", "Transparency can remain transparent", "Expect the PNG to be larger in some cases"],
    faqs: [
      "How do I convert WebP to PNG?",
      "Will WebP transparency be preserved in PNG?",
      "Will WebP to PNG improve image quality?",
      "Will the PNG have the same dimensions as the WebP?",
      "Will PNG be larger than WebP?",
      "Is my WebP uploaded to convert it?",
    ],
  },
  "/rotate-image": {
    headings: ["Choose the correct rotation", "What happens to image dimensions?", "Choose the right export format"],
    faqs: [
      "How do I rotate an image online?",
      "Can I rotate an image 90 degrees?",
      "Can I rotate an image upside down?",
      "Will rotating change the image dimensions?",
      "Which formats can I download after rotating?",
      "Is my image uploaded when I rotate it?",
    ],
  },
  "/flip-image": {
    headings: ["Horizontal vs vertical flip", "What happens to image dimensions?", "Choose the right export format"],
    faqs: [
      "How do I flip an image online?",
      "What is the difference between horizontal and vertical flip?",
      "Will flipping change the image dimensions?",
      "Can I flip a selfie so it is not mirrored?",
      "Which formats can I download after flipping?",
      "Is my image uploaded when I flip it?",
    ],
  },
};

for (const [route, expected] of Object.entries(expectations)) {
  const html = read(`${route.slice(1)}.html`);
  const text = visibleText(html);

  for (const heading of expected.headings) {
    assert.ok(text.includes(heading), `${route} is missing intent-specific section: ${heading}`);
  }
  for (const marker of expected.markers ?? []) {
    assert.ok(text.includes(marker), `${route} is missing expected factual marker: ${marker}`);
  }

  assert.ok(expected.faqs.length >= 4 && expected.faqs.length <= 6, `${route} must have 4–6 useful FAQs`);
  assert.doesNotMatch(html, /"@type":"FAQPage"/, `${route} must not emit unsupported FAQPage structured data`);

  for (const question of expected.faqs) {
    assert.ok(text.includes(question), `${route} is missing visible FAQ: ${question}`);
  }

  assert.doesNotMatch(html, /<h2[^>]*>Related tools<\/h2>/, `${route} must not render a Related tools section`);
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

console.log("Verified tool intents, factual depth, footer navigation, and visible FAQ content without unsupported FAQ schema.");
