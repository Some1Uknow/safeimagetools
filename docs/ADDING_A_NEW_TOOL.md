# Add a Tool to SafeImageTools

This is the single operating guide for choosing, building, optimizing, testing, and launching a new public image tool.

The guiding rule is simple:

> Prove the job is real and distinct, make the tool work, then publish one useful canonical page with truthful SEO content and regression coverage.

Do not create an SEO page for behavior the product cannot actually perform. Do not create pages for synonyms, permutations, or keyword volume alone.

## The short version

1. Check `lib/tools.ts` and confirm the route does not already exist.
2. Research the user job: query language, SERPs, competitors, complaints, and Search Console data.
3. Write a short tool brief and pass the distinct-intent, buildability, content, and maintenance gates.
4. Implement or configure the real runtime behavior before setting `indexable: true`.
5. Add the registry route, unique metadata, static intent content, visible FAQs, internal links, and a truthful catalogue demo.
6. Update focused tests and production verifiers.
7. Run the full build, inspect generated HTML, and manually use the tool on desktop and mobile.
8. Launch, inspect the canonical URL, submit/inspect it in Search Console, and let query data guide future children.

## Current product baseline

`lib/tools.ts` is the source of truth for what is already shipped. Do not queue these again:

- Full editor
- Crop and the shipped crop-ratio pages
- Adjustments and the shipped brighten/darken pages
- Filters and the shipped grayscale/invert/sepia pages
- Compression, including target-size compression
- Resize, including exact-size pages
- Rotate and flip
- Photo metadata removal: `/remove-image-metadata` (JPG, PNG and WebP; keeps display orientation and colour profiles by default, with optional profile removal)
- Solid-box image redaction: `/redact-image` (manual selections, flattened PNG download)
- Gemini visible-watermark removal: `/gemini-watermark-remover` (JPG, PNG and WebP inputs; PNG output)
- Batch conversion: `/batch-convert` also accepts HEIC/HEIF via the disposable worker decoder.
- The conversion family: `/convert-image`, `/png-to-jpg`, `/jpg-to-png`, `/jpg-to-webp`, `/png-to-webp`, `/webp-to-jpg`, and `/webp-to-png`

The current missing-tool queue is directional, not a traffic guarantee:

| Candidate | Existing reuse | Effort | Why it may deserve research |
|---|---|---:|---|
| Crop to 3:2 or 2:3 | Existing crop controls | 1/5 | Clear focused ratio intent |
| Text watermark | Existing text/shapes | 2/5 | Strong task intent and reusable editor primitives |
| Blur image | Existing blur adjustment | 2/5 | Focused page on an existing operation |
| Color palette from image | Canvas sampling/clustering | 3/5 | Useful utility with copyable output |
| Annotate screenshot | Existing text, draw, and shapes | 2/5 | Distinct use case when the content is specific |
| Image to Text | OCR engine | 5/5 | High intent, new engine |
| Screenshot to Text | Reused OCR engine | 4/5 after OCR | Child/use case after OCR works |
| AI Alt Text | Vision/caption model | 5/5 | AI intent, with privacy and model costs |

If a capability has been added to the registry, remove it from this queue immediately. The queue must describe missing work, not historical ideas.

## 1. Decide whether the page deserves to exist

### Research the job, not just a keyword

For one candidate category, spend a focused research session on:

1. Competitor tool directories: what jobs do real products expose?
2. Query discovery: Google autocomplete, Keyword Planner, Ahrefs, or another available source.
3. SERPs: what pages rank, what intent do they satisfy, and are weak or generic pages competing?
4. User pain: Reddit, support questions, reviews, and complaints about upload limits or rejected files.
5. Search Console: once the site has impressions, use our actual queries before creating children.

Record the evidence and its date. Do not invent search volume, difficulty, popularity, or “people also ask” data. If a data source is unavailable, say that the estimate is directional.

### Pass the five gates

#### Gate A — real behavior

The action exists now, or this change implements and tests it first.

Reject:

- A “background remover” with no actual segmentation.
- An “upscaler” that only exports at a larger canvas size.
- A format page for a format the browser cannot decode or encode.
- A privacy claim that has not been checked against the network path.

#### Gate B — one distinct intent

Write this sentence:

```text
A user searching for [primary query] wants to [specific job].
```

Then identify the nearest existing page and explain why both deserve separate URLs. A new page must change at least one meaningful thing:

- locked/default control state
- supported input or output format
- output geometry or operation
- actual workflow
- user problem or use case
- factual guidance the parent cannot provide

If the only difference is wording, use one canonical page and redirect or alias the synonym.

#### Gate C — useful content exists

Before coding, outline:

- two or three page-specific sections
- four to six non-redundant FAQs
- one short task-focused upload heading

If this requires filler, the intent is too thin.

#### Gate D — no cannibalization

Example:

```text
/convert-image owns broad image-format conversion.
/webp-to-jpg owns the specific WebP-to-JPG job and its transparency/background behavior.
```

The child must not be rewritten to target the parent query more aggressively than the parent.

#### Gate E — maintainable product fit

Prefer tools that are:

- browser-local where practical
- usable without an account
- immediately useful
- consistent with the existing UI
- backed by a reusable engine
- stable enough to remain accurate next year

Reject combinatorial page spam such as every input × output × platform permutation unless every URL is a genuinely different working product experience.

### Score candidates consistently

Use a 1–10 score for each factor:

| Factor | Weight |
|---|---:|
| Search demand | 25% |
| SEO winnability | 25% |
| Tool intent | 15% |
| Pain/urgency | 10% |
| Build ease | 10% |
| Cluster potential | 10% |
| Maintenance safety | 5% |

```text
Score =
  Demand*0.25
  + Winnability*0.25
  + ToolIntent*0.15
  + Pain*0.10
  + BuildEase*0.10
  + Cluster*0.10
  + Maintenance*0.05
```

For build ease, `10` means almost free and `1` means very hard. A high score does not override Gate A: the tool still has to work.

### Write the tool brief

Keep it to roughly 10–15 lines before touching code:

```text
Tool:
Canonical URL:
Primary intent:
User job:
Nearest existing page:
Why this page is distinct:
Family / operation:
Actual input and output support:
Runtime behavior:
Unique sections:
FAQ topics:
Privacy/network behavior:
Evidence and date:
```

## 2. SEO page strategy

### Use one canonical URL per job

Use a readable kebab-case slug:

```text
^[a-z0-9]+(?:-[a-z0-9]+)*$
```

Preserve published URLs. Do not change a path solely to make it resemble a competitor. Use explicit permanent redirects for a real migration; `ToolDefinition.aliases` does not currently generate routes.

Create a family parent only when it has a real broad intent and enough useful children. A parent must be a useful hub or general tool, not a page whose only purpose is to link to children.

### Build the page as a static SEO shell plus a client workflow

Astro owns:

- route generation
- title, description, canonical, breadcrumbs
- static explanatory copy and visible FAQs
- JSON-LD, sitemap, robots, and internal links

React owns:

- upload and file validation
- editor/converter state
- Canvas interaction
- result preview and download

Keep the result as a client state on the canonical tool URL. Do not create a canonical `/download` URL for an in-memory Blob that cannot survive refresh.

### Page content template

Every indexable task page should contain, in this order:

1. Unique H1 and one-sentence answer.
2. Usable upload/editor workflow above the long copy.
3. What the tool changes.
4. Best use cases.
5. Three to five steps matching the actual UI.
6. Supported input/output formats and limitations.
7. Privacy/network behavior that matches implementation.
8. Two or three genuinely task-specific sections.
9. Four to six visible FAQs.
10. Family breadcrumb, parent link, and only the adjacent links that help the next task.

Do not use word-count targets. Make the page complete enough to answer real questions and no longer.

### Metadata rules

In `lib/tools.ts`:

- `title`: primary job near the beginning; do not include `| SafeImageTools` because the route adds it.
- `description`: unique, factual, and currently 70–170 characters.
- `h1`: one natural page heading aligned with the job.
- `intro`: one short explanation immediately below the H1.
- `cardTitle`: concise product label and structured-data name.
- `cardDescription`: one truthful catalogue sentence.
- `uploadHeading`: a distinct task-focused instruction, not a copy of the H1.

Avoid keyword lists, duplicate brand suffixes, hype, unsupported file claims, and sibling copy with only the format name changed.

### Internal linking

Use a sparse directed graph:

```text
Homepage → /tools catalogue → family parent → focused tasks
focused task → family parent + two or three adjacent tasks + one useful next step
breadcrumb → Home → family → task
footer → stable product/help/legal links and registry-driven tools
```

Do not link every task to every other task. The parent and the content should make the relationship understandable.

### Structured data and machine-readable content

Normal tool pages already generate:

- `BreadcrumbList`
- `WebApplication`

Keep FAQs visible as normal HTML. This site intentionally does not emit `FAQPage` JSON-LD. Never add fake ratings, reviews, authors, duplicate application schema, or schema-only answers.

Useful GEO/AEO comes from direct answers, precise format/size/privacy details, semantic headings, static HTML, and a working tool—not hidden “AI optimized” text or an `llms.txt` shortcut.

### Crawlability and performance

- Prerender validated pages.
- Use self-referencing canonicals and slashless URLs.
- Include only canonical, launch-ready routes in the sitemap.
- Keep result Blob URLs, hashes, filenames, and session IDs out of canonical URLs.
- Keep the editor bundle off the homepage.
- Keep ads out of the active editor and result screen.
- Check LCP, INP, CLS, long tasks, and memory behavior with representative images.

### Search Console feedback loop

After launch, group each family’s queries and watch:

- impressions
- clicks
- CTR
- average position
- upload starts
- successful conversions/exports
- downloads and failures

Only create a new child when actual queries show a distinct job with enough evidence. Do not build a page because a permutation looks easy or because a spreadsheet contains a tiny number.

## 3. Implement the route and runtime

### Know what changes automatically

| File | Responsibility |
|---|---|
| `lib/tools.ts` | Typed registry, route metadata, family, operation, defaults, focus, baseline content |
| `src/pages/[slug].astro` | Generates one static route per indexable registry entry |
| `src/components/ToolPage.astro` | Breadcrumbs, editor island, static content, structured data |
| `lib/tool-seo-content.ts` | Deep sections and public FAQs |
| `src/components/ToolsDirectory.astro` | Homepage catalogue cards and family filters |
| `src/components/ToolDemo.astro` | Truthful catalogue visual for the operation |
| `src/components/ToolStructuredData.astro` | BreadcrumbList and WebApplication JSON-LD |
| `src/pages/sitemap.xml.ts` | Registry-driven sitemap |
| `src/pages/llms.txt.ts` | Registry-driven agent-readable tool list |
| `lib/analytics.ts` | Common tool context and event properties |

Do not create a bespoke page file for a normal registry-backed tool, or manually add a tool URL to the sitemap.

### Registry definition

Use `kind: "parent"` for a broad family page and `kind: "task"` for a focused job. Reuse a correct family and operation.

```ts
{
  slug: "webp-to-jpg",
  kind: "task",
  family: "convert",
  operation: "conversion",
  conversion: { inputFormat: "webp", outputFormat: "jpeg" },
  title: "WebP to JPG Converter - Convert Images Online",
  cardTitle: "WebP to JPG",
  cardDescription: "Convert WebP images to JPG for broad compatibility.",
  description: "...",
  h1: "Convert WebP to JPG online",
  intro: "...",
  uploadHeading: "Choose a WebP to convert to JPG",
  content: {
    whatItDoes: "...",
    bestFor: "...",
    privacy: "...",
    steps: ["...", "...", "..."],
    limitations: ["..."],
    faqs: [{ question: "...", answer: "..." }],
  },
  indexable: true,
}
```

Every definition needs accurate `content`, at least three steps, and a fallback FAQ. The `limitations` array may be empty; keep public copy focused on the task and explain input errors where they occur. Set `indexable: true` only after runtime, content, and tests are ready.

For a family parent, configure `parentSlug` in `toolFamilyDefinitions` only when the parent is useful. The registry validator requires exactly one parent in that family.

### Reuse shared engines

Do not copy a React component for every route. Add configuration to a shared engine:

- JPG/PNG/WebP conversion uses `lib/conversion.ts` and `components/FormatConverter.tsx`.
- Shared crop math powers focused ratio pages.
- Shared adjustment/filter engines power focused edit pages.
- Shared OCR should power image-to-text and screenshot-to-text when implemented.
- Shared segmentation should power background removal, background blur, cutout, and face blur when implemented.

### Conversion-specific rule

Supported conversion formats are currently JPG, PNG, and WebP. A focused child locks `inputFormat` and `outputFormat`; the `/convert-image` parent may expose selectors.

The conversion engine must verify:

- MIME type and extension
- actual browser decoding
- output MIME type and extension
- unchanged pixel dimensions
- quality behavior for JPG/WebP
- background handling when transparent-capable input becomes JPG
- clear failure when the browser silently falls back to another encoder

Do not claim HEIC, GIF, BMP, SVG, RAW, or other formats until decode/encode behavior is implemented and tested.

### Special capability checklists

#### New aspect ratio

Audit all of:

1. `lib/types.ts`
2. crop math and ratio values
3. crop panel options
4. registry validation
5. parent allowed ratios
6. `ToolDemo.astro`
7. crop logic tests
8. focused-state and content verifiers

Never add only a registry string.

#### New adjustment or filter

Verify the type/default, panel UI, preview rendering, export rendering, reset/history behavior, registry validation, analytics, logic tests, route copy, and catalogue demo. Preview and exported output must agree.

#### New input format or decoder

Filename/MIME recognition is not decoding. Test real representative files in supported browsers, handle corrupt/unsupported files, and audit bundle size/privacy if a decoder library or remote service is introduced.

#### New operation or AI/server feature

Do not force it into `crop`, `adjustment`, or `filter`. Extend the operation union, validator, editor/task behavior, demo, analytics, tests, privacy copy, and family architecture as needed. Remote or AI processing requires a full network/privacy review before indexing.

## 4. Write the content

### Registry content versus deep SEO content

Use `lib/tools.ts` for baseline runtime-facing content and `lib/tool-seo-content.ts` for the richer public sections and four-to-six FAQs. The deep content overrides the fallback FAQ set on the rendered page.

Each section must answer a real task-specific question. Good topics include:

- what changes and what does not
- format or ratio trade-offs
- common dimensions
- nearby-tool differences
- output limitations
- privacy and browser behavior

Reject:

- keyword stuffing
- generic “why we are best” claims
- copied sibling paragraphs
- synonym FAQs
- unsupported benchmarks, limits, or platform requirements

FAQ answers must be direct, visible, and consistent with the UI. Do not pad the list to six.

### Privacy and analytics

Current Canvas tools process image bytes locally, but analytics and other non-image requests may still exist. Verify the production network boundary before saying “nothing leaves your device” globally.

If a new tool sends image data, URLs, or derived image information remotely, audit and update all relevant claims in:

- `lib/content.ts`
- `src/components/TrustSignals.astro`
- About and Privacy pages
- footer and `llms.txt`
- registry content and FAQs
- analytics properties

Never send image bytes or image contents in analytics. Add `input_format`/`output_format` or a new event only when existing analytics cannot represent the interaction.

## 5. Update tests and discovery surfaces

Registry-backed tools automatically flow into the homepage catalogue, navigation/footer, sitemap, structured data, and `llms.txt`. Still update the explicit regression contracts.

### `scripts/verify-static-output.mjs`

Add the canonical route to `expectedToolRoutes`, expected title, expected application name, and any focused-state or catalogue-demo expectations. Confirm:

- sitemap URL exists exactly once
- production origin is correct
- canonical path matches
- one H1 exists
- metadata is unique and within length checks
- WebApplication and BreadcrumbList are present
- unsupported FAQPage schema is absent
- catalogue card and footer link exist

### `scripts/verify-tool-depth.mjs`

Add the route’s exact intent headings, factual markers where useful, and the exact four-to-six FAQ questions. This keeps visible content from silently disappearing or becoming generic.

### Logic tests

Add real logic tests whenever behavior changes: geometry, transforms, compression limits, format detection, MIME encoding, transparency, quality, decoder errors, or model behavior. Static HTML tests cannot prove an image operation works.

## 6. Run the complete verification gate

Run from the repository root:

```bash
pnpm install
pnpm check
pnpm lint
pnpm test:logic
PUBLIC_SITE_URL=https://safeimagetools.com pnpm build
```

The production build runs Astro and the static/content/tool-depth/resize verifiers. Standalone `pnpm test:static`, `pnpm test:content`, and `pnpm test:tool-depth` expect `dist/` to already exist.

Inspect generated output, not only source:

- `dist/<slug>.html`
- `dist/sitemap.xml`
- `dist/sitemap.txt`
- `dist/llms.txt`

Check the final title, description, canonical, H1, breadcrumb, WebApplication schema, static sections, visible FAQs, upload heading, sitemap entry, `llms.txt` entry, and absence of legacy `/tools` or old-origin strings.

## 7. Manual and production QA

### Before upload

- H1 and intro match the task.
- Upload CTA and supported-format copy are visible.
- Breadcrumbs and family links are correct.
- Mobile layout is usable.

### After upload

- Correct panel or conversion settings open.
- Defaults and locked values are correct.
- Only intended controls are shown.
- Preview reflects the promised operation.

### Apply/export

- The promised operation actually works.
- Supported PNG/JPG/WebP exports work where claimed.
- Preview and downloaded output agree.
- Dimensions, transparency, quality, and filename are correct.
- Original source is not overwritten.
- Errors are understandable and recoverable.

### Discovery and regression

- Homepage card is in the correct family.
- Catalogue demo is truthful.
- Parent/sibling links work.
- One existing sibling, the family parent, and `/editor` still work.

### Preview and production

1. Confirm the preview deployment is ready.
2. Read build logs and confirm every verifier ran.
3. Fetch/open the actual preview route on desktop and mobile.
4. After production, verify HTTP 200, canonical behavior, sitemap inclusion, robots, metadata, schema, and one successful real workflow.
5. Inspect/request indexing in Search Console when appropriate.

## Definition of done

### Intent and product

- [ ] One clear primary user job.
- [ ] Nearest existing page has a different primary intent.
- [ ] Runtime behavior is real and tested.
- [ ] No unsupported claims or combinatorial page spam.

### Registry and runtime

- [ ] Valid canonical slug, family, kind, and operation.
- [ ] Correct active/default/focused state.
- [ ] Shared engine reused where possible.
- [ ] New family/operation rules pass if applicable.

### SEO and content

- [ ] Unique title, meta description, H1, intro, card copy, and upload heading.
- [ ] Two or three useful intent sections.
- [ ] Four to six useful visible FAQs.
- [ ] Privacy and limitations match the implementation.
- [ ] Parent and adjacent internal links are useful and sparse.
- [ ] No unsupported FAQPage or decorative schema.

### Discovery and technical SEO

- [ ] Catalogue demo is truthful.
- [ ] Breadcrumbs and WebApplication JSON-LD are correct.
- [ ] Sitemap contains the canonical URL once.
- [ ] `llms.txt` contains the canonical URL once.
- [ ] Result/download state is not a canonical URL.

### Tests and launch

- [ ] Static and tool-depth verifier expectations are updated.
- [ ] Logic tests cover changed behavior.
- [ ] `pnpm check` passes.
- [ ] `pnpm lint` passes.
- [ ] `pnpm test:logic` passes.
- [ ] Production build passes all verifiers.
- [ ] Manual desktop/mobile QA is complete.
- [ ] Search Console follow-up is planned.

## The operating loop

```text
discover → cluster intent → inspect SERP → verify pain → score → brief
→ implement → add static SEO content → test → build → manual QA
→ launch → Search Console → expand only when evidence asks
```

If anything cannot be verified, stop and investigate instead of guessing.
