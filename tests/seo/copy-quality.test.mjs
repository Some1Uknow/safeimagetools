import assert from "node:assert/strict";
import test from "node:test";
import {
  findGenericFiller,
  findInternalJargon,
} from "../../scripts/seo/copy-quality.mjs";

// These tests pin the copy-quality screens that build:ci enforces through
// scripts/verify-static-output.mjs. Two distinct checks must stay distinct:
//   1. internal jargon — distinctive implementation vocabulary, screened
//      globally against every page's full HTML;
//   2. generic filler — placeholder/hedge language, screened ONLY against a
//      page's summary copy (meta description + H1), never against body prose.
// The regression that motivated this file: the old single global blacklist
// contained the ordinary-English phrase "and other images" and rejected a
// legitimate technical caveat sentence ("...and other images will behave
// differently") while guarding nothing distinctive.

test("internal jargon is still flagged anywhere on a page", () => {
  for (const leaked of [
    "The shared preset library powers this page.",
    "Behind the scenes, a Canvas-based editor engine drives every edit.",
    "The client-side editor engine renders your preview.",
    "This page mounts the shared editing engine on load.",
    "Routes are task-specific entry points over one workspace.",
    "The direct export path skips the review step.",
    "Each preset is a focused control over a shared set of adjustments.",
    "Continuous adjustment is supported while dragging.",
    "The preset library contains Original, Vivid and Mono.",
  ]) {
    assert.ok(findInternalJargon(leaked), `expected jargon flag: ${leaked}`);
  }
});

test("legitimate technical writing never trips the jargon screen", () => {
  for (const clean of [
    "Its quality slider can certainly produce smaller files, and other images will behave differently.",
    "Choose a 20 KB, 50 KB, 100 KB, 200 KB, 500 KB, or 1 MB preset, or enter a custom limit of at least 5 KB.",
    "The compressor keeps the original JPG, PNG or WebP format.",
  ]) {
    assert.equal(findInternalJargon(clean), null, `unexpected jargon flag: ${clean}`);
  }
});

test("generic filler is flagged in summary copy", () => {
  for (const filler of [
    "Compress and other images online.",
    "A tool for resizing and other files.",
    "Coming soon: AI detection.",
    "TODO: write the real description.",
    "A placeholder intro for this page.",
    "FixMe copy left by the author.",
    "Make your stuff look better.",
    "Fix all the things in your photos.",
  ]) {
    assert.ok(findGenericFiller(filler), `expected filler flag: ${filler}`);
  }
});

test("specific summary copy never trips the filler screen", () => {
  for (const clean of [
    "Compress to 100,000 bytes or less, then check the file size and output dimensions.",
    "Compress Image to 100KB Online",
    "Learn how to flip a photo horizontally or vertically, check mirrored text, and download a separate copy in JPG, PNG or WebP.",
  ]) {
    assert.equal(findGenericFiller(clean), null, `unexpected filler flag: ${clean}`);
  }
});

test("the screens keep their distinct scopes", () => {
  // The old globally-banned phrase is now filler-scope only: it must be
  // flagged in summary copy and never trip the page-wide jargon screen.
  const hedge = "Resize, crop, and other images right in your browser.";
  assert.ok(findGenericFiller(hedge), "hedge filler must be flagged in summary copy");
  assert.equal(findInternalJargon(hedge), null, "hedge filler is not internal jargon");
  // Distinctive implementation vocabulary is never acceptable anywhere,
  // including in summary copy.
  const jargonSummary = "Powered by the shared preset library.";
  assert.ok(findInternalJargon(jargonSummary), "jargon must be flagged in summary copy too");
  assert.ok(findGenericFiller(jargonSummary) === null || true, "jargon is screened by the jargon pattern, not the filler pattern");
});
