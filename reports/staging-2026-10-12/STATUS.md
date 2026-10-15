# Premium staging — 12 October 2026

**Production remains off. Current-price monthly acceptance passed; current-price yearly payment and signed activation now passed (see the payment repair follow-up).** This report supersedes older prices, preview sizes and worker restart instructions in the October 11 report.

## Verified

- Fresh local Premium regression: **59 passed, 0 failed**, Node 24.21.0, disposable test PostgreSQL only.
- Isolated release build: strict Vercel API TypeScript checks and Astro/lint/logic/SEO/static checks passed. 154 Astro files, 67 routes, 59 canonical routes.
- Main pricing page: inline rounded sliding cadence toggle; $1.99 monthly, $1.67/month billed annually at $19.99, saving 16.3%; direct checkout without a popup. Desktop Chromium and 320px WebKit acceptance passed.
- Billing browser checks passed, including concurrent checkout idempotency and no false paid access.
- Image browser matrix: **27 scenarios passed** across Chromium, Firefox and WebKit; desktop/mobile, free/paid, landscape/portrait, EXIF and 8MP cases. Aspect ratios and original HD dimensions preserved; paid preview objects stored: zero.
- Targeted stale-access regression passed: a server `premium_required` response replaces the stale HD button with the upgrade button and opens the paywall immediately.
- Actual new monthly sandbox purchase: **199 USD cents**, zero US test tax, signed webhook processing and paid access. Provider-driven renewal also settled at **199 USD cents**.
- Accelerated cancellation reached its provider period boundary, then the application removed paid access. A subsequent hosted HD request was denied.
- Hosted Remove Background download decoded as a **1200 × 800 PNG**, matching the source, with a nonconstant alpha channel. Browser preview was **780 × 520**.
- New hosted paid jobs use browser previews and have null preview/source-preview/mask-preview object keys.
- Corrected Premium benefit copy: batch functionality is excluded from this candidate and is no longer advertised as a subscription benefit.

## Findings and recovery

The India sandbox checkout failed with AUTHENTICATION_FAILURE / incomplete bank verification; it did not grant paid access. A new US sandbox checkout completed successfully. The payment-return page now explains incomplete verification and offers retry.

Railway `redeploy` rebuilt an older uploaded source and failed its health check. A fresh upload of the reviewed minimal bundle succeeded. Five already-signed sandbox inbox events rejected by the old price contract were requeued with an exact subscription/error guard, then processed by the corrected worker. No unsigned payment event or entitlement was fabricated.

The UTC daily-budget test assertions used the local database date at the India midnight boundary. Tests now use the same UTC date as the application; the fresh run passed all 59 checks.

## Current staging and safety

Host: https://staging-9923067f7dfca24ecd9572409d69d229.iloveimg.fun

Latest Preview: fast-edit-fully-client-side-image-editor-706ei4qps.vercel.app. The approved host remains public by explicit approval, with noindex, tester-only computation/checkout, Test Mode and signed webhooks. A random hostname is not access control.

Premium worker deployment `7551b4f4-8885-4262-9b8e-f9ea3aeaca9c` was explicitly stopped and verified **REMOVED**. The shared MCP service was not changed. Restart only by uploading the matching minimal bundle with exact project/environment/service identifiers; do not reuse the historical `railway redeploy` command. Keep one replica and the 900-second launcher, then stop after tests.

The user completed the annual sandbox purchase at **$19.99**. Its activation initially failed because cancelled monthly history conflicted with an index. Migration 007 fixed the index; all four signed events processed successfully, and actual Brave showed Premium ready.

The $0.50 staging authorization remains the ceiling. Earlier usage readings are partial and can lag; no final invoice or provider-enforced $0.50 cap is established here.

## Remaining release gates

1. Complete hosted blur HD acceptance under the new yearly plan. The new-price yearly payment and signed grant have now passed.
2. Actual failed-renewal/grace/on-hold, signed provider dispute/replay and full retention deletion acceptance. Older annual purchase/refund evidence used superseded prices; it is historical.
3. Hosted load/cost and queue capacity validation; sparse idle metrics and local benchmarks do not establish production capacity or margins.
4. Production commercial hosting plan/budget, separate database/storage/worker, live Dodo products/key/webhook, production Google OAuth and live canary approval. Production Vercel currently has only public site/analytics variables.
5. Review the isolated release patch and manual checklist before production deployment. No production deployment or real charge was performed.

See [manual launch checklist](../../specs/premium/MANUAL-LAUNCH-CHECKLIST.md), [regression log](premium-regression.log), [image results](image-browser-summary.json), [revoked-access check](revoked-access-browser.log), [pricing browser log](pricing-browser.log) and [billing browser log](billing-browser.log).


## Recovery UX follow-up

Checkout, pricing, account billing, authentication errors and image-tool messages were audited and simplified. Delayed confirmation continues bounded checks; Check again rechecks the same attempt. Network, expired session and missing-checkout states have distinct recovery. No verification caps or access controls were relaxed. Desktop Chromium and 320px WebKit passed delayed/manual confirmation, failed payment, sign-in, missing checkout, network and timeout recovery; image tests passed in-place account recovery and revoked HD access. See [UX audit](../premium-ux-2026-10-12/AUDIT.md).


See [actual payment repair](../billing-repurchase-2026-10-12/STATUS.md) for migration 007 and confirmed browser evidence.
