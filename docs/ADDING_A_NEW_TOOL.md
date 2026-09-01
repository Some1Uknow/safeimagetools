# Adding a New Tool to iLoveIMG — End-to-End Production Guide

This is the execution spec for adding any new public image tool to iLoveIMG.

Follow it in order. Do not skip a section because the change looks small. A new tool touches product behavior, crawlable routes, metadata, structured data, internal linking, `llms.txt`, catalogue visuals, analytics context, and hard regression checks. A page that merely renders is **not** done.

The goal is simple: every new tool must be a real, useful product page with a distinct search intent, correct focused editor state, tasteful static content, accurate schema, truthful privacy claims, and tests that make future regressions difficult.

---

## 0. Non-negotiable rules

Before changing code, accept these rules:

1. **The tool must work before it is indexable.** Never publish an SEO page for behavior the editor does not actually support.
2. **One URL = one clear job.** Do not create multiple indexable pages for synonyms or tiny wording variations.
3. **Do not invent facts.** No fake ratings, reviews, usage numbers, authors, certifications, security claims, platform requirements, or unsupported capabilities.
4. **Do not keyword-stuff.** Titles, headings, FAQ answers, tables, and body copy must read like product documentation written for a human.
5. **Do not add hidden SEO/GEO content.** Content useful to crawlers/agents must also be legitimate visible or machine-readable product information.
6. **Do not duplicate structured data manually.** Tool pages already generate `BreadcrumbList`, `WebApplication`, and `FAQPage` JSON-LD from shared data.
7. **Visible FAQ and FAQ schema must be the same FAQ set.** Never maintain two separate FAQ sources.
8. **Do not add `aggregateRating`, `Review`, fake `Organization`, fake `Person`, or other decorative schema just to silence optional warnings.**
9. **Do not create a dedicated `/faq` page just because a scanner recommends one.** Add one only if a real help/FAQ product surface is needed.
10. **Preserve the task-first UX.** The H1/intro and usable editor stay above long informational content.
11. **Preserve static SEO content.** New explanatory sections must remain Astro-rendered HTML, not a hydrated React content app.
12. **Preserve the editor-first catalogue/LCP behavior.** Do not accidentally move the full editor away from the first catalogue position or create multiple high-priority homepage images.
13. **Privacy language must match the implementation.** If a future tool uploads images or calls a remote AI/API with image bytes, the current site-wide local-processing claims must be audited before launch.
14. **Do not assume `aliases` creates routes or redirects.** At present, `aliases` in `lib/tools.ts` are registry validation data only; `[slug].astro` generates pages from the canonical `slug`. If a redirect is needed, implement and test an explicit redirect.
15. **Never weaken a regression test just to make a new tool pass.** Fix the tool or update the expected contract deliberately.

---

## 1. Understand the architecture before editing

A new tool flows through these systems:

### `lib/tools.ts` — product/runtime registry

This is the main source of truth for:

- canonical slug
- tool kind and family
- operation type
- title, H1, meta description, intro
- catalogue title/description
- editor starting panel
- default adjustment/filter/aspect-ratio state
- which controls are allowed on a focused page
- fallback related tools
- baseline how-to/privacy/limitations/FAQ content
- whether the route is indexable

The registry is also used by runtime code, so careless SEO edits here can break the focused editor state.

### `src/pages/[slug].astro` — static route generation

`getStaticPaths()` maps every `getIndexableToolDefinitions()` entry to `/<slug>`.

For indexable tools it automatically provides:

- static Astro page generation
- title as `${tool.title} | iLoveIMG`
- `tool.description` as the meta description
- canonical `/${tool.slug}`

You normally **do not create a new page file** for an ordinary tool.

### `src/components/ToolsDirectory.astro` — homepage catalogue

Indexable non-directory tools are automatically placed into the homepage catalogue based on registry family/order.

The card uses:

- `tool.cardTitle`
- `tool.cardDescription`
- `tool.operation`
- locked aspect ratio, default filter, or default brightness for the visual demo

### `src/components/SiteNav.astro` — desktop navigation

The navigation is registry/family driven. A valid indexable tool automatically appears under its family.

### `src/pages/sitemap.xml.ts` — sitemap

The sitemap automatically includes:

- homepage
- all indexable tool definitions
- trust pages

Every sitemap entry uses `daily` changefreq.

Do not manually add a tool URL to the sitemap file unless the architecture changes.

### `src/components/ToolPage.astro` — page assembly

For non-homepage tool pages it:

- loads `getToolSeoContent(tool.slug)`
- renders `ToolStructuredData`
- renders the React `ImageEditor` with `task={tool}`
- renders static informational content/FAQ/related links below the editor

### `lib/tool-seo-content.ts` — intent-specific content

This is the authoritative source for the deeper public content of current indexable tools:

- unique explanatory sections
- 4–6 visible FAQ entries
- related-tool cluster

If an entry exists here, its FAQ and related-tool data override the registry fallback for the rendered page.

### `src/components/ToolStructuredData.astro` — tool JSON-LD

It automatically emits:

- `BreadcrumbList`
- `WebApplication`
- `FAQPage`

The `WebApplication` name is `${tool.cardTitle} | iLoveIMG`.

The FAQ schema receives the same FAQ array used by the visible Questions section. Do not add another per-tool JSON-LD block.

### `public/llms.txt` — agent-readable product index

This is manually maintained. Every new public indexable tool must be considered for the Tools list.

### Verification scripts — production contracts

The important scripts are:

- `scripts/verify-static-output.mjs`
- `scripts/verify-content-foundation.mjs`
- `scripts/verify-tool-depth.mjs`

`pnpm build` runs Astro and all three verifiers. A tool is not done until the production build passes.

### Analytics — registry driven

`lib/analytics.ts` derives:

- `tool_id`
- `canonical_slug`
- `family`
- `operation`

from the tool definition. `TrackedLink.astro` also emits those values on catalogue/related links. Ordinary new tools should not need a new analytics event just to be trackable.

---

## 2. First decision: should this page exist at all?

Do this before choosing a slug.

A candidate indexable tool should pass **all** of these gates:

### Gate A — real product behavior

The user can perform the promised action today with the current code, or the same change implements and tests that behavior first.

Bad examples:

- “Compress image” when there is no target-size/compression workflow.
- “Remove background” when there is no background-removal implementation.
- “Upscale image” when export scale is being misrepresented as AI/detail upscaling.
- “Resize to exact pixels” when there is no width/height resize UI.

### Gate B — distinct user intent

Write one sentence:

> A user searching for **[primary query]** wants to **[specific job]**.

Then compare it with the nearest existing page.

The new page should differ meaningfully in at least one of these ways:

- locked/default editor state
- available controls
- output geometry/format
- actual workflow
- user problem/use case
- genuinely different factual guidance

If the only difference is a synonym, do not create a second indexable page.

### Gate C — distinct content

Before coding, you should be able to outline:

- at least 2 useful page-specific section headings
- 4–6 real FAQs that are not paraphrases of one another
- 2–3 natural related tools

If this requires filler, the intent is probably too thin.

### Gate D — non-cannibalization

Explicitly state:

- new page primary intent
- nearest existing page primary intent
- why each page deserves to exist separately

Example:

- `/crop-image` owns broad “crop image online”.
- `/crop-image-16x9` owns “crop image to 16:9”.

The child may explain general crop concepts, but it should not try to outrank its parent for the broad query.

### Gate E — maintainability

Do not create combinatorial pages such as every input format × every effect × every platform unless each route is a real differentiated product experience.

One useful page is better than twenty template variants.

---

## 3. Create a written tool brief before touching code

Fill this out first:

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
2–3 unique content sections:
4–6 FAQ questions:
3 related tools:
Privacy/network behavior:
Any external facts that need verification:
```

Rules for research:

- If current search results or official platform specifications matter, verify them from fresh sources.
- Prefer official sources for volatile platform sizes/requirements.
- Do not invent keyword volume, ranking difficulty, popularity, or trend data.
- Do not copy competitors' prose.
- Avoid platform-specific claims entirely when a stable generic explanation serves the user better.

---

## 4. Choose the correct implementation path

There are two paths.

## Path A — focused page using an existing engine capability

Examples:

- another supported crop ratio
- a single existing adjustment control
- a named existing filter preset

This is the safest/common path. Usually you should not touch the editor engine.

## Path B — genuinely new engine capability

Examples:

- resize to exact pixel dimensions
- compressor with target file size
- background removal
- new annotation-focused operation family
- new image-processing algorithm
- server/AI-backed operation

For Path B, **implement and test the product capability first**. Only then add the indexable route/content layer.

Never fake Path B with clever registry configuration.

---

## 5. Add the tool definition in `lib/tools.ts`

### Slug rules

The validator requires lowercase kebab-case:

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

Choose the canonical slug once. Do not create extra indexable synonym pages.

### `kind`

Use:

- `parent` for a broad family page such as `crop-image`
- `task` for a focused job such as `crop-image-16x9`

Do not create another `directory` for an ordinary tool.

### `family`

Current registered families are:

- `editor`
- `crop`
- `adjustments`
- `filters`

Reuse an existing family when semantically correct.

Do not create a new family just for one keyword page. If a genuinely new product family is needed, see the new-family section later in this guide.

### `operation`

Current `ToolOperation` values are:

- `editor`
- `crop`
- `adjustment`
- `filter`

This value affects catalogue demos and analytics context. Do not lie about the operation merely to satisfy the type system.

### Metadata/content field rules

#### `title`

This value **must not include `| iLoveIMG`** because `[slug].astro` appends it.

Target final rendered title length: **20–65 characters**.

Rules:

- lead with the real query/job
- keep it human
- use “Free” only when useful, not on every page mechanically
- no pipes besides the brand suffix added by layout
- no keyword list

Example:

```ts
title: "Crop Image to 4:3 Online",
```

Rendered:

```text
Crop Image to 4:3 Online | iLoveIMG
```

#### `cardTitle`

Short, scannable product label. It also becomes the `WebApplication` schema name before the brand suffix.

Avoid long titles that will visually truncate.

#### `cardDescription`

One short sentence describing the action/result. It appears in homepage/nav/related surfaces.

Do not turn it into a meta description.

#### `description`

Unique meta description. Current verifier expects **70–170 characters**.

Include:

- what the tool does
- what is distinctive about this page
- useful output/workflow information when appropriate

Do not repeat the exact meta description of a sibling page.

#### `h1`

Exactly one unique natural-language H1 per page.

Do not simply copy the title if a more human sentence reads better.

#### `intro`

One short sentence below the H1. Explain what happens immediately.

### Runtime fields

#### Crop task example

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
  // metadata/content fields...
  indexable: true,
}
```

Only use this if `4:3` is actually supported by the crop engine and UI.

#### Single adjustment task example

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
  // metadata/content fields...
  indexable: true,
}
```

The starting value should be useful but not destructive or absurd. The user must still be able to reset/change it.

#### Focused filter task example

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
  // metadata/content fields...
  indexable: true,
}
```

The filter ID must exist in `FILTER_PRESETS`.

### Baseline `content`

Every registry entry must provide:

- `whatItDoes`
- `bestFor`
- `privacy`
- at least 3 `steps`
- at least 1 `limitation`
- at least 1 fallback `faq`

Example shape:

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

Important: for current indexable tools, the richer FAQ in `lib/tool-seo-content.ts` overrides the fallback FAQ on the rendered page. The registry FAQ is still required and must remain truthful.

### `relatedSlugs`

The registry requires valid existing slugs and rejects self-links. Treat this as a safe fallback. The deeper SEO content file currently owns the rendered related cluster for indexable tools with an SEO entry.

### `indexable`

Set `indexable: true` **only after**:

- runtime behavior works
- unique metadata exists
- deep SEO content exists
- test expectations are ready
- privacy claims are accurate

During a large capability implementation, it is acceptable to keep the entry non-indexable until the complete launch contract is satisfied.

---

## 6. Special runtime cases that require more than a registry entry

## Adding a new aspect ratio

Do not add a ratio page unless the ratio is supported end to end.

Audit/update all relevant places:

1. `lib/types.ts`
   - add to `AspectRatio`
2. `lib/crop.ts`
   - add the numeric ratio to `RATIO_VALUES`
3. `components/editor/CropPanel.tsx`
   - add a visible ratio option if users should be able to select it
4. `lib/tools.ts`
   - add to `supportedAspectRatios`
   - add to parent crop allowed ratios if appropriate
5. `src/components/ToolDemo.astro`
   - add a truthful crop-frame class if this new focused route needs a distinctive catalogue demo
6. crop logic tests
   - add/extend tests for ratio geometry and bounds
7. static focused-state expectations
   - verify locked/default ratio is serialized in built HTML

Never update only `AspectRatio` and assume everything else follows automatically.

## Adding a new adjustment control

A new adjustment key is a product-engine change.

Audit/update:

1. `Adjustments` in `lib/types.ts`
2. `DEFAULT_ADJUSTMENTS`
3. adjustment panel UI/control range
4. render/filter implementation
5. export path so preview and exported output agree
6. history/reset behavior
7. `supportedAdjustmentKeys` in `lib/tools.ts`
8. analytics control key/value if needed
9. unit/logic tests
10. focused page config only after all above work

Do not claim professional RAW/color-science behavior for an approximation.

## Adding a new filter preset

1. Add the real preset to `FILTER_PRESETS` in `lib/filters.ts`.
2. Verify preview and exported output match.
3. If creating a focused page, use the same real filter ID in `defaultState.filterId` and `focus.filterIds`.
4. **Audit `src/components/ToolDemo.astro`.** It currently has exact visual styles only for some focused filters. If the new filter is not represented accurately, add/refactor the demo. Do not let the catalogue show a generic fallback that misrepresents the new tool.
5. Add content/tests for the exact preset, not generic “photo filter” copy.

## Adding a new operation/family such as annotation, transform, resize, compression, AI, etc.

Do not force it into `crop`, `adjustment`, or `filter` just to make TypeScript pass.

First extend the product architecture deliberately. Depending on the feature, this may include:

- `ToolOperation` in `lib/tools.ts`
- operation validator whitelist
- `ToolDemo.astro` rendering
- a real family definition and parent page
- editor `Tool`/panel behavior
- task toolbar visibility/focus behavior
- input/output types
- render/export pipeline
- tests
- analytics operation naming
- privacy/network documentation

Only after this works should the indexable page be added.

---

## 7. Add intent-specific content in `lib/tool-seo-content.ts`

Every new indexable tool should get an explicit `ToolSeoContent` entry.

Do not rely on the one-question registry fallback for a production SEO page.

Required shape:

```ts
"new-tool-slug": {
  sections: [
    {
      heading: "A genuinely useful question or concept",
      paragraphs: ["Direct factual explanation."],
    },
    {
      heading: "Another page-specific topic",
      bullets: ["Useful point", "Useful point"],
    },
  ],
  faqs: [
    { question: "...", answer: "..." },
    // 4–6 total
  ],
  relatedSlugs: ["...", "...", "..."],
},
```

### Content section rules

Aim for **2–3 useful sections**, not an arbitrary word count.

Allowed structures already supported by the static renderer:

- paragraphs
- bullet lists
- simple tables

Use a table only when comparison/dimensions are genuinely easier to understand as rows/columns.

Examples of useful content:

- what an aspect ratio means
- crop vs resize distinction
- common mathematically correct dimensions
- when one adjustment differs from another
- what a filter actually changes
- limitations/edge cases users will encounter

Bad content:

- “Why iLoveIMG is the best...”
- generic marketing filler
- repeated privacy paragraphs in every section
- artificial history of the image format
- copied competitor content
- keyword clouds
- sentences written only to mention the query again

### GEO/AEO/direct-answer rules

For content likely to answer a user/agent question:

- answer in the first sentence
- use precise nouns and numbers where relevant
- state limitations plainly
- distinguish related concepts explicitly
- prefer stable facts over marketing adjectives
- keep headings descriptive

Do **not** create special hidden “AI optimization” paragraphs. Good machine readability should be a side effect of clear human-readable content.

### FAQ rules

Add **4–6 FAQs**.

A good set mixes:

- core concept
- practical workflow
- difference from a nearby tool
- common limitation/edge case
- output format or privacy question where relevant

Do not fill all six slots with generic questions repeated on every page.

Bad:

- Is it free?
- Is it free online?
- Can I use it for free?
- Is this a free tool?

Good for a ratio page:

- What does 4:3 mean?
- What sizes are 4:3?
- Can I crop a widescreen image to 4:3?
- Does cropping to 4:3 resize the image?
- What gets removed during the crop?
- Which formats can I export?

FAQ answers must be visible and factual. `ToolPage.astro` passes the same FAQ array to `ToolStructuredData.astro`, so visible/schema parity is preserved automatically when the data is correct.

---

## 8. Internal linking: add the tool to a real cluster

A new tool should not be an orphan, and it should not be linked from everything.

### New page links

Choose roughly 3 closest related tools in `tool-seo-content.ts`.

Examples:

- crop child → crop parent + 2 crop siblings
- single adjustment → adjust parent + inverse/sibling + editor
- filter → filters parent + 2 related filter tools

### Existing pages should link back when useful

Update 1–3 neighboring `relatedSlugs` entries so the cluster is bidirectional where it makes sense.

Do not create a site-wide mesh of every tool linking to every other tool.

### Catalogue/nav behavior

If the registry/family is correct and `indexable: true`, the tool is automatically surfaced in:

- homepage catalogue
- desktop family nav

Verify both visually anyway.

---

## 9. Catalogue demo must show the real job

`ToolsDirectory.astro` feeds task state into `ToolDemo.astro`.

A new card is not complete if its image looks unrelated to the tool.

Check:

- crop task shows correct frame/ratio
- brightness task shows lighter/darker before-after
- named filter shows the actual filter look
- new operation has an intentional demo

Do not use a generic filter/adjustment visual if it materially misrepresents the tool.

The first catalogue entry is intentionally the full editor and owns the high-priority homepage image. Do not reorder families/tools in a way that accidentally changes that LCP contract without a deliberate performance review.

---

## 10. Structured data: normally no custom code is required

For a normal tool page, `ToolStructuredData.astro` already emits:

- `BreadcrumbList`
- `WebApplication`
- `FAQPage`

Verify these fields after build:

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

Then verify the FAQ questions exactly equal the visible Questions section.

Do not add:

- a second `WebApplication`
- a duplicate `SoftwareApplication` block
- fake `aggregateRating`
- fake reviews
- fake authors
- schema-only FAQs that users cannot see

A Google optional-field warning is not permission to invent data.

---

## 11. Sitemap, canonical, crawlability, and redirects

### Canonical

`[slug].astro` automatically uses:

```text
https://www.iloveimg.fun/<slug>
```

Verify it in generated/live source.

### Sitemap

An indexable registry tool is automatically added to `/sitemap.xml`.

After adding one tool, verify:

- new canonical URL exists once
- no duplicate URL
- `<changefreq>daily</changefreq>` exists
- `/tools` is still absent
- old sitemap-index files are still absent

Do not blindly remember an old total. Calculate the expected total from the current repository.

Baseline at the time this guide was created (2026-09-01):

- 12 indexable tool routes
- 3 trust routes
- homepage
- 16 sitemap URLs total

If exactly one new tool is added with no other route changes, those become 13 indexable tools and 17 sitemap URLs. Recalculate rather than copy this number months later.

### Robots

Normally no change is needed. `robots.txt` already points to the single `/sitemap.xml`.

### Synonyms/aliases

Do not publish duplicate canonical pages for synonyms.

Current warning: `ToolDefinition.aliases` is validated but does not cause `[slug].astro` to generate alias routes. If you need an old/synonym URL to redirect:

1. add an explicit permanent redirect in the actual routing layer (`vercel.json` in the current deployment architecture)
2. point it to the canonical tool URL
3. keep only the canonical URL indexable/sitemapped
4. add a regression assertion

---

## 12. Update `public/llms.txt`

Add one clean tool link under `## Tools`:

```md
- [Human-readable tool name](https://www.iloveimg.fun/new-tool-slug)
```

Do not add keyword variants for the same page.

Do not turn `llms.txt` into an SEO essay. It is a compact capability/index document.

Only update the global Privacy/Limitations sections if the new tool changes the actual system behavior.

---

## 13. Privacy/network gate — critical for future AI/server tools

Today the site repeatedly and truthfully describes current image editing as local browser processing.

These claims appear across multiple surfaces, including:

- homepage description/content
- trust strip
- tool privacy copy
- About
- Privacy
- footer
- `llms.txt`

If the new tool sends image bytes, pixels, URLs, or files to any remote API/server/model, **stop before launch**.

You must audit all global wording so it does not falsely imply that every iLoveIMG operation is local.

At minimum inspect:

- `lib/content.ts`
- `src/components/TrustSignals.astro`
- `src/pages/about.astro`
- `src/pages/privacy.astro`
- `src/components/SiteFooter.astro`
- `public/llms.txt`
- registry `content.privacy`
- intent-specific FAQ/privacy answers
- analytics/network behavior

Possible correct approach for a mixed architecture:

- scope “processed locally” claims to tools that are actually local
- clearly disclose which feature uses remote processing and why
- state retention/provider behavior accurately

Never preserve a stronger privacy claim because it is good marketing.

Also re-audit if a new tool introduces:

- cloud storage
- account login
- remote URL import
- third-party file processing
- AI inference on uploaded images
- new analytics containing user/image-derived data

---

## 14. Update the production regression tests

This step is mandatory. A new tool must expand the safety net, not sneak around it.

## `scripts/verify-static-output.mjs`

Audit/update all relevant hardcoded contracts.

### `expectedToolRoutes`

Add the new canonical route.

This list is used to compare catalogue/indexable routes and `llms.txt` coverage.

### sitemap total assertion

If the verifier still has a hardcoded total such as 16, recalculate it for the new route set.

Do not remove the uniqueness/origin/changefreq checks.

### `expectedTitles`

Add the **final rendered title including brand suffix**.

Example:

```js
["/crop-image-4x3", "Crop Image to 4:3 Online | iLoveIMG"]
```

### `expectedApplicationNames`

Add:

```js
["/crop-image-4x3", "Crop Image to 4:3 | iLoveIMG"]
```

This should match `cardTitle` + brand.

### focused state expectations

For a focused page, add assertions for the state that makes the route distinct.

Examples:

- active tool
- locked aspect ratio
- default filter ID
- default brightness/contrast value
- allowed adjustment keys

This is one of the most important anti-regression checks because registry changes can otherwise silently turn a focused SEO route into the generic editor.

### catalogue demo assertions

If the new task has a distinctive visual preset/ratio/effect, add a representative card assertion where useful.

Do not replace specific visual checks with a vague “card exists” assertion.

### metadata uniqueness

Keep the existing unique title/meta/H1 checks intact.

## `scripts/verify-tool-depth.mjs`

Add a new `expectations` entry with:

- exact unique headings
- factual markers/dimensions where useful
- exact FAQ questions
- related canonical routes

Example:

```js
"/crop-image-4x3": {
  headings: [
    "What is a 4:3 image?",
    "Common 4:3 image sizes",
  ],
  markers: ["1200 × 900", "1600 × 1200"],
  faqs: [
    // exact 4–6 questions from lib/tool-seo-content.ts
  ],
  related: ["/crop-image", "/crop-image-1x1", "/crop-image-16x9"],
},
```

The script already verifies:

- intent-specific headings
- factual markers
- 4–6 FAQ count
- FAQPage schema question order/content
- visible FAQ questions
- related links
- no client hydration in static content renderer

If its final log message contains an old hardcoded tool count, update that message too.

## `scripts/verify-content-foundation.mjs`

Normally no change for a leaf tool.

Update it only when the new capability legitimately changes homepage/About/Privacy/`llms.txt` global content.

## Logic/unit tests

Current `test:logic` covers crop logic. If the new tool requires new engine logic, create appropriate new logic tests rather than pretending static HTML verification tests the image algorithm.

Examples:

- new aspect ratio geometry
- resize math
- compression quality/limits
- new image transform
- new export behavior

---

## 15. Homepage/About/Privacy changes are NOT automatic requirements

Do not rewrite global pages for every new micro-tool.

Update homepage/About only when the new tool materially changes what the product can do and the new capability deserves a global mention.

Update Privacy only when data/network behavior changes.

Avoid homepage keyword accumulation such as:

> crop, resize, compress, brighten, darken, invert, sepia, vintage, blur, sharpen, rotate...

The homepage is a useful catalogue, not a keyword dump.

---

## 16. Analytics rules

For a normal registry-backed tool, analytics context is automatic:

```text
tool_id = slug
canonical_slug = /slug
family = family
operation = operation
```

Catalogue/related links also inherit these data attributes via `TrackedLink.astro`.

Only add a new analytics event if the new product interaction cannot be represented by existing events.

Never put image bytes, image contents, or unnecessarily sensitive file/user data into analytics properties.

---

## 17. Full pre-merge build gate

Run in this order:

```bash
pnpm install
pnpm check
pnpm lint
pnpm test:logic
PUBLIC_SITE_URL=https://www.iloveimg.fun pnpm build
```

Notes:

- `pnpm build` already runs Astro build + static-output verifier + content-foundation verifier + tool-depth verifier.
- Standalone `pnpm test:static`, `pnpm test:content`, or `pnpm test:tool-depth` expect `dist/` to exist, so build first if needed.
- Do not claim a command passed unless it actually ran.

Expected build output should still confirm all three verification layers.

---

## 18. Inspect generated output, not just source code

After a successful build, inspect the new `dist/<slug>.html` and `dist/sitemap.xml`.

Confirm:

- new HTML file exists
- HTTP-target route will be `/<slug>`
- exactly one H1
- correct title
- correct unique meta description
- self-canonical on `https://www.iloveimg.fun`
- expected breadcrumb
- usable editor island exists
- focused task state is serialized correctly
- informational content is below the editor
- visible FAQs are present
- `FAQPage` contains the same questions
- `WebApplication` name/description/URL are correct
- Related tools are correct
- new URL appears exactly once in sitemap
- sitemap still uses production origin
- no legacy sitemap files
- no `/tools` sitemap route
- `llms.txt` contains the new canonical URL
- no old brand/domain strings
- no accidental AdSense reintroduction

---

## 19. Manual functional QA — mandatory even if editor files were untouched

A registry-only change can still break focused behavior, so manually exercise the route.

### Before upload

Check:

- H1/intro match the exact task
- Select image action is visible
- page is not buried under SEO text
- breadcrumbs are correct
- mobile layout is usable

### After upload

Check:

- correct panel opens
- correct default state is applied
- only intended focused controls are shown
- locked settings really are locked
- preview accurately reflects the task
- Reset/undo behave sensibly

### Apply/export

Perform the actual task and export.

Verify:

- result matches the promised behavior
- PNG works
- JPG works where supported
- WebP works where supported
- downloaded output matches preview
- original source file is not overwritten

### Navigation/discovery

Check:

- homepage card exists in correct family
- card visual demonstrates the real job
- nav entry appears under correct family
- new page related links work
- neighbor pages link back where intended

### Representative regression smoke

Also open at least one existing page from the same family and the full editor to ensure the new registry change did not alter their default state.

---

## 20. Preview/deployment QA

Before merging/pushing to production:

1. Wait for Vercel preview to reach `READY`.
2. Check build logs, not only the green badge.
3. Confirm all verification scripts ran.
4. Fetch/open the actual preview route.
5. Inspect preview source for title/canonical/schema/FAQ.
6. Use the tool in a real browser on desktop and mobile width.

If the new tool adds significant JS/image/network cost, run PageSpeed/Lighthouse on the new route and compare with representative existing pages.

Do not sacrifice the site's current fast task-first experience for content or tracking.

---

## 21. Production launch checklist

After production deploy:

- production route returns 200
- non-www/www behavior still resolves to the canonical host
- canonical points to the exact production URL
- sitemap contains the new URL
- robots still references `/sitemap.xml`
- Google Rich Results Test recognizes the application item when applicable
- optional schema warnings remain optional; do not fabricate data to remove them
- test the actual tool once on production

Search-engine follow-up:

- sitemap submission usually does not need to change because the existing sitemap URL is stable
- use Google Search Console URL Inspection for the new canonical URL and request indexing when appropriate
- optionally submit/inspect the URL in Bing Webmaster Tools
- then allow real query/impression data to accumulate before generating a family of speculative variants

---

## 22. Common failure modes — reject the change if you see these

### Product/runtime failures

- page promises unsupported behavior
- focused page opens the wrong panel
- default state is missing
- filter ID exists in copy but not in preset library
- new aspect ratio is added to the type but not crop math/UI
- preview and exported output differ
- catalogue demo shows a generic/unrelated effect

### SEO failures

- duplicate/synonym page with no independent intent
- title accidentally becomes `... | iLoveIMG | iLoveIMG`
- title/meta/H1 duplicates an existing page
- keyword-stuffed copy
- page-specific content is mostly copied from a sibling
- arbitrary platform dimensions are stated without current verification
- new indexable URL is missing from sitemap/test route list
- thin fallback FAQ is used instead of intent-specific content

### Structured-data failures

- FAQ schema contains questions not visible on page
- second/duplicate app schema is added manually
- fake aggregate rating/review is added to clear an optional warning
- schema description differs materially from visible product behavior

### GEO/agent failures

- `llms.txt` is not updated
- “AI/GEO optimized” filler is added instead of useful facts
- direct questions have vague marketing answers
- machine-only claims contradict visible content

### Privacy failures

- remote/server processing is introduced while global “your image stays on your device” claims remain unqualified
- analytics begins sending image/file content
- privacy copy claims zero network activity despite analytics/hosting requests

### Test failures

- expected route count is not recalculated
- new page is omitted from `verify-tool-depth.mjs`
- a failing assertion is deleted instead of updated correctly
- editor/focused-state checks are weakened
- build is green only because a verifier stopped running

---

## 23. Minimal file checklist by tool type

## Existing capability, new focused tool

Usually inspect/change:

```text
lib/tools.ts
lib/tool-seo-content.ts
public/llms.txt
scripts/verify-static-output.mjs
scripts/verify-tool-depth.mjs
```

Possibly change:

```text
src/components/ToolDemo.astro
```

if the new card needs a new truthful visual.

Do **not** touch editor engine files unless required by real functionality.

## New aspect ratio

Likely includes:

```text
lib/types.ts
lib/crop.ts
components/editor/CropPanel.tsx
lib/tools.ts
lib/tool-seo-content.ts
src/components/ToolDemo.astro
tests/crop.test.ts
public/llms.txt
scripts/verify-static-output.mjs
scripts/verify-tool-depth.mjs
```

## New adjustment/filter primitive

Expect engine/panel/render/tests plus all route/content files above.

## New server/AI capability

Expect a larger architecture/privacy review. Do not treat it as a five-file SEO addition.

---

## 24. Definition of done

Do not call the tool complete until every relevant box is true.

### Intent/product

- [ ] One clear primary user job exists.
- [ ] Nearest existing page has a different primary intent.
- [ ] Tool behavior is real and tested.
- [ ] Focused page opens with the correct state.
- [ ] No unsupported capability is claimed.

### Registry/runtime

- [ ] Canonical slug is valid lowercase kebab-case.
- [ ] `kind`, `family`, and `operation` are semantically correct.
- [ ] `activeTool` is correct.
- [ ] Default state is correct.
- [ ] Focus restrictions are correct.
- [ ] Related slugs exist and do not self-link.
- [ ] Registry validation passes.

### Metadata

- [ ] Final title is unique and 20–65 characters.
- [ ] Title does not duplicate brand suffix.
- [ ] Meta description is unique and 70–170 characters.
- [ ] H1 is unique and natural.
- [ ] Intro is short and task-specific.
- [ ] Card title/description are concise and truthful.

### Content/SEO/GEO

- [ ] 2–3 genuinely useful intent-specific sections exist.
- [ ] Facts/numbers are verified.
- [ ] No keyword stuffing/filler.
- [ ] 4–6 useful FAQs exist.
- [ ] FAQ questions are not synonym padding.
- [ ] Answers are direct and factual.
- [ ] `llms.txt` has the canonical tool link.

### Structured data

- [ ] `WebApplication` is present.
- [ ] Breadcrumb schema is present.
- [ ] FAQPage schema is present.
- [ ] Visible FAQ exactly matches schema FAQ.
- [ ] No fake rating/review/author data.

### Discovery/internal links

- [ ] Homepage catalogue card appears in correct family.
- [ ] Catalogue demo accurately represents the task.
- [ ] Desktop nav placement is correct.
- [ ] New page has useful related links.
- [ ] Relevant neighbors link back.
- [ ] Tool URL appears once in sitemap.
- [ ] Canonical URL is correct.

### Privacy

- [ ] Tool privacy copy matches actual network behavior.
- [ ] Any global privacy/trust copy affected by the new architecture was audited.
- [ ] Analytics still excludes image/file contents.

### Tests/build

- [ ] `expectedToolRoutes` updated.
- [ ] sitemap expected total recalculated.
- [ ] expected title added.
- [ ] expected application name added.
- [ ] focused state assertion added when relevant.
- [ ] `verify-tool-depth` expectation added.
- [ ] logic tests added for new engine behavior.
- [ ] `pnpm check` passes.
- [ ] `pnpm lint` passes.
- [ ] `pnpm test:logic` passes.
- [ ] production `pnpm build` passes all verification layers.

### Manual QA

- [ ] Upload works.
- [ ] Focused controls/default state work.
- [ ] Actual edit works.
- [ ] Export works.
- [ ] Mobile layout works.
- [ ] Related links work.
- [ ] Existing sibling tool still works.
- [ ] Full editor still works.

### Production

- [ ] Vercel preview/build is READY before merge.
- [ ] Build logs show all verifiers ran.
- [ ] Production route returns 200.
- [ ] Production source has correct metadata/schema.
- [ ] Sitemap includes the new canonical URL.
- [ ] New URL is inspected/requested in GSC when appropriate.

---

## 25. Final instruction to any AI agent implementing a tool

Use this exact operating rule:

> First prove the tool is a distinct, real user job supported by the product. Then implement or configure the runtime behavior. Then add one canonical registry route, intent-specific static content, 4–6 visible/schema-matched FAQs, a truthful catalogue demo, focused internal links, `llms.txt`, and exact regression expectations. Run the complete production build and manually exercise the tool. Do not invent facts, do not create synonym pages, do not add decorative schema, do not weaken tests, and do not preserve local-processing claims if the implementation sends image data remotely.

If any required fact or behavior cannot be verified, **stop and investigate instead of guessing**.
