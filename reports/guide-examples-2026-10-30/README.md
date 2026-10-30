# Guide evidence and attribution implementation

Candidate completed: 2026-10-30, Asia/Kolkata. Not deployed by this task. No homepage, editor, authentication, checkout, navigation or performance configuration changes were made for this work. Existing unrelated working-tree edits were preserved.

## Delivered

- `/guides/how-to-compress-an-image-to-100kb`: actual 100 KB target export, 99,984 bytes at 1200 × 800.
- `/guides/how-to-resize-photo-for-a-form`: example requirements explicitly labelled as hypothetical, followed by actual 600 × 800 fit and 50 KB compression exports. Final JPG is 49,776 bytes at 600 × 800. Real application acceptance remains determined by the form.
- `/guides/crop-vs-resize`: same input shown as square crop, proportional resize, white-padded fit and visibly distorted stretch.
- Shared GuideAttribution component across 40 generated and four standalone guides, with consistent Article author/publisher metadata. Explicit existing dates retained; missing dates are omitted rather than assigned a fallback. The three substantively reviewed guides are dated 2026-10-30. The two remaining standalone guides receive attribution only, without an invented review date.
- Answers and tool actions precede examples. Examples are static HTML, lazy-loaded sized WebP previews, exact-byte tables and downloadable untouched JPG exports. No additional client JavaScript or editor hydration.

## Reproducibility

`public/examples/worked/results.json` records production origin, UTC capture time, Chromium version, viewport, settings, actual dimensions/bytes and SHA-256 hashes. `scripts/seo/capture-guide-worked-examples.mjs` reproduces the uploads, UI settings and downloads. It defaults to production, blocks external analytics requests and processes only the existing public landscape sample. Run from repository root with `node scripts/seo/capture-guide-worked-examples.mjs`. This intentionally replaces evidence files; review new results and matching editorial claims before publishing any regenerated set. The existing landscape sample and its Unsplash source credit are retained. JPG downloads are untouched production exports; WebP previews are display derivatives.

UTC capture is 2026-10-29, corresponding to the local review date of 2026-10-30. The guide methodology records the UTC capture date; review dates use the local editorial date.

## Verification completed

- `pnpm check`: zero errors/warnings, two existing analytics hints.
- `pnpm lint`: passed.
- `pnpm test:seo`: 19 passed, including actual file metadata, byte counts, hashes and preview dimensions.
- Production `pnpm build:ci`: passed static output, Markdown generation, sitemap, i18n, content foundation, tool-depth and resize-output checks. Build warnings concerned existing HEIC/GIF dependencies.
- Guides: six browser checks passed across desktop Chromium, mobile Chromium and desktop WebKit. All generated guides checked with JavaScript disabled; targeted guides checked for schema/date agreement, working JPG links, image decoding and no page-wide overflow at 320, 390, 768 and 1440 pixels.
- Guide directory: two Chromium desktop/mobile checks passed for images and topic filters.
- Compression, resize and square-crop tools: six Chromium desktop/mobile checks passed for select, settings, output, download and edit again.
- Six example screenshots captured in `screenshots/`; mobile form/compression and desktop crop comparisons visually inspected. No blocked text, image distortion introduced by display markup or page-wide overflow observed. Stretch sample intentionally demonstrates distortion.

## Release and measurement record

| Field | Value |
|---|---|
| Candidate date | 2026-10-30 |
| Live release date | Pending deployment; do not treat candidate date as launch |
| Substantively changed URLs | Three URLs listed above |
| Additional scope | Attribution/schema consistency on remaining guides |
| Suggested review | Approximately 28 days after actual deployment |

At deployment, record the actual date and candidate SHA here. Compare the three pages' Search Console clicks/impressions and existing guide-to-tool events against a comparable preceding period. Account for data volume, seasonality and other releases; do not infer causality from movement alone. No new analytics system or tracking was introduced. Live release, Search Console recrawl verification and a future 28-day comparison are not claimed as completed.
