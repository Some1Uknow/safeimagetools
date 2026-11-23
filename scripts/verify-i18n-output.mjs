import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const dist = path.resolve("dist");
const exists = (file) => fs.existsSync(path.join(dist, file));
const read = (file) => fs.readFileSync(path.join(dist, file), "utf8");
const reviewLocales = (process.env.I18N_REVIEW_LOCALES ?? "").split(",").map((locale) => locale.trim()).filter(Boolean);
const staging = process.env.PUBLIC_DEPLOYMENT_ENVIRONMENT === "staging";
const origin = (process.env.PUBLIC_SITE_URL ?? "https://safeimagetools.com").replace(/\/+$/, "");
const sitemap = new Set(Array.from(read("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g), ([, url]) => url));
const frenchPaths = new Map([
  ["/fr", ["/", "fr.html", "index.html", "Outils d’image gratuits en ligne"]],
  ["/fr/guides/image-aspect-ratios", ["/guides/image-aspect-ratios", "fr/guides/image-aspect-ratios.html", "guides/image-aspect-ratios.html", "Rapports largeur–hauteur des images"]],
]);

const localizedSitemap = [...sitemap].filter((url) => /^\/(fr|de)(\/|$)/.test(new URL(url).pathname));
assert.deepEqual(localizedSitemap.sort(), [...frenchPaths.keys()].map((route) => origin + route).sort());

for (const [route, [englishRoute, frenchFile, englishFile, title]] of frenchPaths) {
  const french = read(frenchFile);
  const english = read(englishFile);
  assert.ok(french.includes('<html lang="fr"'));
  assert.ok(french.includes(`<title>${title} | SafeImageTools</title>`));
  assert.ok(french.includes(`rel="canonical" href="${origin}${route}"`));
  assert.doesNotMatch(french, /data-i18n-review-only/);
  for (const link of ["/about", "/privacy", "/terms", "/contact"]) assert.ok(french.includes(`href="${link}" hreflang="en"`));
  assert.ok(french.includes(`name="robots" content="${staging ? "noindex,nofollow" : "index,follow"}"`));
  for (const html of [french, english]) {
    const alternates = [...html.matchAll(/rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)]
      .map(([, lang, url]) => [lang, url]);
    assert.deepEqual(alternates, staging ? [] : [
      ["en", origin + englishRoute],
      ["fr", origin + route],
      ["x-default", origin + englishRoute],
    ]);
  }
}

for (const locale of ["fr", "de"]) {
  assert.equal(exists(`${locale}/advertise.html`), false, "Sponsorship is English-only");
  if (!reviewLocales.includes(locale)) {
    assert.equal(exists(`${locale}/resize-image.html`), false, "Draft tool must stay out of this build");
    if (locale === "de") assert.equal(exists("de.html"), false, "German must stay out of this build");
    continue;
  }
  for (const route of ["resize-image", "bulk-crop", "faq"]) {
    const file = `${locale}/${route}.html`;
    const html = read(file);
    assert.ok(html.includes(`<html lang="${locale}"`));
    assert.ok(html.includes(`rel="canonical" href="${origin}/${locale}/${route}"`));
    assert.match(html, /<meta name="robots" content="noindex,nofollow"/);
    assert.match(html, /data-i18n-review-only/);
    assert.doesNotMatch(html, /rel="alternate"[^>]+hreflang=/);
  }
}
console.log("Verified reviewed French routes, reciprocal alternates, matching canonicals, and isolation of draft pages.");
