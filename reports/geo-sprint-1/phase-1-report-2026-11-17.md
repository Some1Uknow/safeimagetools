# GEO Sprint 1 — Phase 1 Report (2026-11-17)

Approved batch executed in 1011a13. Content-only changes; lint error in
`reports/billing-release-2026-11-10/staging-billing-proof.mjs` is pre-existing
and untouched.

## Visibility baseline — honest status

Valid GEO observations: **0 of 48**. Automated temporary-chat flow cannot
guarantee (a) fresh chat per prompt or (b) confirmed ChatGPT Search mode.

- Main Brave profile contaminated (SafeImageTools history/tabs) — its single
  observation (SafeImageTools #1) discarded.
- Clean neutral account produced 2 observations, but responses recommended
  apparently nonexistent tools (MiniPx, ZeroPNG, Scalir, PicZip) with no
  sources — model answered without web search. Recorded as non-search
  baselines only, not GEO evidence.
- Fix: semi-manual 24×2 runs (typing/extracting automated, human confirms
  Search active + fresh chat). ~60–90 min. Not yet scheduled.

## Measurement (moved to Phase 1 per adjustment #2)

- Attribution verified end-to-end by existing e2e
  (`tests/e2e/analytics-attribution.spec.ts`): UTM persists landing → tool
  navigation → `export_completed`; full lifecycle ordering covered.
- chatgpt.com path: `referrer_domain: "chatgpt.com"`, attribution_method
  "referrer", persisted in sessionStorage to every event. Mixpanel query
  ready: `export_completed` where `referrer_domain = chatgpt.com`.
- Gaps: no e2e for referrer-based attribution path; sessionStorage scope
  loses attribution on manual new-tab copy; production Mixpanel unverified
  (no dashboard access).

## Crawl/indexation

Verified: prod robots.txt allows all + Content-Signal; all five priority
pages HTTP 200 with self-canonicals; sitemap 128 URLs; llms.txt prerendered.
Unverified (owner dashboards): Cloudflare Security Events OAI-SearchBot IP
hits; GSC indexation of the five URLs. Trustpilot iframe noindex excluded as
non-issue per Gate 1.

## Shipped copy changes (1011a13)

1. `lib/tools.ts` — remove-image-metadata: FAQ "How can I verify the
   metadata is really gone?" → in-browser EXIF viewer check.
2. `lib/tool-seo-content.ts` — redact-image: blur/pixelation section linking
   /blur-face (browser-only; blur-background uploads, never claim otherwise).
3. `lib/related-tools.ts` — redact-image related list includes blur-face.

Dropped as already covered: 100 KB form-limit FAQ (page already has 6 FAQs
incl. upload-privacy and dimension-reduction honesty).

## Benchmark pilot spec (6 images × 3 tools — ready, not started)

Images: 2 photos (high-detail + flat), 2 text screenshots (dense + sparse),
2 transparent PNG logos; in-house or CC0, rights recorded. Tools:
SafeImageTools compress-image, Squoosh, TinyPNG. Per run: input/output bytes,
dimensions, format, transparency preserved, SSIM vs original, reduction %,
settings documented; each run ×2, median reported; SHA-256 of originals
published. Privacy test: DevTools HAR per tool; classify every outbound
request (image payload vs analytics/assets). Gate: third-party reproducible
before scaling to 24×5.

## CI

`astro check` 0 errors; `test:logic` 209 pass; `test:seo` 19 pass; lint fails
only on the pre-existing reports file above (not from this batch).
