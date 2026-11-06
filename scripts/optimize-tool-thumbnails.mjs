import { readFile, writeFile, stat } from "node:fs/promises";
import sharp from "sharp";

const source = await readFile(new URL("../src/components/ToolDemo.astro", import.meta.url), "utf8");
const paths = [...new Set([...source.matchAll(/"(\/tools\/thumbnails\/[^\"]+\.webp)"/g)].map(match => match[1]))];
const reportRoot = new URL("../reports/thumbnail-refresh-2026-11-07/", import.meta.url);
const records = [];

for (const path of paths) {
  const output = new URL(`../public${path}`, import.meta.url);
  const slug = path.split("/").at(-1).replace(".webp", "");
  // The catalogue slug and filename predate each other for this tool.
  const generationSlug = slug === "bulk-image-resizer" ? "batch-resize" : slug;
  let input;
  try {
    const provenance = JSON.parse(await readFile(new URL(`${generationSlug}.json`, reportRoot), "utf8"));
    input = await readFile(provenance.source);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    input = await readFile(output);
  }
  const variants = [];
  for (const [width, height, format, budget] of [
    [720, 405, "webp", 36_000], [384, 216, "webp", 12_000],
    [720, 405, "avif", 24_000], [384, 216, "avif", 8_000],
  ]) {
    let quality = format === "avif" ? 52 : 80;
    const minimumQuality = format === "avif" ? 32 : width === 384 ? 45 : 60;
    let buffer;
    do {
      buffer = await sharp(input).resize(width, height).toFormat(format, { quality, effort: 6 }).toBuffer();
      if (buffer.length <= budget || quality === minimumQuality) break;
      quality -= 5;
    } while (true);
    if (buffer.length > budget) throw new Error(`${slug} ${width}px exceeds ${budget} byte budget`);
    const target = new URL(output.href.replace(".webp", `${width === 384 ? "-384" : ""}.${format}`));
    await writeFile(target, buffer);
    variants.push({ width, height, format, quality, bytes: (await stat(target)).size, path: target.pathname.split("/public")[1] });
  }
  records.push({ slug, variants });
}

await writeFile(new URL("optimized-assets.json", reportRoot), `${JSON.stringify(records, null, 2)}\n`);
console.log(`Optimized ${records.length} thumbnails at 384px and 720px; AVIF meets 8 KB / 24 KB and WebP meets 12 KB / 36 KB budgets.`);
