# New tools and guides release

Prepared 19 October 2026, after the separate IndexNow release `2c173dc`.

## Included

- `/gemini-watermark-remover`: browser-local visible-mark processing with a disposable worker, original/result comparison and PNG download. The engine is pinned with its MIT notice and provenance.
- `/guides/how-to-batch-resize-images`: actual browser-exported examples of mixed image shapes.
- `/batch-convert`: HEIC/HEIF input support using the existing disposable decoder and a lossless PNG bridge. HEIC batch conversion requires an active Premium entitlement at selection and processing. Free JPG/PNG/WebP batches retain their five-file allowance, and the single-image HEIC converter remains free.
- `/guides/how-to-batch-convert-heic-to-jpg`: Premium instructions and an actual conversion example.
- Registry-driven discovery, contextual guide links, static metadata and sitemap coverage.

The paywall redesign and popup authentication flow are not part of this release. The existing benefits panel only adds HEIC to its current feature wording.

## Review corrections

- Prevented an older Gemini export callback from finishing or stopping a replacement job after cancellation. Added a controlled delayed-encoding regression test.
- Corrected Premium wording in both guides, the uploader, batch help and the existing benefits copy.
- Completed the requested SEO content and humanizer audits; see `CONTENT-AUDIT.md` and `guide-content-metrics.json`.
- Included an independent 48 × 48 libheif reference for the collection fixture to verify full-size batch output orientation/content.
- Kept the new IndexNow verification file covered by the static-output check.

## Validation

The full production build passes type checking, ESLint, 140 logic tests, 16 SEO tests, Astro generation and all static/content/tool-depth/resize verifiers. The four-browser suite passed 130 tests with 10 intentional skips and no failures. Projects: desktop Chrome, desktop Firefox, mobile Chrome and mobile WebKit. The skips are optional asset capture and desktop-only stress cases. A final eight-test Chrome smoke run also passed after the last copy edits, and refreshed the saved screenshots and example outputs. Details are in `browser-validation.json`.

The engine research uses five upstream-maintainer sample images, three plain-colour clean controls, a clean photograph and altered-input checks. Results are in the benchmark JSON files. These checks are not an independent reconstruction ground truth or a removal-success forecast. The engine's internal quality label is not a guarantee of visual quality; the UI shows both images for comparison.
