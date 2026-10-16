# AI portrait tools: keyword and intent research

Research date: 2026-10-07
Market: United States
Sources: Ahrefs Free Keyword Generator (Google, Phrase match and Questions), Google Trends (Web Search, past five years), and the connected iLoveIMG Search Console property.

## Recommendation

Ship two distinct portrait-photo tools, but give them different SEO weight:

1. **`/background-remover`** is the primary acquisition page. Ahrefs shows broad demand for “background remover” and “remove background from image.” The model being shipped is portrait matting, so the page names the broad task while clearly limiting the product promise to portraits of people.
2. **`/blur-background`** is a supporting, narrower page for blurring the background behind a person in a still photo. The broad phrase “blur background” includes video-call settings and phone camera instructions. The page explicitly identifies that distinction and serves the “photo already taken” job.

Do not create child pages for “free,” “online,” “AI,” “photo,” “selfie,” “iPhone,” “Canva,” “Photoshop,” “PNG,” “no signup,” or minor word-order variants. Those are modifiers or different software workflows, not separate iLoveIMG operations.

## Method and limits

- Ahrefs was set to **United States** and **Google**. For each seed, I reviewed the Phrase match and Questions report. Ahrefs displays only its first 20 suggestions for larger reports; the report total is recorded below. The photo-background online seed has only eight phrase suggestions and 17 question suggestions, so all of those rows were visible.
- Ahrefs volumes are displayed as threshold buckets such as `>10,000`, `>1,000`, `>100`, and `<100`, not exact monthly counts. KD is shown as Easy, Medium, Hard, or N/A. These are third-party estimates, not guaranteed search volume or ranking difficulty.
- Google Trends was set to **United States → Web Search → Past 5 years**. Trends uses a normalized 0–100 relative-interest scale; it is not absolute monthly search volume. Its values should be compared only within the same chart.
- The Search Console property `sc-domain:iloveimg.fun` had 160 queries during 2026-07-09 to 2026-10-07. There was no meaningful non-brand baseline for these new intents; `remove background iloveimg` had two impressions. The site does not yet have enough query data to split these into more pages.

## Ahrefs query overview

| Tool intent | Seed | Report | Suggestions | Read |
|---|---|---:|---:|---|
| Remove background | `remove background from image` | Phrase match | 1,144 | Strong task language; free/online/AI/device/software modifiers |
| Remove background | `remove background from image` | Questions | 531 | Generic how-to leads; white backgrounds, product photos, and desktop software follow |
| Remove background | `background remover` | Phrase match | 9,279 | Strongest head term; broad free, image, AI, photo, online, PNG, transparent variants |
| Remove background | `background remover` | Questions | 142 | Best/free/accuracy, GIF, selfie, app, and Canva/Google Slides questions |
| Blur a photo background | `blur background` | Phrase match | 7,552 | Mixed intent: meeting backgrounds, phone camera features, and still photos |
| Blur a photo background | `blur background` | Questions | 3,849 | Zoom/Teams and iPhone dominate the broad question set; still-photo questions are mixed in |
| Blur a photo background | `blur background photo online` | Phrase match | 8 | All listed variants are `<100`; online/free/tool/editor/no-signup modifiers |
| Blur a photo background | `blur background photo online` | Questions | 17 | All listed variants are `<100`; how-to, online, free, and tool/editor wording |

## Phrase-match findings

### Remove background

For `remove background from image`, Ahrefs displayed:

- `remove background from image` — `>10,000`, KD Easy.
- `remove background from image free` — `>10,000`, KD Hard.
- `remove background from image online` and `remove background from image online free` — each `>1,000`, KD Hard.
- `free remove background from image` — `>1,000`, KD Easy.
- `remove background from image iphone` — `>1,000`, KD Easy.
- `remove background from image photoshop` — `>1,000`, KD Medium.
- `remove background from image ai tools` — `>1,000`; `ai remove background from image` — `>100`.
- Google Slides, Canva, PowerPoint, Adobe, and other software variants also appear, mostly at `>100` in the visible list.

For `background remover`, the first 20 of 9,279 included:

- `background remover` — `>1M`, KD Hard.
- `free background remover`, `image background remover`, and `ai background remover` — each `>10,000` in the visible results.
- Photo, online, free, PNG, and transparent-background variants appear in the `>1,000` band.

**Decision:** use “background remover” as the head phrase and include “remove background from an image” as the task-language variant in the visible copy. State “portrait photos” in the title, intro, and limits. The model does not justify promising general product, logo, pet, or arbitrary-object extraction.

### Blur photo background

For `blur background`, the first 20 of 7,552 were mixed. Among the visible higher-volume results:

- `blur background` — `>1,000`, KD Hard.
- `blur background of photo` — `>1,000`, KD Hard.
- Zoom, Teams, and iPhone variants — several at `>1,000`.
- Photo-specific how-to variants, including an already-taken photo, appeared in the `>100` band.

The tighter `blur background photo online` query produced eight phrase suggestions, all `<100`: `blur background photo online`, `blur background photo online free`, “how to blur background photo online free,” online editor/tool variants, and “free no signup” variants.

**Decision:** use the natural task phrase “blur a photo background” in the page title, H1, and explanation. Do not optimize the page around Zoom, Teams, webcam, or phone-camera settings; those searches describe a different product job.

## Question findings and page answers

### Remove-background questions

From the `remove background from image` Questions report (531 suggestions), the strongest visible question was `how to remove background from image` (`>10,000`, KD Hard). `how to remove white background from image` was `>1,000`, KD Easy. Generic rephrasings and “online free” variants were mainly `>100`; “how to remove background from product image” and Slides/PowerPoint/Photoshop how-to terms were also visible at `>100`. Text-removal questions appeared below `100` and are a different task.

The `background remover` Questions report (142 suggestions) included “best background remover for GIFs,” “best background remover for free,” and “most accurate background remover” above `100` in the visible list. Selfie, app, AI, Google Slides, and Canva questions mostly appeared below `100`.

The implemented page answers the supported questions directly:

- How to remove a portrait background and keep transparency: upload, process locally, preview, download PNG.
- Whether a white background, product, logo, pet, or GIF can be removed: disclose the portrait-only and static-image limits.
- Whether it is free and whether the photo is uploaded: answer from the shipped product and local execution path.
- Whether hair edges are perfect: no guarantee; explain common edge cases and ask users to review the preview.

### Blur-background questions

The broad `blur background` Questions report (3,849 suggestions) is heavily mixed with Zoom, Teams, and iPhone help. Still-photo language includes “how to blur the background of a picture” (`>1,000`), photo/picture how-to variants (`>100`), and “how to blur background of photo already taken” (`>100`). The narrower `blur background photo online` Questions report had 17 suggestions, all below `100`, covering “how to blur background in photo online free,” “how to blur photo background online,” editor/tool, and word-order variants.

The implemented page addresses the still-photo intent:

- How to blur a photo already taken: choose a still portrait, create the local person mask, adjust strength, download PNG.
- Whether blur strength can be adjusted: explain the live strength slider.
- Whether it edits a Zoom/Teams background or video: no; it edits one still image.
- Whether a product or pet can be kept in focus: explain the people/portrait model limitation.
- Privacy and output formats: describe browser processing, model download, accepted JPG/PNG/WebP files, and PNG output.

## Google Trends

Same-chart comparison, US Web Search, past five years, averages shown by Google Trends:

| Search term | Average relative interest |
|---|---:|
| `background remover` | 61 |
| `remove background from image` | 10 |
| `ai background remover` | 2 |
| `blur photo background` | 2 |
| `blur background photo` | 2 |

This reinforces the Ahrefs direction: removal is the demand-led tool page; portrait background blur is a smaller supporting intent. The trend chart shows a short spike in `remove background from image` around February 2026, rather than a stable step-change. The score 61 vs 10 is relative interest in this same comparison, not a claim that the first query gets 6.1× as many monthly searches.

## SEO and GEO implementation choices

- Each operation has one canonical route and one distinct tool action. The remover produces a transparent PNG; blur keeps the person visible and adjusts the surrounding image. No synonym-only child URLs.
- Page titles, descriptions, headings, how-to steps, limitations, and questions are rendered as server-visible HTML around the working tool.
- The pages are cross-linked and appear in the catalogue, sitemap, site footer, and `llms.txt` from the same tool registry.
- Existing `WebApplication` and breadcrumb structured data describe the actual page. No `FAQPage` markup was added.
- Page copy names the model scope and the 2,560 px output edge. It does not say “best,” “most accurate,” object/product cutout, video support, or guaranteed-perfect hair edges.
- Google’s official AI-search guidance says ordinary technical SEO and unique, useful content remain foundational; it does not call for special AI markup or extra pages for every query wording. `llms.txt` can remain for non-Google systems, but Google says it is not needed for Google Search AI visibility.
- Revisit page expansion only after Search Console shows impressions and clicks for distinct intents, or users report a real new job the current controls cannot serve.

## Sources

- [Ahrefs: remove background from image](https://ahrefs.com/keyword-generator/?country=us&input=remove%20background%20from%20image), [background remover](https://ahrefs.com/keyword-generator/?country=us&input=background%20remover), and [blur background](https://ahrefs.com/keyword-generator/?country=us&input=blur%20background) — US Phrase match and Questions reports. The tighter [blur background photo online](https://ahrefs.com/keyword-generator/?country=us&input=blur%20background%20photo%20online) query is included for the still-photo intent.
- [Google Trends comparison](https://trends.google.com/trends/explore?date=today%205-y&geo=US&q=remove%20background%20from%20image,background%20remover,ai%20background%20remover,blur%20photo%20background,blur%20background%20photo) — US Web Search, past five years.
- [Google Trends: understand the data](https://support.google.com/trends/answer/4365533?hl=en) — normalized relative-interest scale and data caveats.
- [Google’s guide to optimizing for generative AI features in Search](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide?version=published) — useful content, crawlability, and GEO/LLMS misconceptions.
- [Transformers.js background-removal pipeline](https://huggingface.co/docs/transformers.js/api/pipelines) and [pinned Xenova/modnet model revision](https://huggingface.co/Xenova/modnet/tree/a9f454a8880c05c2547365f9dd2d8d69c2ef755f).
