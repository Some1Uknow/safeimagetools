# Homepage meta title research — 2026-11-19

Research basis: Ahrefs Free Keyword Generator (Google, US, volume buckets + bucketed KD)
and Google Trends (past 12 months, weekly interest, US + Worldwide). Full seed-by-seed
data below. Volume numbers are Ahrefs bucket floors (e.g. "10,000" means >10K/mo US).

## Shipped homepage title (2026-11-19)

| Element | Value |
| --- | --- |
| Meta title | `Free Online Image Editor – Resize, Compress & Convert` (55 chars, brand dropped to satisfy the repo's 20–65 char title gate; Google shows the site name via the favicon row) |
| H1 | `Free online image editor — resize, compress and convert images` |
| Meta description | `Edit, crop, resize, compress and convert images online. Free tools for JPG, PNG and WebP with no watermarks — most tools run in your browser.` |
| Hero intro | `Edit, crop, resize, compress and convert images online. Free everyday image tools with no watermarks — most run in your browser, keeping your files on your device.` |

Why: "online image editor" = >10K/mo US (Hard KD) and matches the site's existing
positioning; "Resize, Compress & Convert" covers the three highest-demand utility verbs
(image resizer >100K, compress image 10K, convert image to pdf 10K). The old title
keyword "image editor no watermark" measured **<100/mo (9 ideas total)** — dead weight in
the title. "No watermark" now lives in the description/H2 layer where it differentiates
without wasting title demand.

FR/DE translations for all new strings were added in `lib/i18n/messages.ts`.

Hold this title for 4–6 weeks before judging. Compare GSC impressions, CTR, queries,
and rankings vs. the pre-change baseline.

## Runner-up titles (candidates for future tests / other pages)

Data-ranked. Do NOT put these on the homepage while the shipped title is under test.

1. `Image Resizer, Compressor & Converter – Free Online Tools | SafeImageTools`
   Leads with the biggest utility head (image resizer >100K/mo). Best fit: a future
   resize-focused category or landing page, not the homepage.
2. `Free Online Photo Editor – Crop, Resize & Compress | SafeImageTools`
   photo editor >100K/mo — biggest demand pool, but the SERP intent is creative
   (Fotor/Pixlr/Canva) and mismatched to a utility site. Keep as a challenger only.
3. `Compress, Resize & Convert Images Online – Free Image Editor | SafeImageTools`
   Action-first utility intent with editor as support.
4. `Free Image Editor & Converter – Resize, Compress, Crop Online | SafeImageTools`
   Dual-anchor on 10K terms (image editor, image converter).
5. `Image Converter & Editor – Compress, Resize & Crop Images Free | SafeImageTools`
6. `Free Online Image Editor – Resize, Compress & Convert JPG, PNG, WebP`
   Same anchor as shipped but formats appended; the format phrase itself has 0 volume,
   so formats only earn a slot if we want them visible in the SERP snippet.
7. `Online Image Editor & Image Tools – Resize, Compress, Convert Free | SafeImageTools`
   Hybrid; "image tools" is brand phrasing only (entire cluster <100/mo).
8. `Free Photo Editor Online – Resize, Compress & Convert Images | SafeImageTools`
   Captures "free online photo editor" (1K/mo) + photo-editor head demand.
9. `Image Size Reducer, Resizer & Compressor – Free Online | SafeImageTools`
   Niche play: image size reducer 1K/mo with Easy-KD long-tails (in kb).

## Seed keyword data (Ahrefs, Google, US)

| Seed | US volume | KD | Cluster size |
| --- | --- | --- | --- |
| photo editor | >100K | Hard | 41,629 ideas |
| image resizer | >100K | Hard | 2,960 |
| image editor | >10K | Hard | 9,745 |
| online image editor | >10K | Hard | 449 |
| image compressor | >10K | Hard | 1,636 |
| image converter | >10K | Hard | 5,174 |
| compress image | 10K | Hard | 2,443 |
| resize image | 10K | Hard | 8,387 |
| convert image to pdf | 10K | Hard | — |
| crop image | 10K | Hard | 4,578 |
| free photo editor | >10K | Hard | — |
| free image editor | >1K | Hard | 309 |
| free online photo editor | 1K | Hard | 608 |
| free online image editor | 1K | Hard | — |
| image size reducer | 1K | Hard | 320 |
| free online image tools | <100 | N/A | tiny |
| image tools online | <100 | N/A | 12 |
| image tools (head) | >100 | Hard | 626 |
| edit images online | ~100 | Hard | 29 |
| image editor no watermark | <100 | Hard | 9 |
| free image editing tools | <100 | Easy | 21 |
| browser based image editor | <100 | — | tiny |
| compress resize convert image | **0 results — not a real query** | — | — |
| jpg png webp converter | **0 results — not a real query** | — | — |

Easy-KD long-tail opportunities spotted along the way (good blog/tool-page targets):
compress image to 1mb, compress image to 50kb, compress image in kb (Easy),
image size reducer in kb (Easy), discord image compressor (Easy),
adobe resize image / adobe image resizer (Easy — comparison pages),
free image editing tools (Easy).

## Google Trends (12-month weekly averages, relative interest 0–100)

| Comparison | US | Worldwide |
| --- | --- | --- |
| image tools / image editor / photo editor | 38 / 48 / **75** | 30 / 36 / **82** |
| compress / resize / convert image | 16 / 48 / **69** | 37 / **71** / 66 |
| free online image tools / free online image editor | 25 / **43** | 19 / **45** |

Trends CSV exports are in the session temp folder (`trends_*.csv`) if re-analysis is
needed; re-export from trends.google.com with the same term groups otherwise.

## Conclusions

1. "Image tools" is a positioning/brand phrase, not a search phrase (entire cluster
   <100/mo US; loses to "free online image editor" in Trends in both geos). Keep it in
   the tool directory heading, not the homepage title.
2. The editor positioning was right; the wasted words were "without watermark" (<100/mo,
   9 ideas). Differentiators (no watermark, browser-local, free) belong in the description
   and H2s.
3. Real multi-tool demand lives in the utility verbs: resize (10K–100K), compress (10K),
   convert (10K), crop (10K) — the shipped title's tail covers resize/compress/convert.
4. The image-editor SERP is being flooded with AI-editor queries (ai image editor >10K) —
   another reason to anchor on utility intent rather than chasing editor head terms.
5. Tool caveats: Ahrefs free tool gives volume buckets and bucketed KD only, and its
   submissions are flaky behind Cloudflare Turnstile (needed shields off for ahrefs.com).
   The Bing variant of the tool was under maintenance on this date.
