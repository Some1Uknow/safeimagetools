# Local release review: visible SafeImageTools changes

## Review state

- Preview: `http://127.0.0.1:4345/` (local build using the staging environment settings).
- Utility preview: `http://127.0.0.1:4345/watermark-image`, `http://127.0.0.1:4345/blur-face`, `http://127.0.0.1:4345/photo-collage`, and `http://127.0.0.1:4345/bulk-crop`.
- Candidate branch: `release/safeimagetools-stage-2026-10-28`, based on staging commit `25ba6eeefa2e382bbbee707418d820294cb44071`.
- The original mixed working branch remains untouched. The candidate has passed its local gates. Remote publishing and staging checks are now authorized and are in progress; no push or deployment has occurred yet.
- Social platform preset pages and country-specific passport tools remain future scope.

## New tool pages

All 19 pages use the same direct flow: the shared upload box opens a full-page editor as soon as files are selected, then the result screen offers the relevant download. The editor uses the existing task toolbar and preview/controls layout; the page behind the editor is locked from scrolling. Upload areas show supported files and the relevant count, file-size, pixel, page, frame, or processing limits. The pages explain when files stay in the browser, when a conversion changes format, and where browser/device support limits apply.

| Category | Page | Visible controls and result |
| --- | --- | --- |
| Crop | `/bulk-crop` | Drag on the reference image to draw a crop, then move or resize its visible frame. The same relative crop applies to the batch. Per-image results, individual downloads, and a ZIP of successes use the existing first-five free and credit confirmation policy. |
| Crop | `/circle-crop` | Centered square/circle mask preview. PNG and WebP remain those formats; JPG downloads as PNG for transparent corners. |
| Crop | `/photo-collage` | Choose a balanced grid, photo strip, portrait stack, or three-across template; choose 2–9 photo slots; add, replace, or remove images in visible slots. Matching inputs default to their source format; mixed JPG/PNG/WebP inputs require an explicit format. JPG output uses the selected solid background; transparent output requires PNG or WebP. |
| Convert | `/image-to-avif` | Converts to AVIF only when the browser returns valid AVIF bytes; unsupported encoders show an actionable error. |
| Privacy | `/blur-face` | Draw a rectangular area directly on the photo, move it, resize it with a large touch target, and choose a blur or pixelation strength. The selected effect is shown live. It does not claim automatic face detection. JPG, PNG, and WebP downloads preserve the source format; PNG and WebP retain transparency. |
| Resize | `/resize-pixels-kb` | Common square, landscape, portrait, and small-size presets, plus a collapsed custom dimensions/file-size form. The result keeps requested dimensions and source format and reports an unattainable byte target honestly. |
| Resize | `/resize-cm-mm` | Common print-size presets, DPI choices, whole-photo/fill-and-crop choices, and collapsed custom centimeter/millimeter fields. The page explains JPG/PNG resolution metadata and WebP reader limitations. |
| Compress | `/signature-resizer` | Common file-size choices and a collapsed custom field. Source dimensions and format are retained; an unattainable target is reported. |
| Editor | `/combine-images` | Two separate image slots, side-by-side or stacked layout, background, and output format. Mixed formats require a deliberate choice. |
| Watermark | `/bulk-watermark` | Batch text or logo watermark with a visual position grid, small/medium/large scale choices, subtle/standard/bold opacity choices, tiling, and a matching representative-image preview. Per-file results, individual downloads, and a ZIP of successes use existing batch credit rules. |
| Watermark | `/watermark-image` | Single-photo text or logo watermark with a live preview, visual position, size, opacity, color, and tiling controls. Downloads as the source JPG, PNG, or WebP format. Visible in the homepage “All” view and the Watermark filter. |
| Documents | `/image-to-pdf` | Ordered image pages, A4/Letter/original page sizes, fit/fill controls, and one-page-per-image PDF output with EXIF orientation preserved. |
| Documents | `/pdf-to-image` | Page scale and JPG/PNG controls, page previews, individual downloads, and ZIP output. |
| Developer | `/favicon-generator` | Fill/balanced/roomy artwork-spacing choices and previews sized for small icons; downloads a ZIP with PNG sizes, ICO, web manifest, and HTML snippet. |
| Developer | `/og-image-generator` | Title, supporting line, color or optional image background; fixed 1200 × 630 PNG result. |
| Developer | `/image-to-base64` | Creates a selectable/copyable data URI describing the original bytes and actual MIME type. |
| GIF & animation | `/gif-maker` | Reorderable image frames, frame delay, width, palette size, and play-once/three-times/continuous loop controls. |
| GIF & animation | `/video-to-gif` | MP4/WebM clip start and end, frame rate, and width controls; visible duration, frame, file-size, and memory limits. |
| GIF & animation | `/compress-gif` | Color-count and scale controls; reports if the output is larger and preserves source timing, transparency, and loop behavior. |

## Existing pages and shared UI

- The one-file and composition utilities reuse the existing `UploadZone` and `TaskToolbar`; choosing a file opens the full-page editor immediately. The result view stays full-screen for preview and download. There are no extra numbered tabs or continue screens.
- The upload box now uses the exact existing tool styling while keeping tool-specific file labels and limits. Multi-file tools say “Select images”; PDF, video, and GIF tools use the matching file type.
- The edit workspace uses the existing fixed editor shell, with the task toolbar above a central preview and controls beside it on desktop or below it on mobile. The document scroll is locked while the editor or result is open. On phones, the toolbar uses compact visible labels while retaining full accessible names, and the preview keeps a useful minimum height.
- The single-result view follows the existing result screen: centered preview, file facts, one clear download action, and “Edit again.” Multiple successful files keep individual downloads and the ZIP action.
- Bulk Crop and Bulk Watermark use the existing batch layout, with selected files and settings together before processing. The Watermark page now shows an enlarged live preview beside the image list; after images are selected, its upload area compacts so the preview and settings are visible together on desktop. Text, placement, size, opacity, and tiling changes update the preview. Results preserve individual successes and offer a ZIP of successful outputs. The existing first-five free and credit confirmation flow is unchanged.
- Progress, cancellation, errors, reset, and successful-only downloads are presented in the step where the visitor needs them. Preview images only render after a current file-owned object URL exists; unavailable previews show explanatory text.
- Final Impeccable detector pass on the utility workspace and catalogue components returned no findings. The earlier `broken-image` warning on `UtilityWorkspace.tsx` was a conditional-rendering false positive: the preview `<img>` exists only while a valid file-owned object URL is present. Its existing suppression is limited to that rule and file.
- Crop and face-blur selection boxes support pointer and keyboard movement/resizing. Their handles have 44 px touch targets. The preview geometry uses the rendered image bounds so letterboxing does not shift the selected area.
- The visible corner dot alone starts a resize gesture; dragging inside the selection moves it even on small rectangles. Bulk results list each failed filename and reason beside successful downloads, while ZIPs contain only successful files.
- Batch files remain selected if the user changes resize settings while image checks are still running. No-op originals stay out of paid processing and ZIPs.

- The home tool catalogue has new family filters for Documents, Developer, GIF & animation, and Watermark. The All view starts with five fixed popular-tool shortcuts, then shows every tool once under category headings. A search field above the first section searches all catalogue cards and shows the live result count; its placeholder includes the current number of tools. Tool descriptions use slightly smaller type. There is no per-user recent-tools tracking or browser storage. The five shortcuts are fixed picks; Mixpanel is configured for event sending only and is not used to query a global popularity ranking. Bulk Crop and Bulk Watermark remain available under their own categories and in the Bulk filter without duplicate cards.
- The homepage catalogue uses five columns on wide desktop screens, four at medium widths, two on smaller tablet and mobile widths, and one on narrow phones. Existing category filters use the same card elements and retain category headings in All.
- New utility cards now use 19 generated, tool-specific 720 × 405 WebP illustrations in the existing thumbnail component. The set totals 422 KB; every image uses the established lazy-load, async-decode, and fixed-dimension path. Existing bulk results also show the actual output preview beside each successful file.
- The shared image editor now offers still JPG, PNG, and WebP uploads and tells visitors to convert AVIF first. It verifies file contents and keeps the source format in downloaded edits.
- Upload guidance across the utility pages now states accepted file types and input limits. Bulk pages also explain the existing first-five free and credit-confirmation behavior.
- Homepage privacy and pricing labels now say that most edits stay local, identify the AI upload exceptions, and explain sign-in/credit requirements more precisely.
- `/about`, `/privacy`, `/terms`, the homepage FAQs, `/bulk-tools`, `/batch-convert`, and `/bulk-background-remover` now describe the current credit rules and the 24-hour AI-job retention/deletion policy without promising immediate deletion.
- Updated guides: `/guides/how-to-resize-photo-for-a-form`, `/guides/how-to-remove-metadata-from-photos`, `/guides/how-to-check-photo-metadata-after-removal`, `/guides/how-to-batch-resize-images`, and `/guides/how-to-batch-convert-heic-to-jpg`.
- AdSense is commented out in the shared site layout, so its script is not loaded.
- New utility pages have page metadata, FAQ copy, and catalogue/structured-data entries. The sitemap and `llms.txt` reflect the added pages and corrected service descriptions.

## Cross-tool behavior changes

- Ordinary edits preserve the detected source format in encoded bytes, Blob MIME, filename, and ZIP entries. Face blur follows this rule for JPG, PNG, and WebP. Collages of matching inputs default to that format; mixed inputs require a visible output choice. JPG collage output uses the selected solid background, and transparent output uses PNG or WebP. Unsupported encoders fail clearly instead of relabeling PNG bytes.
- Input content is identified by signature where relevant; filenames and browser MIME labels are not treated as proof of file format.
- Bulk operations retain successful results when another file fails. Failed or cancelled files do not discard completed outputs or consume credits; the ZIP contains successes only.
- Batch credit reservation, successful-result settlement, and release on failure/cancellation continue through the existing first-five and credit lifecycle.
- Cancellation and reset prevent stale results from appearing. Image, video, PDF, and GIF work releases its browser resources on completion, failure, or cancellation.
- GIF compression preserves frame timing, transparency, disposal, and loop semantics. Image-to-PDF preserves EXIF display orientation.

## Local verification

- `pnpm check`: passed, 271 Astro files, 0 errors/warnings/hints.
- `pnpm lint`: passed.
- `pnpm test:logic`: passed, 163 tests.
- `pnpm test:seo`: passed, 16 tests.
- Staging `pnpm build:ci` and static/content/tool-depth/resize checks: passed; 103 pages built. Static output now also checks all 19 utility illustrations for 720 × 405 WebP, lazy/async loading, a 40 KiB per-image limit, and a 512 KB combined budget.
- `scripts/verify-staging-deploy.mjs`: passed against the configured staging target.
- `pnpm test:formats`: passed, 420 desktop/mobile Chrome cases, including JPG/PNG/WebP signatures, MIME, extensions, dimensions, alpha, and ZIP content.
- `pnpm test:utilities`: passed, 76 desktop/mobile Chrome cases, including face-blur movement/resize/export geometry, utility workflows, reset/cancel behavior, and downloads.
- Focused bulk navigation, first-five selection, partial-failure, and successful-only ZIP checks are included in the utility and monetization suites.
- `pnpm test:utilities:layout`: passed, 2 cases checking all 19 upload routes and Blur Face, Photo Collage, Bulk Crop, and Bulk Watermark edit states at 320 px and 1440 px for overflow, visible controls, keyboard focus, preview space, and page-scroll locking.
- Focused single-image watermark browser checks: passed, 4 desktop/mobile Chrome cases. Confirmed the homepage card is visible in All and Watermark, opens `/watermark-image`, and the editor previews text and logo, applies position changes, and downloads valid PNG bytes at the original dimensions.
- New thumbnail browser checks: passed, 2 desktop/mobile Chrome cases. Scrolled to and decoded all 19 images; verified their 720 × 405 intrinsic size and existing lazy/async load attributes.
- Focused Bulk Watermark preview test: passed; confirmed the selected photo is rendered at usable size and changing watermark text or placement updates the visible preview.
- `pnpm test:utilities:webkit`: passed, 4 representative AVIF, PDF, GIF, and video cases in desktop WebKit.
- `pnpm test:runtime`: passed, 28 tests.
- Staging-deploy and analytics-output Node checks: passed, 17 tests, including database-migration workflow triggers.
- Analytics attribution browser checks: passed, 4 desktop/mobile cases using a disposable local token and mocked Mixpanel requests. This does not verify remote analytics integration.
- Staging Wrangler dry run: passed; 403 asset files read.
- `pnpm test:monetization`: passed, 22/22 against disposable local PostgreSQL, including crop/watermark reservation, settlement, failure, cancellation, duplicate-request, and migration compatibility cases.
- `pnpm test:premium:01`: passed, 13/13 against a newly created empty disposable PostgreSQL database. The first rerun targeted a reused test database and correctly refused to treat its existing schema as fresh; the clean-database run passed.
- `pnpm verify:prepush`: passed end-to-end after all implementation changes, with the staging build artifact retained through browser tests and Wrangler dry run. It ran type/check, lint, logic/SEO, monetization, format (420), utility desktop/mobile (76), responsive layout (2), WebKit (4), runtime (28), staging/analytics (17), and the staging Wrangler dry run with 403 assets read.
- `git diff --check`: passed.
- The browser gates require temporary loopback permission in this environment; the complete rerun with that access passed. Database suites used only local, disposable test databases.
- Database tests ran only against disposable loopback databases. No real billing, AI credit, or remote staging integration has yet been exercised.

## UI screenshots

- [Blur Face upload at 320 px](screenshots/blur-face-upload-320.png) and [desktop](screenshots/blur-face-upload-1440.png).
- [Blur Face editor at 320 px](screenshots/blur-face-edit-320.png) and [desktop](screenshots/blur-face-edit-1440.png).
- [Blur Face result screen](screenshots/blur-face-result-1440.png).
- [Photo Collage editor at 320 px](screenshots/photo-collage-edit-320.png).
- [Bulk Watermark editor with live preview at 1440 px](screenshots/bulk-watermark-edit-1440.png).
- [Contact sheet of all new tool thumbnails](screenshots/new-tools-thumbnails-contact-sheet.png).
- [Thumbnail plan and per-tool visual directions](THUMBNAILS-PLAN.md).

## Remote release status

The user has authorized the full staging-based release. The local implementation and required pre-push checks are complete; the remote release steps remain outstanding. Record the release branch commit, staging PR and required CI, migration backup/application evidence, Railway staging backend deployment, Cloudflare staging deployment, remote browser checks, staging-to-main PR, merge SHA, and production workflow/smoke results here as each is completed. Do not call the release complete until the verified candidate reaches main.
