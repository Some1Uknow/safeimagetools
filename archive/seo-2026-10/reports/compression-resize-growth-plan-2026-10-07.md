# Compression and Resize Growth Plan — iLoveIMG.fun

**Prepared:** 7 October 2026
**Decision:** Focus growth work on the existing compression and resize products. Improve the mobile task completion path first, then run one tightly scoped landing-page pilot. Do not scale near-identical target-size or dimension URLs yet.

## What the evidence says

### Product use is real, but the samples are small

The most recent 7-day Mixpanel funnel query captured on 7 October returned 99 tool views, 79 image loads, 46 completed exports, and 41 download clicks. These are small event/anonymous-ID counts, not verified people or saved files.

| Tool or segment | Viewed | Image loaded | Exported | Download clicked | View-to-download |
|---|---:|---:|---:|---:|---:|
| Compression | 23 | 19 | 16 | 16 | 70% |
| Resize | 18 | 15 | 10 | 8 | 44% |
| Desktop, all tools | 58 | 45 | 35 | 33 | 57% |
| Mobile, all tools | 41 | 34 | 11 | 8 | 20% |

Compression currently completes best. Resize attracts meaningful use but loses more users before download. Across mobile tools, the largest drop is after the image loads and before export completes. Prioritize diagnosing that mobile step before investing in more acquisition pages. These are observational samples and do not establish that device type caused the difference.

Mixpanel links: [funnel by tool](https://mixpanel.com/project/3976267/view/4471961/app/insights#jUeoz4WLjg7u) · [device breakdown](https://mixpanel.com/project/3976267/view/4471961/app/insights#PGRNtJ9XS2Mx). The previous [Mixpanel growth report](mixpanel-growth-2026-10-06.md) has the earlier window, event definitions, and instrumentation plan.

### Search demand is not established yet

The latest Search Console read available in this workstream covered 28 days through 6 October: **725 impressions, 2 clicks, 0.28% CTR, and average position 39.1**. The homepage had 693 of the impressions (about 96%); the visible queries were mostly branded or brand-adjacent. Compression and resize pages did not yet have enough non-brand query data to justify a broad page rollout.

This is a baseline, not a forecast. In particular, the homepage impressions do not show that the new tool pages have proven demand.

### The public SERP sample shows a crowded, repetitive category

Search-result research for compression terms surfaced many dedicated 50 KB and 100 KB pages. Examples include [ImgTweak’s 50 KB compressor](https://imgtweak.com/compress-image-to-50kb), [KBsize’s 100 KB compressor](https://kbsize.com/compress-image-to-100kb/), and [Compress Picture’s 100 KB page](https://compress-picture.com/compress-image-to-100kb). Common offers include a fixed target, local processing, before/after size, and batch handling. The existing product already has an exact-target compressor and a 50 KB page; its general tool includes a 100 KB preset.

Resize results leaned toward one general exact-pixel tool with aspect-ratio controls and presets, plus some dimension-specific pages. Examples include [SliceDraw’s pixel resizer](https://www.slicedraw.com/tools/image-resizer), [ImgTweak’s 1080 × 1920 page](https://imgtweak.com/resize-image-to-1080x1920), and [ToolMole’s exact-dimensions tool](https://toolmole.com/image-resizer/). Several competitors also promote batch processing. The current product already supports exact dimensions, aspect-ratio locking, crop/fill, fit/padding, and explicit stretch; its upload flow accepts one image at a time.

This was a live web-search sample, not a complete, location-specific Google top-10 export or a keyword-volume study. It is enough to identify common positioning and feature gaps, but not to assign precise SERP-overlap scores.

## Keyword and page decisions

Ahrefs Keywords Explorer and SERP reports returned **“Insufficient plan”** for this connected account. A Google Trends tab is open in Chrome, but the saved Computer Use permission blocks reading its contents. I have not invented volume, difficulty, or trend numbers, and did not try another route to the same Trends data. Use Search Console and product data for this first decision; finish the US/Tier 1 comparison after permission is updated or a screenshot/export is shared.

| Query family / user job | Current canonical page | Decision |
|---|---|---|
| Compress an image; reduce image file size | `/compress-image` | Keep as the compression hub. Improve mobile completion, result clarity, and content around quality, format, transparency, and dimensions. |
| Compress image to 50 KB | `/compress-image-to-50kb` | Keep. Measure the focused page separately from the general compressor before adding siblings. |
| Compress image to 100 KB | No fixed-target route; 100 KB is a general-tool preset | **One possible page pilot** after the current 50 KB page is instrumented and the 100 KB workflow is verified. Use the fixed target as a true default, with a distinct upload-limit explanation and useful FAQs. |
| Other targets such as 20, 200, 500 KB, or 1 MB | General compressor presets | Keep as presets on one page for now. Add dedicated URLs only if Search Console and verified SERPs show a distinct job and enough opportunity. |
| Resize image; set exact width and height | `/resize-image` | Keep as the resize hub. Clarify output modes, ratio locking, limits, and the distinction between pixel dimensions and file size. |
| 1080 × 1080, 1080 × 1920, 1920 × 1080, 512 × 512 | Existing fixed-size routes | Improve these existing pages and their defaults/results. Do not add more numeric permutations before query data supports them. |
| Prepare an image for an online form | `/guides/how-to-resize-photo-for-a-form` plus resize/compression tools | Improve the existing guide. Explain how to satisfy both a pixel requirement and a KB cap, and link to the correct tool for each constraint. |

Google describes doorway abuse as creating pages for similar queries and scaled-content abuse as producing many pages without distinct user value. Every new URL should therefore have a real fixed state or a uniquely useful workflow, not only a changed number in the heading. [Google Search spam policies](https://developers.google.com/search/docs/essentials/spam-policies)

### Candidate keyword set and provisional clusters

These 50 phrases are **unranked query hypotheses** drawn from existing tool behavior, current routes, and language visible in the public result sample. They do not have Ahrefs/Trends volume attached. Since the connected Ahrefs plan blocked keyword/SERP exports and the web-search sample did not provide query-specific top-10 URL sets, the groupings below are provisional intent groups—not claimed SERP-overlap scores.

| Provisional cluster | Candidate phrases | Current owner |
|---|---|---|
| General compression | compress image; image compressor; compress image online; compress photo; compress photo online; reduce image file size; reduce photo file size; make image file smaller; compress JPEG; compress JPG; compress PNG; compress WebP | `/compress-image` |
| Target file-size compression | compress image to 20KB; compress image to 50KB; compress image to 100KB; compress image to 200KB; compress image to 500KB; compress image to 1MB; compress image under 100KB; compress image under 50KB; make photo smaller in KB; compress image to a specific size | `/compress-image`, plus focused 50 KB page; 100 KB pilot only after validation |
| Compression help | compress image for email; compress photo for email; compress image for an online form; compress image for an upload limit; compress image without losing quality; reduce file size without changing dimensions | Existing compression copy and form guide; add one focused guide only if Search Console confirms informational demand |
| General resize | resize image; image resizer online; resize picture; resize photo online; change image dimensions; resize image to exact pixels; resize image without stretching; resize image without cropping; resize image for a form; resize photo for upload; resize image by percentage; resize image by maximum width | `/resize-image`; percentage/max-edge controls are later product candidates |
| Fixed dimensions and presets | resize image to 512x512; resize image to 1080x1080; resize image to 1080x1920; resize image to 1920x1080; resize image to 1280x720; resize for Instagram; resize for Story/Reels; resize for YouTube thumbnail; resize images for a website | Existing fixed-size routes and resize presets; verify official current specs before naming platforms |
| Combined constraints | resize and compress image | Existing form guide and separate tools; possible future combined workflow if users need both limits at once |

Treat terms about “without losing quality” carefully: explain that quality, dimensions, and file size trade off, and never promise the output is visually lossless for every input.

## Recommended roadmap

### Phase 1 — Instrument and repair the mobile path (now to 2 weeks)

1. Deploy the already-pushed analytics change before using `page_viewed` for landing-page decisions. The event is not present in the latest 7-day Mixpanel result, so page-level coverage is not yet reflected there.
2. Verify page views, source attribution, device class, tool ID, and task attempts on both desktop and mobile. Track committed settings such as `target_kb`, resize width/height, fit mode, and output format. Record export success/failure, `target_met`, output bytes/dimensions, and processing duration. Keep image contents, filenames, and arbitrary URL parameters out of analytics.
3. Reproduce the mobile path from image selection through download in the resize and compression panels. Focus on keyboard overlap, control visibility, result visibility, disabled actions, and failed or slow exports. The evidence points to the interval between image load and completed export.
4. Collect seven complete days after deployment and review again at fourteen. Compare complete days and segment by landing page, tool, device, and source. Do not treat IDs as people until identity behavior is verified.

The product can measure anonymous use in Mixpanel without Google Analytics. The identity is still not a named person, and reliable return-visitor counts depend on the deployed persistence behavior and clear privacy disclosure.

### Phase 2 — Strengthen existing pages and run one page pilot (weeks 2–4)

1. Upgrade `/compress-image` and `/resize-image` around what the tool really does: short steps, visible supported formats, before/after values, exact limitations, and a clear next action.
2. On compression results, make the target outcome explicit: achieved KB, whether the cap was met, output format, and whether dimensions changed. Keep the JPEG transparency caveat visible. The existing documentation correctly limits exact-target output to JPEG/WebP and says very small targets may reduce dimensions.
3. On resize results, make the selected behavior explicit: crop removes edges, fit adds padding, and stretch changes proportions. The exact-dimension pages should open with the actual dimensions and explain what happens when the source ratio differs.
4. Improve `/guides/how-to-resize-photo-for-a-form` instead of creating another general upload-form article. Add a simple decision table for “pixels only,” “KB only,” and “both”; link each operation to the matching tool.
5. If the 50 KB route records reliable success and the 100 KB route has a distinct query/user need, launch **one** `/compress-image-to-100kb` pilot using the existing target-size engine. Give it a fixed 100 KB default, truthful constraints, a unique focused explanation, and internal links from the compression hub and form guide. Review its query/impression and completion data after indexing.

### Phase 3 — Build the product advantage (weeks 4–8, gated by use evidence)

Prioritize these opportunities in order of validation, not assumed search volume:

1. **Combined pixel + file-size target workflow.** Let users set exact dimensions and a maximum KB in one task, then show which constraints were met. This directly addresses forms that specify both. It is a real capability gap today because resize and compression are separate operations. Use the existing form guide as the test bed and avoid promising acceptance by a government or third-party form.
2. **Batch compression and resize with ZIP download.** Competitors commonly advertise batch handling; the current picker handles one file. Validate demand with an optional post-export question or support feedback first. Plan memory and processing limits, partial failures, per-file results, mobile constraints, and ZIP generation before building.
3. **Named export presets inside the resize tool.** Add only the small set of well-supported presets that users request. Verify every platform’s current official dimensions and link to the source. Keep presets inside `/resize-image` until search data justifies a separate page.
4. **Percentage or longest-edge resizing.** Consider this only if users repeatedly need a proportional reduction rather than exact dimensions. The current tool supports pixel dimensions and aspect-ratio locking; this is lower priority than mobile completion and the combined upload-constraints workflow.

### Phase 4 — Expand only when the evidence supports it (after 6–8 weeks)

- Keep a single compression hub, a single resize hub, and a small set of dedicated task pages with distinct defaults or workflows.
- For each new page, record the primary query, existing-page overlap, default tool state, user problem, useful unique content, current official sources, and internal-link plan before implementation.
- Require a verified product action, non-duplicative content, and a meaningful internal link path before making a route indexable.
- Allow several weeks for discovery and crawling. Google says recrawling can take days to weeks and does not guarantee inclusion. [Google recrawl guidance](https://developers.google.com/search/docs/crawling-indexing/ask-google-to-recrawl)

## Content and GEO plan

### Guides worth writing or refreshing

| Priority | Guide | Scope |
|---|---|---|
| 1 | **Image file size vs. image dimensions: KB vs. pixels** | Explain what compression changes versus resizing, when to use each, and what to do when a form specifies both. Link to both tools. |
| 2 | **How to meet an image upload limit** (refresh existing form guide) | Explain exact pixel limits, KB ceilings, crop vs. fit, and the order of operations. Keep country-specific form rules out unless sourced from the issuing authority. |
| 3 | **Resize for a platform or placement** | Optional. Maintain only if presets are useful and every changing requirement has a current official source and review date. |

For first-hand proof, use a few original sample images and show input/output dimensions, input/output bytes, chosen format, and any quality or downscaling trade-off. Label each result as an example from that exact file; do not turn one sample into a universal “average savings” claim. This matches the current category: useful live results are stronger and cheaper to maintain than a broad benchmark program. See the existing [image-tool SaaS content research guide](../../../docs/image-tool-saas-content-research.md).

### GEO priorities

1. Preserve crawlable, static HTML and keep titles, descriptions, headings, visible FAQs, limits, and examples aligned with the shipped tool.
2. Strengthen the product’s verifiable entity trail: keep the operator name, contact route, About page, Organization schema, and `llms.txt` consistent. Add external profiles only when they are official and maintained; do not fabricate authors or credentials.
3. Cite official sources when stating changing requirements, especially government photo rules and platform image sizes. Add a “checked” date only when someone has actually checked the rule.
4. Show precise, quotable behavior on the tool page: supported input/output, target ceiling, compression/downscaling behavior, crop/fit consequences, and local-processing boundary.
5. Review crawler policy. The live wildcard rule allows search and training crawlers. Decide intentionally whether AI-search access should remain open while model-training crawlers are restricted; that is a content-rights choice, not an SEO trick.
6. Keep `llms.txt` accurate as a low-cost directory. Google’s current guidance says ordinary SEO fundamentals apply to AI search features and that there are no special AI markup requirements. Focus on being indexed, useful, accurate, and easy to cite instead of adding fixed “AI chunks” or schema for a speculative ranking lift. [Google AI features](https://developers.google.com/search/docs/appearance/ai-features) · [Google’s AI optimization guidance](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide)

The [GEO and AI Search Readiness review](geo-ai-readiness-2026-10-07.md) scores readiness at 73/100 as a heuristic. Its key gaps are thin independent entity corroboration and first-hand proof; crawling and initial HTML are in good shape. It is a technical/readiness review, not evidence that the site currently receives AI citations.

## Tools and measurement to use next

| Need | First choice | Add only if needed |
|---|---|---|
| Which organic queries and pages are gaining impressions | Google Search Console, grouped by query/page/device/country | A licensed keyword source for volume and difficulty |
| Which users finish compression/resize | Mixpanel funnel with clean task-attempt IDs and success/failure properties | A short voluntary post-task feedback prompt |
| Current relative demand and seasonality | Google Trends when browser access is available | Keyword Planner or a paid SEO keyword API for absolute estimates |
| SERP intent and page overlap | Search result sampling for each distinct candidate query | Ahrefs Keywords Explorer/SERP or DataForSEO after account access is available; use top-10 URL overlap before splitting pages |
| Mobile and runtime quality | Real-device QA plus event timing/failure data | CrUX/PageSpeed field data once there is enough traffic; local lab traces for regressions |
| AI crawler access and citations | `robots.txt`, static HTML, GSC index checks, accurate entity references | A prompt/citation tracker only after a stable set of target questions and enough brand demand exist |

No separate Google Analytics property is required for the product funnel. Keep Search Console for search visibility and Mixpanel for task behavior; they answer different questions.

## Scorecard and review rules

Set an honest baseline after analytics deployment. Use the first figures below as directional checkpoints, not statistical claims:

| KPI | Baseline captured | Next checkpoint |
|---|---:|---|
| Mobile all-tool view-to-download | 8 / 41 (20%) | Improve the post-load export step; review after at least 7 complete days, with a second review at 14 days. |
| Compression view-to-download | 16 / 23 (70%) | Preserve or improve while adding instrumentation and any UI changes. |
| Resize view-to-download | 8 / 18 (44%) | Move toward 55% after validated mobile and result-flow fixes; treat small-sample movement as directional. |
| Search Console non-brand demand | Not established; most recent 28-day property total was 725 impressions, largely homepage/brand | Review impressions, clicks, query mix, and indexing separately for each page; do not set traffic promises yet. |
| `page_viewed` coverage | Not visible in the latest 7-day result | Verify after deployment and ensure tool views can be attributed to a landing page. |

Do not multiply page count as the primary growth KPI. The next decision is whether people successfully finish these two jobs on mobile and whether non-brand queries begin to reach the existing tool pages.

## Research limitations

- Ahrefs keyword metrics and SERP reports were unavailable because the connected plan returned “Insufficient plan.”
- A Google Trends tab is open in Chrome, but the saved Computer Use permission blocks reading it. The US/Tier 1 comparison is pending permission or screenshot/export; no alternate route was used.
- Google Search Console’s last live read in this workstream was captured earlier in the thread; a fresh API read was not approved in this run.
- The public web-search results were qualitative competitor/SERP samples, not a country-personalized Google top-10 export.
- Mixpanel event counts are small and anonymous. Download-click events do not prove that an operating system saved the file.
- The older `.seo-cache/site-meta.json` and `.seo-cache/audit-scores.json` are dated 6 September 2026. Their former “no GSC/Mixpanel data” limitation is superseded by the current first-party reads, and current live GEO findings supersede stale cache claims.
