# Founding-sponsor model — $29.00/month, six homepage positions

Date: 2026-11-18 · Branch: `staging` (local only — NOT committed, pushed or deployed)

This revises the 2026-11-13 sitewide sponsorship release (10 positions × $39.99, homepage row + guide sidebar) to the founding-sponsor model.

## Model changes

- **Six public positions at exactly $29.00 USD/month.** Positions 1–6 are the only ones displayed on the homepage and the only ones available for new purchase.
- **Positions 7–10 are hidden and unpurchasable.** The DB keeps positions 1–10 (`sponsor_slots` unchanged, no migration needed) so any existing paid obligations there are preserved; `reserveSlot` now only allocates `position <= 6` and `home-slots`/`public` only expose 1–6.
- **Homepage-only display.** The guide-page `SponsoredUnit` delivery is removed (InfoPage no longer renders it; guides no longer opt in). The `serve` API action remains but has no callers.
- **$29 price contract is enforced, not just displayed.** `SPONSORSHIP_CONTRACT.priceCents` is now `2900`; `validateSponsorProduct` and webhook `reconcileSubscription` both check against it, so checkout fails closed until the Dodo product itself is $29.

## Layout

- The sponsor grid moved from below the catalogue into the upper hero area, right of the category filter pills: LEFT = filter pills, RIGHT = compact 3×2 grid (98×98 cards at 1440px, aligned tops), in the empty upper-right space. H1 and hero description unchanged above both.
- Pills reflow on the left: row 1 = All…Resize, row 2 = Convert / Transform / Privacy (+AI image tools, Documents, Developer, GIF & animation), row 3 = Watermark.
- Mobile (<600px): tool discovery stays first — filter pills, batch-tools link and search bar, then the sponsor grid full-width below (111px cards at 390px, 87px at 320px); no overflow.

## Preserved (unchanged)

- 300×300 creative contract (banner fit/padding/512KB), approved-banner-only rendering, reserved/verifying/free states, impression/click permits, Google Web Risk + Cloudflare URL Scanner v2 screening, fail-closed unknown inventory, `?sponsor=1` deep link, waitlist, admin flows.
- Premium ad-free suppression (client and server side).
- All banner creative/tracking/security behavior — verified by the untouched assertions in the test suites.
- "Sponsored" labeling; no exclusive-impression or traffic guarantees promised anywhere.

## Verification

- `pnpm test:sponsorship` — 62/62 pass (logic + integration against a local test DB; integration now asserts six public positions, six-slot concurrency limit, and that positions 7–10 never appear in the homepage snapshot).
- `pnpm test:e2e:sponsorship` — 56/56 pass against `astro build` output (staging env vars; note `build:fast` deletes `PUBLIC_DEPLOYMENT_ENVIRONMENT`, so the hosted-Dodo-checkout e2e must run against a real build). Mobile banner tests now scroll the grid into view first, matching the approved discovery-before-ads order.
- `pnpm test:seo` — 24/24 pass. `astro check` — 0 new errors. `tests/staging-deploy.test.mjs` — 20/20 pass after the CI smoke was updated to the six-position contract.
- Playwright geometry probe: 3×2 grid, square cards, pills wrap as specified, no overflow, mobile stacking.

### Production promotion (2026-11-18/19, explicitly approved)

- PR #71 (staging → main) merged normally as `9820d0b` after the required "Main PR source branch guard" and production checks passed. Cloudflare production deploy succeeded (CI run 44369168467, deploy job 135031688569). The non-required legacy Vercel preview status failed, as it did identically on PR #70.
- Production Railway Premium API deployed via the authenticated CLI using the same tracked-bundle mechanism as the 2026-11-13 release: bundle from source commit `9820d0b` (sourceTree sha256 `331307090f5e…`), deployment `7bf562b1-1740-432a-8da8-f0d5244553b2`, image digest `sha256:2e302643011c3eeb91522b6b503879ec370f1acc4bf9c5f086575bc99b5f9ec6`. Prior production deployment `b45cac4e…` remains the Railway rollback target.
- Dodo live product re-verified post-merge: `pdt_0NrZXOO3NBUx9t9FdMeaa` = $29.00/month recurring (1 Month), 3-Year period, tax-exclusive, no trial/discount/PPP, zero subscriptions.
- Live verification: `/api/sponsorship/public` → `{available:6, total:6, checkoutEnabled:true}`; POST `home-slots` (browser-equivalent request) → 6 `free` positions (nothing copied from staging); homepage 6×98px squares top-right with original rhythm (batch 428 / search 500 / popular 576 at 1440px); mobile 390/320 order filters → bulk link → search → grid, no overflow; modal `$29.00 USD / month` + `Continue to payment · $29.00/month`, unauthenticated payment gated; /advertise title and price $29; guides render zero sponsored units with zero serve calls.
- Harness limitation (same as the 2026-11-13 release): headless-Chromium API reads are shielded on production, so boxes show the fail-closed "Unavailable" state in screenshots; real inventory compatibility is proven by the direct API reads above. The hosted Dodo checkout page itself requires a signed-in verified account and was not opened; price correctness is enforced fail-closed by `validateSponsorProduct` (2,900¢) at checkout creation.

### Staging release (2026-11-18)

- Commit `165afe7` (founding-sponsor changes) + `9fea869` (CI smoke contract fix) pushed to `staging`. CI run 44362790809: **success** — Staging build and tests 12m23s, Cloudflare staging deployment 1m33s, post-deploy smoke green (first run failed twice on Railway cold-start timeouts and a stale total=10 smoke expectation; both resolved).
- Deployed staging verified live: 6 boxes (1 published staging test campaign + 5 free `+`), grid top-right with original left-column rhythm (batch link y428 / search y500 / Popular y576 at 1440px), heading "6 founding positions · $29.00/month", modal "$29.00 USD / month" + "Continue to payment · $29.00/month", /advertise title "…$29 Founding Sponsorship", guides serve zero sponsored units, mobile 390/320 order filters→link→search→grid with no overflow.
- Staging API `available: 5, total: 6, checkoutEnabled: true`; deployed release source commit verified by CI (`staging_api_release` = `9fea869…`).

## Screenshots

- `sponsor-home-desktop-1440.png` / `sponsor-hero-desktop-1440.png`
- `sponsor-home-mobile-390.png` / `sponsor-hero-mobile-390.png`
- `sponsor-modal-desktop.png`

The API is mocked in these previews (2 sample banners, 1 verifying, 1 reserved, 2 free) — no production data touched.

## Required at cutover (needs explicit approval; not done here)

1. **Dodo product re-priced in place** (2026-11-18, approved by owner, done via dashboard): `pdt_0NrZXOO3NBUx9t9FdMeaa` now charges **$29.00 USD recurring every 1 Month, 3-Year subscription period, tax-exclusive, no trial/discount/PPP** — identical structure to the previous $39.99 configuration. No subscriptions existed at reprice time (Subscribers: none; $0 volume), so no customer was affected, and the product ID is unchanged so no environment/webhook mapping was touched. Backend `validateSponsorProduct` (2,900¢) and webhook reconciliation now match the live product.
2. No DB migration required. Positions 7–10 confirmed unoccupied (production API reported 10 of 10 free; Dodo reported zero sponsorship payments ever) before being hidden from sale and display.

## Changed files

| File | Change |
| --- | --- |
| `lib/sponsorship-contract.ts` | priceCents 3999 → 2900 |
| `api/_lib/sponsorship/policy.ts` | added `PUBLIC_SLOT_COUNT = 6` (DB still 1–10) |
| `api/_lib/sponsorship/store.ts` | reserveSlot + homeSlots limited to positions ≤ 6 |
| `api/_handlers/sponsorship/index.ts` | public inventory: `position<=6`, `total:6` |
| `components/HomeSponsorStrip.tsx` | 6 slots, $29 copy, homepage-only offer/disclosure |
| `components/SponsorCheckoutForm.tsx` | $29.00/month copy |
| `components/Sponsorship.tsx` | "of 6 positions", $29.00 portal copy |
| `src/pages/advertise.astro` | $29 pricing, six founding positions, homepage-only placement + mock |
| `src/components/InfoPage.astro` | removed `sponsorship` prop and `SponsoredUnit` render |
| `src/pages/guides/[slug].astro` | removed sponsorship opt-in |
| `src/components/ToolsDirectory.astro` | sponsor grid moved to top, beside filters |
| `src/styles/sponsorship.css` | 3×2 grid CSS, hero-side layout, mobile stacking |
| `tests/sponsorship/{logic,integration}.test.mjs` | $29 fixtures, six-slot assertions |
| `tests/e2e/sponsorship.spec.ts` | six-slot fixtures/counts, $29 copy, homepage-only guide test |
