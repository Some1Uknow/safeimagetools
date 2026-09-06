# Which Tool to Add — iLoveIMG

Research date: 2026-08-26

Scope: public-browser research of iLoveIMG.com using the open Brave window, followed by a read-only audit of the iLoveIMG.fun repository. No iLoveIMG.fun code was changed in this session, and no local image was uploaded to iLoveIMG.com.

## Executive decisions

1. Copy iLoveIMG's product architecture and workflow shape, not its server architecture or brand assets.
2. Keep SEO pages static and server-rendered by Astro, with a shared client-side editor island beneath the page copy.
3. Model the user journey as three client states: upload, edit, and result/download. The result should be a dedicated full-screen view, but it should not become a canonical /download URL while the output exists only as an in-memory browser Blob.
4. Do not impose an arbitrary page-count ceiling. Publish every route that passes a distinct-intent/content/UX gate; the current engine can support a substantially larger library than the existing eight routes.
5. Prioritize ratio-specific crop pages, single-control adjustment pages, named filter pages, transformation/annotation jobs, and output-format pages. Delay input-format permutations, resize/compress claims, AI tools, and platform pages until the underlying behavior is real and differentiated.
6. iLoveIMG.fun has a defensible local-processing advantage for the current Canvas/FileReader workflow. Verify the production network boundary before making absolute privacy claims, because analytics and other non-image requests still exist.

## Evidence versus inference

### Directly observed

- The iLoveIMG homepage is https://www.iloveimg.com/, with fixed global navigation, five prominent tool links, a More Tools menu, category chips, tool cards, premium messaging, security/trust messaging, and a large footer.
- The homepage category chips (All, Optimize, Create, Edit, Convert, Security) filter the card list without changing the URL.
- Main tool routes are readable, top-level paths such as /compress-image, /resize-image, /crop-image, /convert-to-jpg, and /photo-editor.
- Crop has format-linked child routes such as /crop-image/crop-jpg, /crop-image/crop-png, and /crop-image/crop-gif. Resize, compress, and conversion use similar nested route patterns.
- The crop upload page shows a centered H1, one explanatory heading, a single blue Select image CTA, Google Drive/Dropbox entry points, drag-and-drop copy, and a footer. It is intentionally sparse before a file is selected.
- The public crop HTML source contains a self-referencing canonical, title, description, Open Graph/Twitter metadata, preloaded Graphik font files, a tool configuration object, a Plupload script, CSRF fields, a process container, a downloadUrl of /download, and language strings including “Cropping images...” and “Going to download page...”.
- A find-in-source check on the crop page returned no application/ld+json, no FAQ, and no hreflang match. This is evidence for that public crop document, not proof that every iLoveIMG document lacks those features.
- The public sitemap exists at /sitemap.xml, uses daily change frequency for observed URLs, and includes locale root paths such as /es, /it, /ms, /el, /vi, /ar, /uk, /zh-tw, /id, /ko, /ca, and /sv.
- Searching the sitemap for crop-image/crop-jpg returned no result during this audit. The child page is still internally linked from the parent page, so sitemap inclusion and discoverability are separate signals here.
- /robots.txt currently allows the site and disallows /upload/, with a sitemap reference.
- iLoveIMG's documentation and FAQ are separate pages. They explain crop ratios, batching, cloud workflows, downloading, browser requirements, limits, and troubleshooting rather than placing a long tutorial on every tool page.
- iLoveIMG's FAQ and privacy copy explicitly say files are kept on its servers long enough to download and then deleted; the privacy page states content files are deleted within two hours after server processing.

### Repository evidence

- iLoveIMG.fun is a static Astro site with a typed tool registry in lib/tools.ts, static [slug].astro generation, an Astro sitemap filter, robots.txt, canonical/Open Graph/Twitter metadata, and React editor islands.
- The current registry contains eight routes: editor, tools, crop-image, adjust-image, image-filters, crop-image-1x1, brighten-image, and sepia-filter.
- The editor reads files with FileReader, creates browser Image objects, renders to Canvas, and exports through Canvas data URLs. There is no image upload endpoint, FormData image submission, or image-processing fetch in the repository.
- Existing client-side capabilities include crop ratios, zoom/pan, rotation, horizontal/vertical flip, 16 adjustment controls, 19 filter presets, drawing, text, shapes, undo/redo, PNG/JPEG/WebP export, quality selection for JPEG/WebP, and 0.5x/1x/2x/3x output scale.
- The current task editor still renders a Download button as soon as an image loads, handleApplyCrop mutates the editor image without a result stage, and exportImage creates and clicks a download anchor immediately.
- The current crop implementation uses separate mouse and touch branches, a fixed image-coordinate hit box, an overlay with pointer-events-none, and a cursor that only reflects the active drag handle rather than hover. Its ratio and bounds logic is duplicated and not fully normalized.

### Recommendations and inferences

- iLoveIMG is a server-rendered SEO shell plus a shared JavaScript tool/process system, not a pure client-side SPA. The HTML source and per-route metadata support this conclusion.
- iLoveIMG.fun should reproduce the shell/process separation with Astro static pages and a React workflow island, but retain local processing instead of copying iLoveIMG.com's server upload/task model.
- Format child pages should not be generated combinatorially. A page needs a genuinely different input/output job, locked setting, compatibility explanation, or use case to deserve indexing.
- A local result screen is a better equivalent of iLoveIMG's download page than a canonical server-style download URL. A URL change would be misleading if a refresh cannot reconstruct the in-memory output.

## 1. iLoveIMG teardown

### Homepage and directory architecture

The homepage has three layers:

1. Global navigation: brand, five high-priority tools, More Tools, Login, Sign up.
2. Directory: H1/H2 positioning, category chips, and tool cards with short one-sentence descriptions.
3. Trust/business footer: premium offer, security claims, product/resource/legal/company links, language control, social links, and mobile app links.

The category chips are a front-end discovery filter, not indexable category URLs. The cards are the primary internal-link surface. The homepage does not try to explain every tool in depth; it gets the visitor into the right task quickly.

iLoveIMG.fun should adopt the same hierarchy:

- Home as the discovery hub.
- Product categories based on actual capabilities: Crop & frame, Light & color, Filters & looks, Transform, Annotate, and Export.
- A family page for a group only when the family has enough real tools and useful explanatory copy.
- A task page for one clear job.

### Route and metadata patterns

Observed route families include:

- /crop-image
- /crop-image/crop-jpg
- /crop-image/crop-png
- /resize-image
- /resize-image/resize-jpg
- /compress-image
- /compress-image/compress-jpg
- /convert-to-jpg
- /convert-to-jpg/png-to-jpg
- /convert-to-jpg/heic-to-jpg
- /photo-editor
- /rotate-image
- /watermark-image
- /meme-generator
- /html-to-image
- /blur-face
- /upscale-image
- /remove-background

The parent route links to format children from the explanatory heading. The child route changes the title, description, H1, visible copy, canonical, OG title/description/URL, and upload intent while retaining the shared tool shell.

The crop parent source showed:

- Title: “Crop your images in seconds for free!”
- Meta description: “Crop a JPG, PNG or GIF in seconds for free!”
- H1: “Crop IMAGE”
- Visible explanatory copy linking JPG, PNG, and GIF.

The JPG child source showed:

- Title: “Easily crop your JPGs for free!”
- Meta description: “Crop JPG images by selecting the area you want to crop. It's free!”
- H1: “Crop JPG”
- A self-canonical child URL.

This is a useful SEO pattern, but the content difference is modest. iLoveIMG.fun should only use the pattern when the page provides real format-specific guidance or a clearly different output job.

### Tool-page anatomy and interaction model

Before a file is selected, the tool page is deliberately simple:

- Global nav remains visible.
- H1 and one short intent statement establish relevance.
- One primary upload CTA is visually dominant.
- Cloud import and drag/drop are secondary options on most batch-oriented tools.
- The page avoids exposing the full editor until there is an image to edit.

The source contains upload and processing containers in one tool document, while the language strings show a transition through upload, processing, and a later download page. The exact after-upload screen was not exercised because no local image was transmitted to the third-party site during this audit.

### Content, help, and trust

iLoveIMG separates content by job:

- Tool pages: short, conversion-first copy.
- Documentation: procedural guidance, batch behavior, crop ratios, cloud workflows, downloading, and troubleshooting.
- FAQ: privacy, browser requirements, file selection, compression behavior, speed, cloud use, limits, and support.
- Privacy/legal pages: formal retention and processing disclosures.

This separation is stronger than putting the same generic block on every tool page. iLoveIMG.fun can combine the useful parts: concise task copy above the editor, a genuinely task-specific how-to and limitations section below it, and a small FAQ whose answers are visible and schema-matched.

### Structured data and AEO/GEO evidence

No JSON-LD, FAQ, or hreflang string was found in the public crop source with browser find. Therefore:

- Do not claim that iLoveIMG is winning because of a hidden schema trick.
- Do not invent AI-search hacks.
- The product can use valid BreadcrumbList and WebApplication JSON-LD while keeping FAQs visible as normal HTML without unsupported FAQPage markup.
- AEO value should come from direct answers, accurate format/size/privacy details, semantic headings, and a working tool, not from markup alone.

### Performance, ads, and localization

The crop source preloads a small set of Graphik font weights and the shared CSS/JS bundles. It also contains a responsive leaderboard ad definition. The live screenshot did not show a filled ad slot above the upload CTA.

iLoveIMG.fun should keep ads out of the active editor and result screen. If ads are ever introduced, reserve space below the first useful action and measure layout shift.

The sitemap exposes locale roots, while the inspected crop source uses lang=en and an en-US body class. No hreflang was observed on that document. iLoveIMG.fun should ship one complete language first; do not create thin locale shells just because locale URLs are easy to generate.

## 2. iLoveIMG.fun capability inventory

### File and privacy primitives

- Local file input and drag/drop.
- FileReader to data URL.
- Browser Image decoding.
- No image upload API in the current repository.
- Input validation accepts browser image MIME types and common names including AVIF, BMP, GIF, JPEG, PNG, SVG, and WebP.
- Export formats are PNG, JPEG, and WebP.

The current privacy advantage is strongest for the existing Canvas operations. Analytics sends event metadata only, but production network inspection should confirm that no third-party integration ever receives file bytes.

### Rendering and transform primitives

- Canvas preview rendering.
- Zoom from 0.1x to 5x, fit-on-load, reset, and wheel behavior.
- Pan.
- Rotation in 90-degree increments.
- Horizontal and vertical flip.
- Shared preview/export composition path for adjustments and overlays.

### Crop primitives

- Freeform crop.
- 1:1, 16:9, 9:16, 4:3, 3:4, 3:2, and 2:3.
- Initial centered crop rectangle.
- Crop movement and eight resize handles.
- Locked-ratio task configuration.

Current technical caveat: applying a crop currently draws the base image into a new canvas. It does not yet represent a robust flatten-every-active-edit pipeline. Chained-edit correctness must be tested before marketing complex multi-operation workflows.

### Adjustment primitives

The registry and panel expose:

- Exposure
- Brightness
- Contrast
- Highlights
- Shadows
- Saturation
- Vibrance
- Temperature
- Tint
- Hue
- Sharpness
- Blur
- Vignette
- Sepia
- Grayscale
- Invert

Most controls are implemented with Canvas filter approximations; vignette and sharpness use a post-processing pass. Copy should describe these as practical browser adjustments, not professional RAW color grading.

### Filter primitives

The preset library contains Original, Vivid, Dramatic, Mono, Noir, Silvertone, Sepia, Vintage, Fade, Cool, Warm, Golden, Cinematic, Matte, Punch, Dreamy, Retro, Neon, and Invert.

Each preset is a defined set of shared adjustments and can power a focused page only when the page has a meaningful visual example and use-case explanation.

### Annotation and composition primitives

- Freehand brush and eraser.
- Text overlays with font, size, color, weight, italic, and alignment.
- Rectangle, circle, triangle, line, arrow, and star shapes.
- Selection and dragging for text/shapes.
- Undo/redo history for editor state.

These are real jobs: add text, draw, mark up, add arrows, and add shapes.

### Export primitives

- PNG export with transparency support.
- JPEG export with quality.
- WebP export with quality.
- 0.5x, 1x, 2x, and 3x scale.
- Output dimension preview.

There is now a target-file-size compressor for JPEG and WebP output. There is not yet a true pixel-width/height resize tool, batch processing, background removal, or AI upscaler. Those should not be presented as implemented tools.

## 3. Current iLoveIMG.fun gaps to resolve before scaling pages

1. Upload mode and editor mode are not a deliberate state machine. The page shell remains around the editor, and the task toolbar exposes Download immediately after load.
2. Crop Apply returns to editing and does not create a result/download stage.
3. Export creates a data URL and clicks an anchor immediately; there is no result preview, filename summary, retry state, or explicit dedicated download screen.
4. Crop handle hit testing is in image coordinates with a fixed 20-unit tolerance. At different zoom levels, the physical CSS hit target changes.
5. Mouse and touch crop logic is duplicated and has different ratio/clamping behavior.
6. There is no hover-handle state, so the cursor does not preview which crop handle will be grabbed.
7. Crop overlay events are handled by the parent because the overlay canvas is pointer-events-none; reliable pointer capture and target-specific hit areas are harder.
8. Fit zoom uses container dimensions with window fallbacks but no ResizeObserver-driven layout contract for the requested full-screen workspace.
9. The task upload component accepts task title/description props, but the current editor call does not pass the task-specific copy.
10. The registry operation union covers editor/crop/adjustment/filter/compression, even though the engine also has transform, annotation, and export jobs.

## 4. Recommended product architecture

### Static SEO shell plus client workflow island

Keep the current Astro direction:

- Astro owns route generation, title/description/canonical, breadcrumbs, static copy, internal links, JSON-LD, sitemap, and robots.
- React owns editor state and Canvas interaction.
- The registry remains the single source of truth for route metadata and task defaults.
- A task definition should also describe workflow stage labels, accepted input/output formats, active panel, locked values, and result copy.

This is the same high-level separation visible in iLoveIMG.com, while preserving iLoveIMG.fun's local-processing advantage.

### Three-stage workflow

Stage 1 — Upload:

- SEO header, task explanation, primary Select image button with upload icon.
- Supported-format line based on tested browser formats.
- Drag/drop.
- No Download button.
- No generic editor toolbar.

Stage 2 — Edit:

- Hide or cover the SEO shell visually after an image loads.
- Full viewport workspace with an 80/20 desktop split: image/canvas on the left, focused controls on the right.
- Fixed-height/dvh layout with no page-level scroll while editing.
- Task pages show only the controls relevant to that task.
- Open another is secondary; Download is not shown here.

Stage 3 — Result/download:

- Dedicated full-screen result view with output preview, dimensions, format/quality summary, primary Download button, and Edit again/Open another actions.
- Keep this as a client state on the canonical tool URL, or use a non-indexed hash such as #result if browser back behavior is useful.
- Do not imitate iLoveIMG.com's opaque server /download/... route unless iLoveIMG.fun later adds a persistent server or IndexedDB session that can reconstruct the result after refresh.

## 5. URL and taxonomy proposal

If the domain is not live yet, a nested family structure is the cleanest long-term model:

- /
- /tools
- /crop-image
- /crop-image/to-square
- /crop-image/to-16-9
- /crop-image/to-9-16
- /adjust-image
- /adjust-image/brighten
- /adjust-image/darken
- /image-filters
- /image-filters/sepia
- /image-filters/vintage
- /transform-image
- /annotate-image
- /export-image

If current URLs have already been published, preserve their canonical paths (/crop-image-1x1, /brighten-image, /sepia-filter) and add 301 redirects only if a migration is genuinely worthwhile. Do not change paths solely to look more like iLoveIMG.

Use a route only when it changes at least one of:

- The default or locked control state.
- The output job or format.
- The supported-input explanation.
- The user-facing use case and instructions.
- The visible demo or result expectation.

Use aliases or redirects for synonyms rather than separate indexable pages.

## 6. Candidate micro-tool inventory

### Ranked future backlog — 2026-09-05

Use this as the pick-list for new pages. Scores are directional product judgments, not keyword-volume claims. `Crowd` means likely audience/search demand. All scores are out of 5; rank is the current shipping priority with a slight bias toward useful local AI.

| Rank | Tool / page | Engine | Ease | Crowd | Relevance | Local-first | Reuse |
|---:|---|---|---:|---:|---:|---:|---:|
| 1 | Remove Background | Segmentation | 4 | 5 | 5 | 5 | 5 |
| 2 | Image to Text | OCR | 5 | 5 | 5 | 5 | 5 |
| 3 | Rotate Image | Existing editor | 5 | 4 | 5 | 5 | 4 |
| 4 | Convert Image to JPG / PNG / WebP | Existing export | 5 | 5 | 5 | 5 | 4 |
| 5 | Blur Background | Segmentation | 5 | 4 | 5 | 5 | 5 |
| 6 | Add Text / Watermark Image | Existing editor | 5 | 4 | 5 | 5 | 4 |
| 7 | Remove EXIF / GPS Metadata | Utility | 5 | 4 | 5 | 5 | 4 |
| 8 | AI Alt Text Generator | Vision / caption | 4 | 4 | 5 | 5 | 5 |
| 9 | Face Blur | Detection / segmentation | 4 | 4 | 5 | 5 | 4 |
| 10 | Smart Crop | Segmentation | 4 | 4 | 5 | 5 | 5 |
| 11 | Screenshot to Text | OCR | 5 | 4 | 5 | 5 | 5 |
| 12 | Color Palette Generator | Utility | 5 | 4 | 5 | 5 | 3 |
| 13 | Image / Logo to SVG | Vectorizer | 4 | 4 | 5 | 5 | 3 |
| 14 | Flip Image | Existing editor | 5 | 4 | 5 | 5 | 4 |
| 15 | Draw / Annotate Image | Existing editor | 5 | 3 | 5 | 5 | 4 |
| 16 | Subject Cutout | Segmentation | 5 | 3 | 5 | 5 | 5 |
| 17 | Replace Background Color | Segmentation | 5 | 3 | 5 | 5 | 5 |
| 18 | AI Image Caption / Tags / Prompt | Vision / caption | 4 | 3 | 4 | 5 | 5 |
| 19 | Resize Image to Exact Dimensions | Utility | 3 | 5 | 5 | 5 | 3 |
| 20 | AI Upscaler | Heavy local or remote | 2 | 5 | 5 | 2 | 2 |
| 21 | Object Remover / Magic Eraser | Inpainting | 2 | 5 | 5 | 2 | 3 |

Shared engines should be reused across pages: segmentation powers background removal/blur/cutout/smart crop; one vision-caption engine can power alt text/captions/tags/prompts; one OCR engine powers image-to-text and screenshot-to-text. Prefer client-side execution and lazy-load heavy models only on the relevant tool page. Avoid fake metadata and provenance/watermark-evasion tools.

### Crop and frame — highest-confidence expansion

Parent: Crop image online.

Ratio pages backed by existing controls:

- Crop image to square / 1:1.
- Crop image to 16:9.
- Crop image to 9:16.
- Crop image to 4:3.
- Crop image to 3:4.
- Crop image to 3:2.
- Crop image to 2:3.

Use-case pages can follow only when the output spec is real and the page explains the use case, for example a 9:16 story/reel crop or a 16:9 thumbnail crop. Do not create platform pages that merely repeat the ratio page or claim exact pixel templates the editor does not produce.

Do not initially create every crop-JPG/crop-PNG/extension permutation just because iLoveIMG has them. Add a format page only after decoder support, transparency behavior, and format-specific copy are verified.

### Light and color — high-confidence expansion

Parent: Adjust image online.

Focused jobs:

- Brighten image.
- Darken image.
- Increase contrast.
- Increase saturation.
- Desaturate/grayscale image.
- Adjust exposure.
- Blur image.
- Sharpen image.
- Add vignette.
- Warm image / cool image, if the copy accurately describes the approximation.

Canonicalize synonym clusters. “Brighten image” and “increase image brightness” should normally share one page, one canonical, and one content target.

### Filters and looks — medium-to-high confidence

Parent: Image filters online.

Candidate named-filter pages:

- Sepia filter.
- Grayscale/black-and-white filter, with one canonical.
- Vintage filter.
- Noir filter.
- Warm filter.
- Cool filter.
- Cinematic filter.
- Retro filter.

Add remaining preset pages only when each has a distinct visual example and real query/impression evidence. A filter name alone is not enough to justify a route.

### Transform — real engine, currently missing from SEO registry

- Rotate image.
- Flip image horizontally.
- Flip image vertically.

These should be focused tasks over the existing transform controls. A combined rotate-and-flip page is better as a parent/editor link than as another keyword page.

### Annotation — real engine, good job-level differentiation

- Add text to image.
- Draw on image.
- Add arrow to image.
- Add shapes to image.
- Annotate a screenshot.

Annotate screenshot needs content that explains arrows, boxes, and text; otherwise it should be an alias or internal use case, not a thin duplicate.

### Output and format — real primitives, but requires registry/UX expansion

- Convert image to PNG.
- Convert image to JPG.
- Convert image to WebP.
- Export image at 2x or 3x.

These are output-focused jobs because the output format changes. Add a dedicated export task mode so the page starts with the relevant output choice rather than pretending to be a full converter.

### Defer until the engine is more truthful

- Resize to exact width/height.
- Compress to a target size or quality.
- Batch processing.
- Background removal.
- AI upscale.
- Remove EXIF metadata.
- Social-platform pages requiring exact dimensions and safe areas.

The current scale selector and JPEG/WebP quality slider are useful building blocks but are not yet a complete exact-resize or compressor product.

## 7. Internal-linking architecture

Use a sparse directed graph:

- Homepage → top tasks and family hubs.
- /tools → every indexable family parent and validated task.
- Family parent → its task variants, with a short “choose a different ratio/filter” module.
- Task page → its family parent, two or three adjacent tasks, full editor, and one logical next step.
- Breadcrumbs → Home → family → task.
- Footer → stable product/help/legal links, not every micro-tool.

Do not link every task to every other task. Keep family-parent breadcrumbs and the registry-driven footer as the default navigation; add an editorial link only when it helps the user complete the next step.

## 8. Technical SEO plan

### Crawlability and indexation

- Keep all validated pages statically prerendered.
- Keep self-referencing canonicals, consistent no-trailing-slash URLs, and a sitemap containing only indexable canonical routes.
- Submit sitemap-index.xml to Google Search Console and Bing Webmaster Tools.
- Keep robots open for public pages; never block the editor route or static assets required to render content.
- Do not put session IDs, file names, hashes, or output Blob URLs in canonical URLs or sitemaps.
- Use noindex or leave a route out of the sitemap while its engine behavior/content is still provisional.

### On-page

Every task page should have:

- One unique title with the job near the beginning and iLoveIMG.fun at the end.
- One unique meta description.
- One H1 aligned with URL and primary intent.
- A concise above-fold answer before or beside the uploader.
- Static, crawlable explanatory content below the app.
- Exact input/output format and limitation copy.
- Descriptive internal-link anchors.
- A stable social preview image, preferably with operation-specific variants later.

### Performance and UX

- Keep the homepage free of the editor bundle.
- Load the editor island only on tool/editor routes.
- Give the editor a stable dvh/container layout to avoid CLS and page scroll.
- Use ResizeObserver for fit calculations.
- Avoid generating large filter thumbnails before an image exists.
- Keep the active workspace free of ads, marketing footer content, and unnecessary global navigation.
- Verify LCP, INP, CLS, long-task time, and memory behavior with representative large images.

## 9. Evidence-based GEO/AEO plan

There is no defensible shortcut or hidden GEO hack to copy. The plan is:

- Put a direct answer in the first paragraph: what the tool does, where processing happens, and the output it creates.
- Use visible headings that answer How do I...?, Which formats...?, Is it private?, and What are the limits?
- Make numbered steps match the actual UI.
- Include accurate output dimensions/format behavior, not generic claims.
- Keep FAQ answers visible in server-rendered HTML.
- Add BreadcrumbList and WebApplication JSON-LD where the visible page supports them; do not add FAQPage markup for this commercial tool site.
- Consider WebApplication/SoftwareApplication markup only after verifying required properties; do not expect a rich result from it.
- Use static HTML that an AI crawler can read without needing to upload a file.
- Do not invent testimonials, processing benchmarks, file limits, browser support, or privacy guarantees.
- Do not create an llms.txt file as a substitute for useful content; it is not the strategy.

## 10. Content/template strategy

Use a curated registry-backed template with real fields:

1. Intent H1 and one-sentence answer.
2. Upload/editor application.
3. What the tool changes.
4. Best use cases.
5. How to use it in three to five exact steps.
6. Supported input and output formats.
7. Privacy statement based on the actual code path.
8. Limitations and browser behavior.
9. Task-specific FAQ.
10. Family breadcrumb/footer navigation and a contextual next step only when useful.

Make the page materially different by changing the default control, visible demo, output explanation, and examples—not by replacing “brighten” with “increase brightness” in five paragraphs.

For filter pages, add a small before/after or live static demo and explain the visual effect. For ratio pages, show the ratio, resulting geometry, and a useful example. For format pages, explain transparency, quality, and output trade-offs. For local-processing claims, say exactly what stays in the browser and avoid claiming that analytics traffic does not exist.

## 11. Deployment, indexation, and measurement

Before launch:

- Set PUBLIC_SITE_URL to the final HTTPS origin.
- Build and inspect generated HTML for every canonical route.
- Validate canonical, robots, sitemap, Open Graph, JSON-LD, and one-H1-per-page.
- Test URL normalization and 404 behavior.
- Test local processing in DevTools Network with representative files.
- Test upload, edit, result, download, Edit again, and Open another on desktop and mobile.

After launch:

- Submit the sitemap and request inspection for the homepage, each family parent, and representative task pages.
- Track index coverage, canonical selection, crawled-but-not-indexed, and duplicate clusters.
- In Search Console, group queries by family and compare impressions, clicks, CTR, position, and page engagement.
- Use actual query data to decide which ratio/filter/format variants deserve expansion.
- Add analytics for workspace_opened, result_viewed, download_clicked, download_failed, and open_another in addition to existing tool/upload/export events.
- Review output failure rates and browser/file-type breakdowns before making support claims.

Demand prioritization should use query clustering, Google autocomplete/Trends/Keyword Planner as directional pre-launch inputs, Search Console data after launch, and the strength of the actual job. Never decide page count from a spreadsheet of permutations alone.

## 12. Monetization and trust

- Do not put ads in the active editor or result screen.
- Do not add an ad slot until there is enough traffic to measure revenue against conversion and Core Web Vitals.
- If ads arrive later, keep the primary upload CTA and result download unblocked, reserve dimensions to prevent layout shift, and test mobile separately.
- A privacy-first local product can use “no upload required” as a core trust differentiator against server-backed tools, but the claim must be validated in deployed network behavior.
- The tentative iloveimage.fun name is not evaluated or purchased here. Before using it, review brand/trademark confusion and avoid copying iLoveIMG's logo, exact wording, or visual assets.

## 13. Risks

### High

- Thin or near-duplicate ratio/filter/format pages can create crawl waste, cannibalization, and a doorway-page footprint.
- A local result route that looks persistent but cannot survive refresh will confuse users and make /download a poor canonical URL.
- Crop/adjustment chaining can silently lose edits unless composition is flattened consistently.
- Broad “supports everything” copy can be false when browser decoding varies by format.

### Medium

- Very large images can cause Canvas memory pressure or slow sharpness processing.
- A full-screen editor can still scroll on mobile if dvh, panel overflow, and safe-area behavior are not designed together.
- Analytics or external badges can weaken a simple privacy explanation even if no image bytes are sent.
- Aggressive nested URL expansion can outgrow the quality of the content template.

### Low

- Exact visual imitation can make the product feel derivative and introduce brand/trademark concerns.
- Locale expansion without complete translation can create thin duplicate pages.

## 14. Phased roadmap

### Phase 0 — workflow foundation

1. Implement the three-stage state machine.
2. Remove Download from the post-upload editor stage.
3. Build a dedicated result/download view with preview and explicit download.
4. Make the workspace full-screen and responsive with the requested 80/20 desktop layout.
5. Replace crop mouse/touch duplication with one pointer-based interaction model, stable hit targets, hover cursors, pointer capture, ratio-aware clamping, and viewport-safe sizing.
6. Verify crop composition does not lose active edits.

### Phase 1 — registry and page-system foundation

1. Extend the registry schema for export, transform, annotation, and focused control modes.
2. Add task-specific upload copy and tested format declarations.
3. Add parent/sibling/next-step relationships for sparse internal linking.
4. Keep the static metadata and structured data pipeline, improving visible direct answers and output details.
5. Preserve existing live slugs unless a redirect migration is intentional.

### Phase 2 — highest-opportunity tool families

1. Publish all validated crop-ratio pages supported by the engine.
2. Add brighten, darken, contrast, saturation, grayscale, blur, and sharpen pages.
3. Add the strongest named filter pages with differentiated demos and copy.
4. Add rotate, flip, and annotation pages once their focused panels are wired.

This phase is not capped at an arbitrary number. The pass/fail gates are distinct intent, truthful behavior, unique useful content, and successful QA.

### Phase 3 — export and use-case expansion

1. Add PNG/JPEG/WebP output-focused pages.
2. Add platform/use-case pages only when exact ratio/dimension behavior and guidance exist.
3. Add resize and compression only after dedicated controls and measurable output behavior are implemented.

### Phase 4 — scale, demand, and localization

1. Expand filters/format pages from Search Console/query evidence.
2. Add complete locale directories only when translation quality, canonical, hreflang, and sitemap handling are ready.
3. Consider ads or premium packaging after traffic and workflow conversion are known.

## Source pages inspected

- https://www.iloveimg.com/
- https://www.iloveimg.com/crop-image
- https://www.iloveimg.com/crop-image/crop-jpg
- https://www.iloveimg.com/resize-image
- https://www.iloveimg.com/compress-image
- https://www.iloveimg.com/convert-to-jpg
- https://www.iloveimg.com/photo-editor
- https://www.iloveimg.com/upscale-image
- https://www.iloveimg.com/remove-background
- https://www.iloveimg.com/watermark-image
- https://www.iloveimg.com/help/documentation
- https://www.iloveimg.com/help/faq
- https://www.iloveimg.com/help/privacy
- https://www.iloveimg.com/sitemap.xml
- https://www.iloveimg.com/robots.txt
