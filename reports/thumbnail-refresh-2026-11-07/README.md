# Tool thumbnail refresh — 7 November 2026

Replaced all 37 thumbnails flagged for improvement in the audit, including the editor and EXIF viewer. Existing crop guides and before/after filter demonstrations remain because they already show the actual effects.

Generated with the built-in `image_gen` tool, one call per asset. The exact final prompt set is in [prompts.json](prompts.json): combine `shared` with each asset's `scene`. Per-asset JSON records preserve the generated source path. All final, project-consumed assets are saved in `public/tools/thumbnails/`; no runtime asset depends on the generated-image directory.

Each refreshed asset uses its tool slug as its filename, with these variants:

- `public/tools/thumbnails/{slug}.avif` — 720 × 405.
- `public/tools/thumbnails/{slug}-384.avif` — 384 × 216.
- `public/tools/thumbnails/{slug}.webp` — 720 × 405 fallback.
- `public/tools/thumbnails/{slug}-384.webp` — 384 × 216 fallback.

[optimized-assets.json](optimized-assets.json) lists every final path, dimension, encoding quality and byte size across the 62 mapped thumbnail assets. The new batch resizer now uses `batch-resize` consistently as its filename and tool slug.

## Visual changes

- All six PDF directions show a photo inside a recognizable red PDF document, with a prominent arrow and source/output labels.
- Format conversion preserves the photo's size and content while changing the large file label.
- Compression preserves photo dimensions and emphasizes the reduction in KB.
- Passport sizing shows a headshot and 600 × 600 crop guides.
- Rotation and flip visibly transform an asymmetrical photograph.
- Bulk tools show multiple input and output images.
- GIF tools show frames/video becoming a recognizable looping GIF; thumbnails themselves are static.
- Watermarks are large enough to see at catalogue size.
- Base64, EXIF, editing, square padding, pixel/KB resizing and social previews have literal visual cues.

Contact sheets: [first 20](contact-sheet-1.webp), [remaining 17](contact-sheet-2.webp).

## Performance

Native `picture`, `srcset` and correct catalogue breakpoints serve AVIF with WebP fallback. Non-priority images stay lazy-loaded and all reserve dimensions and decode asynchronously. No client JavaScript was added.

Every AVIF is below 8,000 bytes at 384px or 24,000 bytes at 720px. WebP fallbacks are below 12,000 or 36,000 bytes respectively. Byte limits and built HTML integration are checked by `node scripts/verify-tool-thumbnails.mjs`; `node scripts/optimize-tool-thumbnails.mjs` reproduces the encodings from locally available generation sources, or from the saved WebP when sources are absent.

The first WebP-only implementation reduced mobile performance to 95. Adding AVIF resolved that regression. The final local production-build measurements are:

| Metric | Mobile before | Mobile final | Desktop before | Desktop final |
| --- | --- | --- | --- | --- |
| Lighthouse performance | 97 | 97 | 100 | 100 |
| First contentful paint | 1.507s | 1.527s | 0.391s | 0.392s |
| Largest contentful paint | 2.496s | 2.406s | 0.635s | 0.613s |
| Cumulative layout shift | 0 | 0 | 0 | 0 |
| Total blocking time | 0ms | 0ms | 0ms | 0ms |

These are local lab runs, not a field-performance guarantee. Full run summaries and trace/report paths are retained in [lighthouse-before.json](lighthouse-before.json) and [lighthouse-after.json](lighthouse-after.json).

## Verification

- `pnpm check`: zero errors, zero warnings; two existing analytics hints.
- ESLint on both thumbnail scripts: passed.
- `pnpm build:fast`: passed and refreshed the `dist` served on localhost:4345.
- Thumbnail verifier: all 62 mapped asset sets and 37 refreshed catalogue entries passed.
- Real Chromium at 1440px/DPR 1 and 412px/DPR 2: all 79 thumbnail image elements decoded, zero broken images, zero horizontal overflow. Desktop selected the 384px AVIF variants; high-density mobile selected 720px AVIF variants. Lazy loading remained active on 78 of 79 image elements before the test forced the remaining images to load.
