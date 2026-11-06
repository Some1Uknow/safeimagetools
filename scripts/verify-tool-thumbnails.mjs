import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import sharp from "sharp";

const root = new URL("../", import.meta.url);
const source = await readFile(new URL("src/components/ToolDemo.astro", root), "utf8");
const paths = [...new Set([...source.matchAll(/"(\/tools\/thumbnails\/[^\"]+\.webp)"/g)].map(match => match[1]))];
const html = await readFile(new URL("dist/index.html", root), "utf8");
const prompts = JSON.parse(await readFile(new URL("reports/thumbnail-refresh-2026-11-07/prompts.json", root), "utf8"));
const cards = [...html.matchAll(/<a\b[^>]*class="[^"]*sit-tool-entry[^>]*>[\s\S]*?<\/a>/g)].map(match => match[0]);

for (const path of paths) {
  for (const [width, height, format, budget] of [
    [720, 405, "webp", 36_000], [384, 216, "webp", 12_000],
    [720, 405, "avif", 24_000], [384, 216, "avif", 8_000],
  ]) {
    const variant = path.replace(".webp", `${width === 384 ? "-384" : ""}.${format}`);
    for (const directory of ["public", "dist"]) {
      const url = new URL(`${directory}${variant}`, root);
      const metadata = await sharp(url.pathname).metadata();
      assert.equal(metadata.width, width, variant);
      assert.equal(metadata.height, height, variant);
      assert.equal(metadata.format, format === "avif" ? "heif" : "webp", variant);
      assert.ok((await stat(url)).size <= budget, `${variant} exceeds byte budget`);
    }
  }
}

for (const { slug } of prompts.assets) {
  const card = cards.find(card => card.includes(`href="/${slug}"`));
  assert.ok(card, `${slug} missing from catalogue`);
  const image = card.match(/<img\b[^>]*>/)?.[0];
  assert.ok(card.includes('type="image/avif"'), `${slug} missing AVIF source`);
  assert.ok(image?.includes("/tools/thumbnails/"), `${slug} still uses fallback demo`);
  assert.ok(image.includes("384w") && image.includes("720w") && image.includes("sizes="), `${slug} missing responsive image delivery`);
  assert.ok(image.includes('width="720"') && image.includes('height="405"'), `${slug} missing reserved dimensions`);
  assert.ok(image.includes('decoding="async"'), `${slug} missing async decoding`);
  assert.ok(image.includes(`loading="${slug === "editor" ? "eager" : "lazy"}"`), `${slug} has wrong loading priority`);
}

console.log(`Verified ${paths.length} responsive thumbnail pairs and ${prompts.assets.length} refreshed catalogue entries in the production build.`);
