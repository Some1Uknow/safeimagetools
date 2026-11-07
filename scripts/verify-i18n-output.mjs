import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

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
const productionLocales = ["fr", "de"];
for (const locale of productionLocales) {
  assert.equal(exists(`${locale}/advertise.html`), false, "Sponsorship remains English-only during locale review");
}

for (const locale of productionLocales) {
  assert.equal(sitemap.includes(`/${locale}/`), false, `${locale} must not enter production sitemap while draft`);
}

if (reviewLocales.length === 0) {
  for (const locale of productionLocales) {
    assert.equal(exists(`${locale}.html`), false, `draft locale ${locale} must not be generated in production builds`);
  }
  console.log("Verified production build excludes all draft locale routes and sitemap entries.");
} else {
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
      assert.match(html, new RegExp(`rel="canonical" href="${escapedSiteOrigin}/${locale}(?:/|\")`), `${file} has the wrong canonical`);
      assert.match(html, /data-i18n-review-only/, `${file} is missing the review banner`);
      assert.doesNotMatch(html, /rel="alternate"[^>]+hreflang=/, `${file} must not publish draft hreflang`);
    }

    const localizedHomepage = read(`${locale}.html`);
    assert.match(localizedHomepage, new RegExp(`href="/${locale}/resize-image"`), `${locale} navigation must stay localized`);
  }
  console.log(`Verified ${reviewLocales.join(", ")} review locale routes are noindex, canonicalized, and excluded from production sitemap.`);
}
