import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { defaultLocale, localeDefinitions } from "../lib/i18n/locales.ts";

const dist = path.resolve("dist");
const exists = (file) => fs.existsSync(path.join(dist, file));
const read = (file) => fs.readFileSync(path.join(dist, file), "utf8");
const reviewLocales = (process.env.I18N_REVIEW_LOCALES ?? "")
  .split(",")
  .map((locale) => locale.trim())
  .filter(Boolean);
const siteOrigin = (process.env.PUBLIC_SITE_URL ?? "https://safeimagetools.com").replace(/\/+$/, "");
const escapedSiteOrigin = siteOrigin.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const sitemap = read("sitemap.xml");
const stagingBuild = process.env.PUBLIC_DEPLOYMENT_ENVIRONMENT === "staging";
const draftLocales = localeDefinitions
  .filter((locale) => locale.code !== defaultLocale && locale.status === "draft")
  .map((locale) => locale.code);
const publishedLocales = localeDefinitions
  .filter((locale) => locale.code !== defaultLocale && locale.status === "published")
  .map((locale) => locale.code);
const nonDefaultLocales = [...draftLocales, ...publishedLocales];

for (const locale of nonDefaultLocales) {
  assert.equal(exists(`${locale}/advertise.html`), false, "Sponsorship remains English-only for non-default locales");
}

for (const locale of draftLocales) {
  assert.equal(sitemap.includes(`/${locale}/`), false, `draft locale ${locale} must not enter production sitemap`);
  assert.equal(exists(`${locale}.html`), false, `draft locale ${locale} must not be generated in production builds`);
}

for (const locale of publishedLocales) {
  assert.ok(exists(`${locale}.html`), `published locale ${locale} homepage is missing`);
  assert.ok(sitemap.includes(`/${locale}/`), `published locale ${locale} must be in the production sitemap`);

  for (const file of [
    `${locale}.html`,
    `${locale}/resize-image.html`,
    `${locale}/bulk-crop.html`,
    `${locale}/bulk-watermark.html`,
    `${locale}/guides/image-aspect-ratios.html`,
    `${locale}/faq.html`,
  ]) {
    const html = read(file);
    assert.match(html, new RegExp(`<html lang="${locale}"`), `${file} has the wrong html language`);
    assert.match(html, stagingBuild ? /<meta name="robots" content="noindex,nofollow"/ : /<meta name="robots" content="index,follow"/, `${file} robots policy is wrong for a ${stagingBuild ? "staging" : "published"} build`);
    assert.match(html, new RegExp(`rel="canonical" href="${escapedSiteOrigin}/${locale}(?:/|")`), `${file} has the wrong canonical`);
    assert.doesNotMatch(html, /data-i18n-review-only/, `${file} must not show the draft review banner`);
    for (const other of ["en", locale]) {
      assert.match(html, new RegExp(`rel="alternate"[^>]+hreflang="${other}"`), `${file} must publish reciprocal hreflang`);
    }
  }

  const localizedHomepage = read(`${locale}.html`);
  assert.match(localizedHomepage, new RegExp(`href="/${locale}/resize-image"`), `${locale} navigation must stay localized`);
}

if (publishedLocales.includes("fr")) {
  assert.match(read("fr/bulk-crop.html"), /<title>Recadrer des images par lot \| SafeImageTools<\/title>/);
  const watermark = read("fr/bulk-watermark.html");
  assert.match(watermark, /<title>Filigraner des images par lot \| SafeImageTools<\/title>/);
  assert.match(watermark, /<meta name="description" content="Ajoutez le même texte ou logo à plusieurs images/);
}

if (reviewLocales.length > 0) {
  for (const locale of reviewLocales) {
    assert.ok(exists(`${locale}.html`), `review locale ${locale} homepage is missing`);
    for (const route of ["resize-image", "bulk-crop", "guides/image-aspect-ratios", "faq"]) {
      assert.ok(exists(`${locale}/${route}.html`), `review locale ${locale} is missing ${route}`);
    }

    for (const file of [
      `${locale}.html`,
      `${locale}/resize-image.html`,
      `${locale}/bulk-crop.html`,
      `${locale}/guides/image-aspect-ratios.html`,
      `${locale}/faq.html`,
    ]) {
      const html = read(file);
      assert.match(html, new RegExp(`<html lang="${locale}"`), `${file} has the wrong html language`);
      assert.match(html, /<meta name="robots" content="noindex,nofollow"/, `${file} must be noindex in review builds`);
      assert.match(html, new RegExp(`rel="canonical" href="${escapedSiteOrigin}/${locale}(?:/|")`), `${file} has the wrong canonical`);
      assert.match(html, /data-i18n-review-only/, `${file} is missing the review banner`);
      assert.doesNotMatch(html, /rel="alternate"[^>]+hreflang=/, `${file} must not publish draft hreflang`);
    }

    const localizedHomepage = read(`${locale}.html`);
    assert.match(localizedHomepage, new RegExp(`href="/${locale}/resize-image"`), `${locale} navigation must stay localized`);
  }
}

console.log(
  draftLocales.length === 0 && publishedLocales.length === 0
    ? "Verified production build excludes all draft locale routes and sitemap entries."
    : `Verified published locales (${publishedLocales.join(", ") || "none"}) are indexable, canonicalized, hreflang-linked, and in the sitemap; draft locales (${draftLocales.join(", ") || "none"}) remain excluded.`,
  reviewLocales.length > 0 ? `Verified ${reviewLocales.join(", ")} review locale routes are noindex, canonicalized, and excluded from production sitemap.` : "",
);
