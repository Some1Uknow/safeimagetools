# Shared billing cache and final staging review — 12 October 2026

## Delivered and deployed to Preview

Final deployment: `fast-edit-fully-client-side-image-editor-kdnfz7972.vercel.app`.
Approved host: https://staging-9923067f7dfca24ecd9572409d69d229.iloveimg.fun.
Production is unchanged; root changes remain uncommitted.

- One shared, user-scoped billing display store serves navigation, pricing, account and image tools. Concurrent requests deduplicate. Fresh display TTL is 30 seconds; optional same-tab snapshots expire after five minutes. Foreign, malformed and future-dated snapshots are rejected. Signed-out visits clear saved billing data.
- Unknown identity renders a stable account icon/loading state. Pricing does not show sign-in instructions or a purchase button until identity is known.
- Subscribers see their plan, renewal/cancellation date, remaining allowance, Manage subscription and Continue editing. They do not see new-purchase controls. Blocked contracts direct users to billing settings.
- Failed refresh retains the existing paid display with retry; it does not turn the account into a free customer. Server authorization remains authoritative for every paid operation. Private API responses remain no-store.
- Successful checkout, HD/download completion and account changes invalidate/refetch display state. Logout broadcasts across tabs; focus/pageshow refresh revalidates stale data.
- Subscription selection prioritizes the current live contract over old cancelled history. Migration 007 and its regression are included.
- Vercel functions now use Singapore (`sin1`), matching the staging PostgreSQL region. See https://vercel.com/docs/functions/configuring-functions/region. Production must use a database in the selected region or update this setting before launch.

## Verification

- Fresh disposable PostgreSQL run: 50 Premium spec checks passed, zero failures, including migration 007 applied/unchanged checks.
- Final build passed: 55 logic tests, 12 SEO tests, strict API compilation and static verification.
- Chromium desktop, Firefox 390px and WebKit 320px: delayed identity/billing, one shared request, paid pricing, fresh reload without a second billing fetch, failed stale refresh preserving paid UI, retry, account isolation, malformed snapshots, logout clearing storage and viewport fit passed.
- Actual revoked subscription with previously cached paid status restores the upgrade UI; failed billing checks recover without another upload and keep preview available.
- 27 image cases across Chromium/Firefox/WebKit passed, including free/paid, landscape/portrait, EXIF, large images, original-size downloads and zero stored Premium preview files.
- Billing UX in desktop Chromium/mobile WebKit passed delayed confirmation, network failures, retry, sign-in, invalid checkout, declined checkout and timeout recovery.
- Impeccable static detector returned no findings (`[]`); desktop/mobile screenshots were manually inspected. This is not a conversion score or a complete accessibility certification.
- Actual owned staging account showed Premium yearly, renewal October 12, 2027, and Manage subscription after deployment.

## Measured latency

Single sequential unauthenticated session samples from this machine, not signed-in p95/load measurements:

| Configuration | TTFB |
| --- | --- |
| Previous Washington function, Singapore DB — warm | 2.282s |
| Singapore — first request after deployment | 1.968s |
| Singapore — subsequent warm request | 0.297s |

Response headers confirmed `bom1::sin1`; private/no-store remained intact. The warm sample improved about 87%. Cold start remains visible through a neutral loading state. Public pricing HTML previously measured 0.534s. Authenticated billing latency and sustained hosted load remain release evidence gaps.

## Remaining production gates

1. Production Vercel currently has only PUBLIC_SITE_URL and PUBLIC_MIXPANEL_TOKEN. Configure the live auth/database/Dodo/storage/worker values separately; never reuse staging credentials.
2. Approve production infrastructure budget and commercial hosting plan; the existing $0.50 staging limit is not a production budget. Validate actual Dodo fees and costs at $1.99/$19.99; margins are not proven.
3. Production Google client/consent and HTTPS callback, separate production database with verified TLS/pooling/backups/restore, private bucket and a continuously running bounded worker/maintenance schedule.
4. Dodo live onboarding/products/signed webhook; actual failed renewal/grace/on-hold, dispute/replay and remaining provider acceptance. Existing real Test Mode monthly/yearly payments and successful renewal are recorded in prior evidence; local mocks do not replace remaining provider scenarios.
5. Hosted image/load/cost/retention/recovery acceptance. Staging worker remains stopped: latest Railway deployment 7551b4f4-8885-4262-9b8e-f9ea3aeaca9c is REMOVED. Do not describe new hosted image processing as running. Historical sparse metrics are not invoice/capacity proof.
6. Final review/deployment approval and an explicitly approved live canary purchase/refund. Production checkout remains off.

Full operator/manual steps are in specs/premium/MANUAL-LAUNCH-CHECKLIST.md. The isolated patch excludes unfinished batch/MCP work and secrets. No new paid resources or live charges were made in this pass.
