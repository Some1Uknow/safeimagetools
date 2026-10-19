# Production completion plan — 12 October 2026

> Deployment status updated 19 October 2026: Cloudflare serves the website and proxies API requests to the existing Railway production service. Google-only auth is deployed; public checkout is disabled. Use [the current runbook](RUNBOOK.md) for runtime IDs, deployment, flags and rollback. Older launch/resource-provisioning statements below are historical acceptance requirements, not instructions to recreate or reconfigure production. This repair adds no database migration and does not establish live payment acceptance.

Status: **not released to production.** Account/login, Premium billing/Dodo and batch are pre-release development/staging work; production remains the existing image-tools site. This plan is not deployment authorization. Keep checkout and image processing off until the candidate, infrastructure, cost, provider and manual review gates pass and a release decision is made. Complete essential margin/load work before launch; defer only optional optimization until real usage provides evidence. The requested Railway $4 workspace cap was rejected by the provider and remains unset. Current release evidence: reports/premium-cache-2026-10-12/STATUS.md.

## First release stays small

Google-only authentication; Remove Background and Blur Background; $1.99 monthly or $19.99 yearly ($1.67/month, billed annually); 200 successful AI images per billing month. Free single-image reduced previews; original-size Premium downloads; browser-rendered Premium previews. Email/password, SSO, batch entitlements and ads remain outside this launch.

## 1. Close the staging acceptance gaps

1. Inventory Railway workspace usage before spending. Existing authorization is at most $0.50 additional staging usage; do not assume an unused balance. Record the current staging worker as stopped.
2. Build the matching reviewed minimal worker bundle, not the root dirty checkout and not an old Railway redeploy. Target project de0f4398-baa6-4d1a-8d8c-9a36b41fafff, environment d2a83126-3231-4514-b267-e9678b63da27, service 59b697fc-6483-408e-848b-225a6b5b0f60. Preserve the shared MCP service. Use the bounded staging launcher, one replica, and explicit resource limits.
3. Confirm exact API/worker build versions, warmed model health and healthy inbox processing. Do not ask the customer to press Check payment to compensate for a stopped billing consumer.
4. Finish actual Test Mode failed renewal using Dodo's documented renewal-failure card and schedule; observe provider event, local state, paid-through expiry and HD rejection. Test current-price cancellation/full refund, signed duplicate delivery, out-of-order events, and customer portal. Do not create a real charge.
5. Where Dodo cannot produce a genuine sandbox dispute scenario, record that provider limitation and verify a signed delivery if supported plus deterministic policy tests. Never relabel an unsigned CLI fixture as provider acceptance. Close or explicitly decide the exception before launch.
6. Use the paid staging account to process landscape and portrait images in both tools, download original-size PNGs, alter blur locally, and verify no Premium preview objects are created. Verify free multi-select rejects the entire selection and no upload is started.
7. Run bounded hosted concurrency at one and two clients, including an 8 MP input, render variants and cancellation. Measure CPU/RSS, queue wait, completion time, failure rate, object bytes and billed usage. Verify worker restart/lease recovery, cleanup after expiry and retry of a failed deletion. Do not force a long-running benchmark through an exhausted staging ceiling.
8. Stop the staging model worker after the acceptance window. Preserve billing evidence and reconcile queued events through the normal bounded maintenance path. Never grant access by editing rows.

Exit: matching hosted API/worker acceptance recorded; provider cases clearly passed or explicitly unsupported; cost/resource settings backed by measurements; staging usage within the approved ceiling. A stopped worker is not an always-ready staging image service.

## 2. Prepare separate production resources

The public website uses `https://safeimagetools.com` through the existing Cloudflare Worker `safeimagetools`. Keep the existing Vercel project `prj_8GnXMCp6KyFA2lvEbFmGYDNUKLYw` for Premium API functions only if its current routes still target it; verify that mapping before release. Keep Singapore functions only if the production database is also in Singapore.

- Confirm commercial hosting eligibility and the exact Vercel invoice before upgrading. Current production only has PUBLIC_SITE_URL and PUBLIC_MIXPANEL_TOKEN.
- Create a separate production PostgreSQL database/branch with isolated credentials and no staging users/payments. Prefer the existing database provider; select a plan after capacity, backup and restore requirements are checked. A free tier is acceptable only if its verified limits support this release.
- Apply migrations 001–007 after backup; restore the dump into a scratch database and check schema/checksums. Verify TLS, pooling, total connection ceilings and concurrent API/worker capacity. One connection per function instance does not itself bound total connections.
- Create a private production bucket with separate keys, exact production-origin CORS, bounded signed uploads and retention. Verify anonymous reads fail.
- Create one dedicated Premium production worker in the existing Railway project, separate from staging/MCP. One replica, single image-processing concurrency. Start with the smallest resource limit passing measured load and leaving at least 25% memory headroom; do not assume 2 GiB is safe from sparse historical metrics. Use the normal background-service/index.mjs command, not the 900-second launcher. Deploy only the minimal reviewed bundle.
- Keep billing inbox/reconciliation and cleanup running continuously. Configure bounded restart/backoff, heartbeat and queue monitoring; a model crash must not strand paid events. Prove this behavior, fix it if the current parent lifecycle cannot provide it, and avoid adding another service unless necessary.

Exit: production resources health-checked, migrations/restore/capacity verified, model and billing recovery demonstrated, credentials isolated, spend scope documented. Checkout and public processing still off.

## 3. Finish live authentication and Dodo configuration

- Production Google OAuth client, consent-screen status and callback https://safeimagetools.com/api/auth/callback/google. Verify sign-in, cancellation, logout and HTTPS cookies. Email/password and SSO remain disabled.
- Confirm Dodo live merchant approval, payout setup, supported countries and actual fees. Create separate live products: 199/1999 USD cents, quantity one, monthly/yearly frequency and reviewed total term/tax category. Do not reuse Test Mode product IDs.
- Configure live-mode API key, live business/product IDs and separate webhook secret securely. Register the publicly reachable signed production webhook and production return URLs. Never disable signature verification or mix live keys into staging.
- Inventory every required runtime variable against actual configuration validators. Keep PREMIUM_CHECKOUT_ENABLED=false, PREMIUM_IMAGE_PROCESSING_ENABLED=false and AUTH_EMAIL_PASSWORD_ENABLED=false during preparation. Verify server-built prices match live products before enabling any tester.

Exit: secure live configuration complete and reviewed; merchant products/fees verified; no public sales enabled.

## 4. Fund the offer and prove operational controls

- Calculate fixed monthly infrastructure separately from marginal image costs. Railway bills actual CPU/memory/storage/egress, including memory used by a warm idle model. Included Hobby credit is shared with existing services, not free additional capacity.
- Confirm Dodo's merchant-specific percentage/fixed/refund/dispute/payout/FX charges. With a $0.40 fixed fee, monthly fixed payment fees alone consume 20.1% of $1.99; do not promise 80–85% contribution margin. Keep approved prices; report actual expected margin and break-even subscriber count.
- Measure costs at 0%, 25% and 100% use of the 200-image allowance, including retries, three HD variants, retained source/mask and free traffic. Fund the paid allowance before accepting customers; throttle/stop free admissions first. Do not use speculative ads to cover existing paid obligations.
- Set the five IMAGE_* cost/reservation values from conservative measured bounds. Record the units and update procedure. Set image admission budgets and queue/retention limits; these do not cap the entire provider invoice or idle-worker costs.
- Alert on missing heartbeat, webhook age over five minutes, queue age over two minutes, repeated worker crashes, cleanup backlog, and spend thresholds. Verify alerts reach the owner. Preserve seven-day sanitized operational logs.
- Avoid an uninventoried Railway workspace hard stop that could take shared MCP/billing offline. Document the exact scope and consequence of every provider cap. Preserve billing maintenance when pausing expensive image admissions.

Exit: approved monthly budget; funded launch cohort; current fee/cost worksheet; verified alerts and recovery; no unqualified profitability claim.

## 5. Review, restricted production canary, then public release

1. Refresh isolated patch/manifest against production main, scan secrets and exclude unfinished batch/MCP. Run relevant regression/build and review all resulting changes. Keep root index/unrelated work intact.
2. Deployment is already authorized. Deploy the reviewed candidate with sales and public processing off. Smoke-test live Google, signed webhook reachability, database/storage, worker health and private downloads.
3. Enable checkout/image processing only for exact owned tester account IDs. A single explicit live canary purchase verifies amount, currency, cadence, signed event, access grant, portal and original-size downloads. Owner completes any required final payment action. Refund/cancel and verify resulting access policy. Verify both live product configurations; run a second live transaction only if necessary and separately approved.
4. Open public checkout only after all critical acceptance checks pass. Record the admitted cohort, budgets, build/commit and service IDs. Monitor the first operating window; pause new sales/admissions for a billing backlog, resource breach or unexplained access state.
5. Rollback: disable new checkout first, then expensive image admissions when needed; keep billing consumer and management working. Revert to the previous compatible API/worker build without reverting the database or deleting customer contracts.

Exit: successful live canary and refund/cancellation, working continuous billing/image operations, verified controls and final approval to admit public users.

## Owner inputs, bundled once

- Monthly production infrastructure ceiling, including any Vercel upgrade; state whether it includes existing MCP costs. Transaction fees and taxes are reported separately.
- Bounded additional staging-test budget if the remaining $0.50 allowance cannot cover hosted acceptance.
- Provider-account actions that require the owner: merchant/KYC/payout details, live credential entry where required, and final approved live payment.
- Final deployment/public-release approval after the concrete candidate and evidence are reviewed.

No fixed launch time or operating-cost guarantee is claimed before these inputs and measurements. Production readiness means these exit checks have evidence, not just passing local tests.
