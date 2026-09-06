# Adding a New Tool to iLoveIMG — End-to-End Production Guide

> **Before this file:** consult `docs/WHICH_TOOL_TO_ADD.md` (Which Tool to Add) for the ranked backlog, then run `docs/RAGHAV_GUIDE.md` (₹0 Raghav Guide) to validate whether the candidate deserves to exist. This file is the execution spec *after* that decision.

This is the execution spec for adding any new public image tool to iLoveIMG.

Follow it in order. Do not skip a section because the change looks small. A new tool can affect product behavior, crawlable routes, sitemap counts, metadata, structured data, internal linking, `llms.txt`, catalogue visuals, analytics context, privacy claims, and hard regression checks. A page that merely renders is **not** done.

The target quality bar is deliberately high: a weak AI agent following this file should still produce a real, useful tool page with a distinct search intent, correct focused editor state, tasteful static content, accurate schema, truthful privacy language, and tests that make regressions difficult.

---

## 0. Non-negotiable rules

1. **The tool must work before it is indexable.** Never publish an SEO page for behavior the editor does not actually support.
2. **One canonical URL = one clear job.** Do not create multiple indexable pages for synonyms or tiny wording variations.
3. **Do not invent facts.** No fake ratings, reviews, usage numbers, authors, certifications, security claims, platform requirements, file support, or capabilities.
4. **Do not keyword-stuff.** Titles, headings, FAQs, tables, cards, and body copy must read like product documentation for a human.
5. **Do not add hidden SEO/GEO content.** Agent/crawler-readable information must also be legitimate product information.
6. **Do not duplicate schema manually.** Tool pages already generate `BreadcrumbList` and `WebApplication` JSON-LD.
7. **Keep FAQs visible.** This commercial tool site intentionally does not emit `FAQPage` JSON-LD because Google restricts FAQ rich results to eligible authoritative sites.
8. **Do not add `aggregateRating`, `Review`, fake `Organization`, fake `Person`, or decorative schema to silence optional warnings.**
9. **Do not create `/faq` just because an audit tool asks for it.** Create help/FAQ routes only when users need a real standalone support surface.
10. **Keep the page task-first.** H1/intro + usable editor remain above long informational content.
11. **Keep SEO content static.** Explanatory sections must stay Astro-rendered HTML; do not add React hydration for prose.
12. **Protect homepage LCP.** The full editor remains the first catalogue entry/high-priority image unless a deliberate performance redesign says otherwise.
13. **Privacy wording must match implementation.** If a future tool uploads image data, global local-processing claims must be audited before launch.
14. **Do not assume `aliases` creates routes.** Today `aliases` is only validated registry data; `[slug].astro` generates canonical `slug` routes only.
15. **Never weaken a regression test just to get green.** Fix the product or deliberately update the expected contract.
16. **Never publish a tool whose catalogue demo lies about the effect.** The card is part of the product promise.
17. **If a required fact/behavior cannot be verified, stop and investigate instead of guessing.**

---

# 1. Architecture map: know what changes automatically and what does not

## `lib/tools.ts` — product/runtime registry

This is the core source of truth for:

- canonical slug
- tool kind/family/operation
- title, H1, meta description, intro
- catalogue title/description
- editor starting panel
- default adjustment/filter/aspect ratio
- focused controls/locked state
- task-focused upload heading
- baseline how-to/privacy/limitations/FAQ content
- indexability

It is also used by the React editor, so sloppy “SEO-only” edits here can change runtime behavior.

## `src/pages/[slug].astro` — route generation

`getStaticPaths()` maps every `getIndexableToolDefinitions()` entry to `/<slug>`.

It automatically supplies:

- static Astro route
- title `${tool.title} | iLoveIMG`
- `tool.description` meta description
- self-canonical `/${tool.slug}`

**Do not create a bespoke page file for a normal registry-backed tool.**

## `src/components/ToolsDirectory.astro` — homepage catalogue

Indexable non-directory tools are automatically rendered into the homepage catalogue by family/order.

The card consumes:

- `cardTitle`
- `cardDescription`
- `operation`
- locked aspect ratio
- default filter
- **default brightness only** for adjustment demos

Important consequence: a new adjustment page for contrast/exposure/etc. will otherwise receive the generic adjustment demo. If the generic visual does not accurately represent that tool, `ToolDemo.astro` must be extended/refactored.

## `src/components/SiteNav.astro` — desktop family nav

Registry/family driven. Valid indexable tools automatically appear under their family.

## `src/pages/sitemap.xml.ts` — single sitemap

Automatically includes:

- homepage
- every indexable tool
- trust pages

The sitemap intentionally omits `changefreq` and `priority`.

Do not manually add individual tool URLs here.

## `src/components/ToolPage.astro` — page assembly

For a tool route it:

- loads `getToolSeoContent(tool.slug)`
- renders tool JSON-LD
- renders `<ImageEditor task={tool} ... />`
- renders static content and visible FAQs below the editor

## `lib/tool-seo-content.ts` — deep intent content

For current public tools this is the authoritative source for:

- intent-specific sections
- 4–6 public FAQs

If an entry exists, its FAQs override the registry fallback FAQs in the rendered page.

## `src/components/ToolStructuredData.astro` — JSON-LD

Automatically emits:

- `BreadcrumbList`
- `WebApplication`

The application name becomes `${tool.cardTitle} | iLoveIMG`.

Visible questions remain normal server-rendered page content and are not duplicated into FAQ schema.

## `src/pages/llms.txt.ts` — agent-readable tool index

Generated from the indexable registry. New tools appear automatically; only edit this route when its global policy or explanatory copy changes.

## Regression scripts

Production build runs:

- `scripts/verify-static-output.mjs`
- `scripts/verify-content-foundation.mjs`
- `scripts/verify-tool-depth.mjs`

A new tool is incomplete until the build and the relevant new expectations pass.

## Analytics

`lib/analytics.ts` derives `tool_id`, `canonical_slug`, `family`, and `operation` directly from the registry. `TrackedLink.astro` does the same for catalogue links. Normal registry-backed tools do not need a custom “tool viewed” tracking system.

---

# 2. Decide whether the page deserves to exist

Before choosing a slug, pass every gate below.

## Gate A — real behavior

The action exists now, or this same change implements/tests it first.

Reject examples:

- “Compress image” without a true compression/target-size workflow.
- “Remove background” without actual removal logic/model.
- “Upscale image” when the only feature is export scaling.
- “Resize image to exact pixels” without width/height resize controls.
- “HEIC converter” when the browser cannot actually decode HEIC and no decoder exists.

## Gate B — distinct search/user intent

Write:

> A user searching for **[primary query]** wants to **[specific job]**.

Then name the nearest existing page and explain the difference.

A good new page differs in at least one meaningful way:

- locked/default state
- available controls
- output geometry/format
- actual workflow
- user problem/use case
- genuinely unique factual guidance

If the only difference is wording, do not create another indexable route.

## Gate C — distinct content

Before coding, you should be able to outline:

- at least 2 useful page-specific sections
- 4–6 non-redundant FAQs
- one short task-focused upload heading

If this requires filler, the intent is too thin.

## Gate D — non-cannibalization

Record both intents:

```text
New page primary intent:
Nearest page primary intent:
Why both deserve separate URLs:
```

Example:

- `/crop-image` owns broad “crop image online”.
- `/crop-image-16x9` owns “crop image to 16:9”.

The child should not be rewritten to target the broad parent query harder than the parent.

## Gate E — maintainability

Reject combinatorial page spam such as every input format × every effect × every platform unless each URL is a genuinely different working product experience.

---

# 3. Write a tool brief first

Fill this before touching code:

```text
Canonical slug:
Primary search intent:
User job:
Nearest existing page:
Why this page is distinct:
Tool kind: parent | task
Family:
Operation:
Active editor tool:
Default state:
Allowed controls:
Locked value, if any:
Actual input support:
Actual export support:
2–3 unique section headings:
4–6 FAQ questions:
Task-focused upload heading:
Privacy/network behavior:
External facts requiring fresh verification:
```

Research rules:

- If current SERPs/platform specs matter, use fresh research.
- Prefer official sources for volatile dimensions/requirements.
- Never invent keyword volume, difficulty, popularity, or “people also ask” data.
- Do not copy competitors' prose.
- Avoid volatile platform-specific claims when stable generic guidance is enough.

---

# 4. Choose the implementation path

## Path A — focused page on an existing capability

Typical examples:

- supported crop ratio
- one existing adjustment
- one existing filter preset

Usually no editor-engine code should change.

## Path B — new engine capability

Examples:

- exact pixel resize
- target-size compressor
- background removal
- new output format
- new decoder/input format
- annotation/transform-focused operation family
- new algorithm
- server/AI-backed processing

For Path B, implement/test the capability first. Add the indexable shell only after product behavior is real.

---

# 5. Add the registry definition in `lib/tools.ts`

## Slug

Validator requires lowercase kebab-case:

```text
^[a-z0-9]+(?:-[a-z0-9]+)*$
```

Good:

- `contrast-image`
- `crop-image-4x3`
- `vintage-filter`

Bad:

- `ContrastImage`
- `crop_image`
- `crop-image-4:3`

Choose one canonical slug. Do not create indexable synonym routes.

## `kind`

Use:

- `parent` — broad family page
- `task` — focused job

Do not create another `directory` for a normal tool.

## `family`

Current families:

- `editor`
- `crop`
- `adjustments`
- `filters`
- `compression`
- `resize`
- `convert`
- `transform`

Reuse a family if it is semantically correct.

## `operation`

Current `ToolOperation` values:

- `editor`
- `crop`
- `adjustment`
- `filter`
- `compression`
- `resize`
- `conversion`
- `transform`

This drives demos and analytics semantics. Do not label a text/resize/compress tool as `filter` just to satisfy TypeScript.

## Metadata rules

### `title`

Do **not** include `| iLoveIMG`; `[slug].astro` appends it.

Final rendered title must remain unique and current verifier expects **20–65 chars**.

Good:

```ts
title: "Crop Image to 4:3 Online",
```

Rendered:

```text
Crop Image to 4:3 Online | iLoveIMG
```

Rules:

- primary job near the front
- human language
- no keyword list
- “Free” only when natural
- no duplicate brand suffix

### `cardTitle`

Short product label. Also feeds `WebApplication` name. Keep it compact enough not to truncate badly.

### `cardDescription`

One short action/result sentence for homepage/nav/related surfaces.

### `description`

Unique meta description. Current verifier expects **70–170 chars**.

Describe the exact action + differentiator/workflow/output. Do not clone a sibling description.

### `h1`

Exactly one unique, human H1.

### `intro`

One short sentence immediately explaining what the page does.

## Existing-capability runtime templates

### Focused crop task

```ts
{
  slug: "crop-image-4x3",
  kind: "task",
  family: "crop",
  operation: "crop",
  activeTool: "crop",
  defaultState: { aspectRatio: "4:3" },
  focus: {
    allowedTools: ["crop", "export"],
    allowedAspectRatios: ["4:3"],
    lockedAspectRatio: "4:3",
  },
  // metadata/content...
  indexable: true,
}
```

### Single adjustment task

```ts
{
  slug: "contrast-image",
  kind: "task",
  family: "adjustments",
  operation: "adjustment",
  activeTool: "adjustments",
  defaultState: { adjustments: { contrast: 20 } },
  focus: {
    allowedTools: ["adjustments", "export"],
    adjustmentKeys: ["contrast"],
    hideTransform: true,
  },
  // metadata/content...
  indexable: true,
}
```

Starting values should be useful, reversible, and not extreme.

**Catalogue warning:** `ToolsDirectory.astro` currently passes only default `brightness` into adjustment demos. A contrast/exposure/saturation/etc. focused page will need `ToolDemo.astro` support or a refactor if the generic adjustment visual would be inaccurate.

### Focused filter task

```ts
{
  slug: "vintage-filter",
  kind: "task",
  family: "filters",
  operation: "filter",
  activeTool: "filters",
  defaultState: { filterId: "vintage" },
  focus: {
    allowedTools: ["filters", "export"],
    filterIds: ["vintage"],
  },
  // metadata/content...
  indexable: true,
}
```

The filter ID must exist in `FILTER_PRESETS`.

## Baseline registry `content`

Every definition requires:

- `whatItDoes`
- `bestFor`
- `privacy`
- at least 3 steps
- at least 1 limitation
- at least 1 fallback FAQ

```ts
content: {
  whatItDoes: "...",
  bestFor: "...",
  privacy: "...",
  steps: ["...", "...", "..."],
  limitations: ["..."],
  faqs: [{ question: "...", answer: "..." }],
},
```

For current indexable tools, richer FAQs from `lib/tool-seo-content.ts` override these on the public page. The fallback still must be accurate.

## `uploadHeading`

Indexable editor pages must provide a short, task-focused upload prompt such as `Choose an image to crop` or `Choose an image for 1080 × 1080`. Keep this separate from the SEO title and page H1 so the editor prompt reads naturally.

## `indexable`

Set `true` only after:

- product works
- unique metadata exists
- deep content/FAQs exist
- tests are updated
- privacy claims are true

During a large capability change, keep it non-indexable until launch-ready.

---

# 6. Creating a genuinely new family

Do this only when multiple real tools form a coherent product category or a broad parent page is justified.

## Update `toolFamilyDefinitions` in `lib/tools.ts`

A family has:

```ts
{ id: "...", label: "...", parentSlug?: "..." }
```

Rules enforced by the registry validator:

- family IDs must be unique
- configured `parentSlug` values must be unique
- an indexable non-directory tool must reference a registered family
- every registered family must contain at least one indexable catalogue tool
- if `parentSlug` is configured, that slug must exist
- configured parent must have `kind: "parent"`
- configured parent must belong to the same family
- exactly one parent tool may exist for that family

If the family has a real broad parent intent, create that parent page and configure `parentSlug`. Task breadcrumbs will then become Home → Family → Task.

If no useful parent intent exists, do not manufacture one solely for breadcrumbs.

## Ordering matters

`SiteNav` family order comes from `toolFamilyDefinitions`; within each family, catalogue order follows registry order.

Keep `editor` first so the first homepage catalogue entry/high-priority image remains the full editor unless intentionally changing the performance contract.

A new family also requires a truthful `ToolDemo` operation and may require extending `ToolOperation`.

---

# 7. Special runtime cases

## A. New aspect ratio

Update/audit end to end:

1. `lib/types.ts` — `AspectRatio`
2. `lib/crop.ts` — `RATIO_VALUES`
3. `components/editor/CropPanel.tsx` — visible option if selectable
4. `lib/tools.ts` — `supportedAspectRatios`
5. parent crop allowed ratios if appropriate
6. `src/components/ToolDemo.astro` — truthful frame class for catalogue
7. `tests/crop.test.ts` — geometry/bounds behavior
8. static focused-state expectations

Never add only the type/registry string.

## B. New adjustment key

Audit/update:

1. `Adjustments` interface
2. `DEFAULT_ADJUSTMENTS`
3. panel UI/range/labels
4. preview rendering/filter implementation
5. export rendering so preview == output
6. history/reset behavior
7. `supportedAdjustmentKeys`
8. analytics control key/value if needed
9. logic tests
10. focused route only after all above work
11. catalogue demo support if the effect is not brightness

Do not market approximations as professional RAW/color-science processing.

## C. New filter preset

1. Add real preset to `FILTER_PRESETS`.
2. Verify preview/export agreement.
3. Use exact same ID in focused task `defaultState.filterId` and `focus.filterIds`.
4. Audit `ToolDemo.astro`: it currently has exact hardcoded visuals for only some focused filters. Add/refactor a truthful demo; never accept an unrelated generic fallback.
5. Add preset-specific content/tests.

## D. New export/output format

A new format is not a copy change. Audit:

1. `ExportFormat` in `lib/types.ts`
2. export UI options/settings
3. `lib/export.ts` MIME type, encoding, extension, quality support
4. result/download filename/content type
5. preview/export parity
6. browser support/fallback/error behavior
7. global content that currently says PNG/JPG/WebP:
   - homepage FAQ/content
   - trust strip if relevant
   - tool copy
   - About/Privacy if behavior changes
   - `llms.txt`
8. tests for the new format
9. metadata/FAQs only after the format really exports

Do not advertise a format because `canvas.toDataURL()` accepts a string unless real browser behavior is verified.

## E. New input format/decoder

Current file acceptance and browser decoding are separate concerns. A filename/MIME match does not guarantee decodability.

For a new claimed input format:

1. verify the target browsers can decode it, **or** add a real decoder
2. update input validation only when decode path exists
3. test representative real files
4. handle unsupported/corrupt files gracefully
5. update visible format claims only after successful tests
6. if using a decoder library/remote service, audit bundle/performance/privacy

Never create “HEIC/RAW/etc.” pages based only on filename recognition.

## F. New operation: annotation, transform, resize, compression, AI, etc.

Do not force it into `crop`, `adjustment`, or `filter`.

Depending on capability, extend:

- `ToolOperation`
- operation validation whitelist
- `ToolDemo.astro`
- real family/parent page
- editor `Tool`/panel behavior
- task toolbar/focus restrictions
- input/output types
- render/export pipeline
- logic tests
- analytics operation name
- privacy/network documentation

Only then create the indexable page.

---

# 8. Add deep intent content in `lib/tool-seo-content.ts`

Every new indexable tool should get an explicit `ToolSeoContent` entry.

```ts
"new-tool-slug": {
  sections: [
    {
      heading: "Useful page-specific question or concept",
      paragraphs: ["Direct factual explanation."],
    },
    {
      heading: "Another unique topic",
      bullets: ["Useful point", "Useful point"],
    },
  ],
  faqs: [
    { question: "...", answer: "..." },
    // 4–6 total
  ],
},
```

## Section rules

Aim for 2–3 genuinely useful sections. No minimum word-count hack.

Static renderer supports:

- paragraphs
- bullets
- tables

Use tables only for real comparisons/dimensions.

Useful examples:

- what a ratio means
- common mathematically correct dimensions
- crop vs resize
- brightness vs exposure
- filter vs adjustment
- what gets removed/changed
- limitations/edge cases

Reject:

- “Why iLoveIMG is the best” filler
- copied sibling paragraphs
- keyword clouds
- artificial history sections
- repeated privacy marketing
- paragraphs whose only job is repeating the query

## GEO/AEO/direct-answer rules

- answer the heading/question in the first sentence
- use precise nouns/numbers where useful
- state limitations clearly
- distinguish nearby concepts explicitly
- prefer stable facts over hype
- use descriptive semantic headings

Do not create hidden “AI optimized” text. Machine readability should come from good human documentation.

## FAQ rules

Use **4–6** FAQs.

Mix:

- core concept
- workflow
- difference from nearby tool
- limitation/edge case
- output/privacy when relevant

Do not pad with synonyms.

Bad:

- Is it free?
- Is it free online?
- Can I use it for free?
- Is this a free tool?

FAQ answers must be direct and visible. ToolPage passes the same FAQ data to `ToolStructuredData`, so parity remains automatic if data is correct.

---

# 9. Internal linking: use the registry-driven cluster

Add the tool to the correct family and set `indexable: true` only when the page is ready. The homepage catalogue, desktop navigation, categorized footer, sitemap, and `llms.txt` then update from the registry automatically.

Task pages receive a family breadcrumb when their family has a configured parent. Standalone families such as Convert and Transform intentionally use the main tools catalogue as their discovery path. Keep parent pages useful and distinct; do not add a large Related Tools block to every page.

Do not link every tool to every other tool. Add a contextual link in editorial copy only when it genuinely helps the user complete the next step.

---

# 10. Catalogue demo is part of correctness

`ToolsDirectory.astro` feeds data into `ToolDemo.astro`.

Verify the card actually demonstrates the task:

- crop → correct frame/ratio
- brighten/darken → correct before/after direction
- contrast/exposure/etc. → extend demo if generic brightness visual is misleading
- named filter → actual filter appearance
- new operation → intentional operation-specific demo

Never ship a visually unrelated generic fallback.

Keep the editor first/high-priority card unless deliberately changing LCP architecture.

---

# 11. Structured data: usually no per-tool code

Normal tool pages already emit:

- `BreadcrumbList`
- `WebApplication`

After build verify:

```text
@type: WebApplication
name: <cardTitle> | iLoveIMG
url: exact canonical URL
description: tool.description
applicationCategory: MultimediaApplication
operatingSystem: Any
isAccessibleForFree: true
offers.price: 0
offers.priceCurrency: USD
isPartOf: homepage application
```

Also verify that useful questions are visible in the server-rendered HTML and that unsupported `FAQPage` markup is absent.

Never add:

- second `WebApplication`
- duplicate `SoftwareApplication`
- fake `aggregateRating`
- fake reviews/authors
- unsupported or schema-only FAQs

Optional Google warnings are optional. Do not fabricate data.

---

# 12. Sitemap, canonical, crawlability, redirects

## Canonical

Generated automatically as:

```text
https://www.iloveimg.fun/<slug>
```

Verify generated/live source.

## Sitemap

Indexable registry tools automatically enter `/sitemap.xml`.

Verify:

- new URL appears exactly once
- production `www` origin
- no `changefreq` or `priority`
- no `/tools`
- no old sitemap-index/sitemap-0 files

Do not memorize counts. The verifier derives tool coverage from the generated sitemap and checks registry-driven surfaces against it.

## Robots

Normally no change; it already references the single sitemap.

## Synonyms/aliases/old URLs

Do not publish duplicate canonical pages.

`ToolDefinition.aliases` **does not currently generate routes or redirects**.

If a redirect is needed:

1. add an explicit permanent redirect in the routing layer (`vercel.json` today)
2. destination = canonical tool URL
3. keep alias out of sitemap/indexable routes
4. add a regression test

---

# 13. Verify generated `llms.txt`

`src/pages/llms.txt.ts` automatically lists indexable registry tools. Build the site and confirm the new canonical URL appears once in `dist/llms.txt`.

Do not add a separate manual tool list or turn `llms.txt` into an SEO essay. Only change its global privacy/limitations statements if system behavior really changed.

---

# 14. Privacy/network gate — critical for AI/server/cloud features

Current site-wide copy says existing image edits are local/browser processed.

This claim appears in:

- homepage description/content
- trust strip
- tool privacy text/FAQs
- About
- Privacy
- footer
- `llms.txt`

If a new tool sends image bytes/pixels/files/URLs to any remote API/server/model, **stop before launch** and audit at minimum:

- `lib/content.ts`
- `src/components/TrustSignals.astro`
- `src/pages/about.astro`
- `src/pages/privacy.astro`
- `src/components/SiteFooter.astro`
- `src/pages/llms.txt.ts`
- registry `content.privacy`
- tool FAQs/sections
- analytics/network behavior

Correct mixed-architecture behavior may require scoping local-processing claims to only the tools that are actually local and clearly documenting the remote tool/provider/retention behavior.

Re-audit global claims if introducing:

- cloud storage
- account login
- remote URL import
- third-party file processing
- AI inference
- image-derived analytics data

Never preserve a stronger privacy claim because it sounds better.

---

# 15. Update production regression tests

A new tool must expand the safety net.

## `scripts/verify-static-output.mjs`

### `expectedToolRoutes`

Add the new canonical route.

This drives catalogue/indexable comparisons and `llms.txt` route coverage.

### Sitemap total

Keep uniqueness, production-origin, and no-`changefreq`/`priority` assertions.

### `expectedTitles`

Add final rendered title **including brand suffix**:

```js
["/crop-image-4x3", "Crop Image to 4:3 Online | iLoveIMG"]
```

### `expectedApplicationNames`

Add `cardTitle + brand`:

```js
["/crop-image-4x3", "Crop Image to 4:3 | iLoveIMG"]
```

### Focused-state expectations

For a focused route assert the state that makes it distinct, e.g.:

- active tool
- locked/default ratio
- filter ID
- default brightness/contrast/etc.
- adjustment key restrictions

This prevents a future registry edit from silently turning a focused route into generic editor state.

### Catalogue demo expectation

Add a representative assertion when the new card has a distinctive ratio/effect.

Do not weaken metadata uniqueness, sitemap, editor-island, LCP, or old-route checks.

## `scripts/verify-tool-depth.mjs`

Add one exact expectation entry:

```js
"/crop-image-4x3": {
  headings: [
    "What is a 4:3 image?",
    "Common 4:3 image sizes",
  ],
  markers: ["1200 × 900", "1600 × 1200"],
  faqs: [
    // exact 4–6 questions from tool-seo-content
  ],
},
```

The script should continue to verify:

- unique intent headings
- factual markers
- FAQ count 4–6
- FAQ schema exact question set/order
- visible FAQ questions
- task-focused upload heading
- no hydration in static content renderer

Update its printed tool count if that log still hardcodes an old number.

## `scripts/verify-content-foundation.mjs`

Normally no leaf-tool change.

Update only when homepage/About/Privacy/global `llms.txt` content legitimately changes.

## Logic tests

Static HTML checks do not prove image math/encoding.

If product logic changes, add real tests for things such as:

- ratio geometry
- resize math
- compression limits
- transform behavior
- export format/quality
- decoder behavior

---

# 16. Do not rewrite global pages for every tool

Homepage/About should change only when a new capability materially changes the overall product story.

Privacy changes only when data/network behavior changes.

Avoid homepage keyword accumulation like:

> crop, resize, compress, brighten, darken, invert, sepia, vintage, blur, sharpen, rotate...

The homepage is a useful catalogue, not a keyword dump.

---

# 17. Analytics rules

Normal tool analytics context is automatic:

```text
tool_id = slug
canonical_slug = /slug
family = family
operation = operation
```

Only add a new event when a new interaction cannot be represented by existing events.

Never send image bytes, image contents, or unnecessary sensitive file/user data in analytics properties.

---

# 18. Full pre-merge/build gate

Run:

```bash
pnpm install
pnpm check
pnpm lint
pnpm test:logic
PUBLIC_SITE_URL=https://www.iloveimg.fun pnpm build
```

`pnpm build` already runs Astro + all three verification scripts.

Standalone `pnpm test:static`, `pnpm test:content`, and `pnpm test:tool-depth` expect `dist/` to exist.

Never claim a command passed unless it actually ran.

---

# 19. Inspect generated output, not just source

Inspect `dist/<slug>.html`, `dist/sitemap.xml`, and `dist/llms.txt`.

Confirm:

- HTML exists
- exactly one H1
- unique correct title
- unique correct meta description
- self-canonical on production `www`
- breadcrumb hierarchy correct
- ImageEditor island present
- focused task state serialized correctly
- informational content below editor
- visible FAQs present
- unsupported FAQPage markup absent
- WebApplication name/description/URL correct
- task-focused upload heading present and distinct from the H1
- sitemap contains URL exactly once
- no sitemap `changefreq` or `priority`
- no `/tools` sitemap entry
- no legacy sitemap files
- `llms.txt` contains canonical URL
- no old brand/domain strings
- no accidental AdSense

---

# 20. Manual functional QA — mandatory even for registry-only changes

## Before upload

- H1/intro match task
- upload action visible
- content does not block the tool
- breadcrumbs correct
- mobile layout usable

## After upload

- correct panel opens
- correct default state applied
- intended controls only
- locked state actually locked
- preview reflects the task
- reset/undo sensible

## Apply/export

- promised edit actually works
- PNG works
- JPG works where supported
- WebP works where supported
- preview and exported result agree
- original source file is not overwritten

## Discovery

- homepage card in correct family
- catalogue visual truthful
- nav placement correct
- related links work
- relevant neighbor links back

## Regression smoke

Open at least:

- one existing sibling tool
- the family parent
- full `/editor`

Ensure their state/behavior did not change.

---

# 21. Preview/deployment QA

Before merge/production:

1. Vercel preview reaches `READY`.
2. Read build logs, not only green status.
3. Confirm every verifier actually ran.
4. Open/fetch actual preview route.
5. Inspect preview source title/canonical/schema/FAQ.
6. Use the tool in a browser at desktop and mobile width.

If adding meaningful JS/image/network weight, run PageSpeed/Lighthouse on the new route and compare against current fast pages.

---

# 22. Production follow-up

After production deploy:

- route returns 200
- non-www resolves to canonical www behavior
- canonical exact
- sitemap contains URL
- robots still points to `/sitemap.xml`
- Rich Results Test recognizes the application item when applicable
- optional schema warnings stay optional; do not fabricate fields
- actual tool works once on production

Search follow-up:

- the sitemap URL itself normally remains the same; no new sitemap endpoint is required
- use GSC URL Inspection for the new canonical URL/request indexing when useful
- optionally submit/inspect in Bing Webmaster Tools
- then let real impression/query data accumulate before making speculative variants

---

# 23. Common failure modes — reject the change

## Product/runtime

- unsupported promise
- wrong active panel
- missing default state
- filter ID not in preset library
- new ratio missing crop math/UI
- new adjustment missing render/export handling
- preview/output mismatch
- catalogue demo unrelated to task
- new input format recognized by filename but not decodable
- new export format listed in copy but not reliably encoded

## SEO/content

- synonym page with no distinct intent
- duplicate `| iLoveIMG` suffix
- duplicate title/meta/H1
- keyword stuffing
- sibling copy reused with nouns swapped
- volatile platform facts not verified
- indexable route missing from sitemap/test lists
- only fallback one-question FAQ
- broad child page cannibalizing parent intent

## Structured data

- schema-only FAQs
- duplicate app schema
- fake aggregate rating/review/author
- schema description contradicts real behavior

## GEO/agent

- `llms.txt` missing route
- “AI/GEO optimized” filler
- vague marketing answers instead of direct facts
- machine-only claims contradict page

## Privacy

- remote processing added while global local-only claims remain
- image/file contents added to analytics
- “zero network” claim despite hosting/analytics requests

## Tests

- route/sitemap count not recalculated
- route absent from `verify-tool-depth`
- assertion deleted to get green
- focused-state check weakened
- build green only because a verifier stopped running

---

# 24. File checklist by change type

## Existing capability → new focused tool

Usually:

```text
lib/tools.ts
lib/tool-seo-content.ts
scripts/verify-static-output.mjs
scripts/verify-tool-depth.mjs
```

Possibly:

```text
src/components/ToolDemo.astro
```

Do not touch editor engine unless behavior actually needs it.

## New aspect ratio

Likely:

```text
lib/types.ts
lib/crop.ts
components/editor/CropPanel.tsx
lib/tools.ts
lib/tool-seo-content.ts
src/components/ToolDemo.astro
tests/crop.test.ts
scripts/verify-static-output.mjs
scripts/verify-tool-depth.mjs
```

## New adjustment/filter primitive

Expect engine/panel/render/tests + all route/content files above + truthful ToolDemo support.

## New export format

Expect types/export UI/export encoder/result tests + global supported-format copy + route/content/verifiers if a new page is created.

## New input format

Expect validation/decoder/error handling/real-file tests + truthful format copy + privacy/performance review if a library/service is introduced.

## New family/operation

Expect family definitions, parent/breadcrumb architecture, ToolOperation/validator, ToolDemo, editor focus behavior, analytics semantics, tests, route/content/verifiers.

## New server/AI capability

Expect full architecture + privacy/network review. Never treat it as a five-file SEO task.

---

# 25. Definition of done

## Intent/product

- [ ] One clear primary user job.
- [ ] Nearest page has a different primary intent.
- [ ] Tool behavior is real/tested.
- [ ] Focused state is correct.
- [ ] No unsupported claims.

## Registry/runtime

- [ ] Valid canonical kebab-case slug.
- [ ] Correct kind/family/operation.
- [ ] Correct activeTool.
- [ ] Correct default state.
- [ ] Correct focus restrictions.
- [ ] Related slugs valid/non-self.
- [ ] Registry validation passes.
- [ ] New family rules pass if applicable.

## Metadata

- [ ] Final title unique, 20–65 chars.
- [ ] No duplicate brand suffix.
- [ ] Meta description unique, 70–170 chars.
- [ ] H1 unique/natural.
- [ ] Intro short/task-specific.
- [ ] Card title/description concise/truthful.

## Content/SEO/GEO

- [ ] 2–3 useful intent sections.
- [ ] Facts/numbers verified.
- [ ] No filler/stuffing.
- [ ] 4–6 useful FAQs.
- [ ] No FAQ synonym padding.
- [ ] Direct factual answers.
- [ ] Generated `llms.txt` contains the canonical link.

## Schema

- [ ] WebApplication present.
- [ ] BreadcrumbList present.
- [ ] Unsupported FAQPage markup absent.
- [ ] Visible FAQs are readable in static HTML.
- [ ] No fake rating/review/author data.

## Discovery/internal links

- [ ] Homepage card correct.
- [ ] Catalogue demo truthful.
- [ ] Desktop nav correct.
- [ ] Categorized footer contains the new page.
- [ ] Task breadcrumb links to the family parent.
- [ ] URL once in sitemap.
- [ ] Canonical exact.

## Privacy

- [ ] Tool privacy text matches actual network behavior.
- [ ] Global privacy/trust claims audited if architecture changed.
- [ ] Analytics excludes image/file contents.

## Tests/build

- [ ] `expectedToolRoutes` updated.
- [ ] Sitemap expected total recalculated.
- [ ] Expected title added.
- [ ] Expected application name added.
- [ ] Focused-state assertion added when relevant.
- [ ] Tool-depth expectation added.
- [ ] Engine logic tests added when behavior changed.
- [ ] `pnpm check` passes.
- [ ] `pnpm lint` passes.
- [ ] `pnpm test:logic` passes.
- [ ] Production `pnpm build` passes every verifier.

## Manual QA

- [ ] Upload works.
- [ ] Focus/default controls work.
- [ ] Actual edit works.
- [ ] Export works.
- [ ] Mobile layout works.
- [ ] Related links work.
- [ ] Sibling tool still works.
- [ ] Family parent still works.
- [ ] Full editor still works.

## Production

- [ ] Preview READY.
- [ ] Build logs show all verifier runs.
- [ ] Production URL 200.
- [ ] Production source metadata/schema correct.
- [ ] Sitemap contains canonical URL.
- [ ] GSC inspection/request indexing done when appropriate.

---

# 26. Final instruction to any AI agent

Use this operating rule verbatim:

> First prove the tool is a distinct, real user job supported by the product. Implement or configure the runtime behavior before indexing it. Then add one canonical registry route, accurate metadata, a task-focused upload heading, intent-specific static content, 4–6 visible FAQs, a truthful catalogue demo, and exact regression expectations. Confirm that the registry automatically updates discovery surfaces, sitemap, and `llms.txt`. If the change adds a new ratio, adjustment, filter, input/output format, family, operation, or remote/AI processing path, update the entire relevant product pipeline rather than faking it in copy. Run the complete production build and manually exercise the tool. Never invent facts, create synonym pages, add decorative schema, weaken tests, or preserve local-processing claims when image data is sent remotely. If anything cannot be verified, stop and investigate instead of guessing.
