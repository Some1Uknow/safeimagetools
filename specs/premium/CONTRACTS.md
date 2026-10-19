# Shared contracts — v1

> Deployment status updated 19 October 2026: Cloudflare serves the website and proxies API requests to the existing Railway production service. Google-only auth is deployed; public checkout is disabled. Use [the current runbook](RUNBOOK.md) for runtime IDs, deployment, flags and rollback. Older launch/resource-provisioning statements below are historical acceptance requirements, not instructions to recreate or reconfigure production. This repair adds no database migration and does not establish live payment acceptance.

## Initial release scope — user decision, 2026-10-10

Initial live release is Google sign-in only (Gmail and other Google accounts). Email/password remains implemented and tested locally, but is disabled server-side and hidden from production UI until a real sender is configured and verified. Company SSO/OIDC and live email delivery are outside the initial release scope.

Use one server-only `AUTH_EMAIL_PASSWORD_ENABLED` flag, false by default. Permit true only in the local test harness or with a configured real production sender. Gate email signup/sign-in, verification/resend, password recovery/reset, email change and set-password routes at the server, not only in the UI. Reject disabled mutations before account/mail work. Allow existing Google sign-in, sessions, sign-out and explicitly authenticated Google linking. Do not mark submitted email addresses verified or enable implicit email-based account merging. Return only safe sign-in capability booleans to the frontend, never credentials. Production UI shows Google alone; remove password/reset links and unsupported email controls while the flag is off. No test sender or captured links in deployed runtime.

Local test matrix must cover both email-enabled flows with test-process capture and Google-only configuration with email routes denied and UI hidden. Initial live acceptance tests require real Google success/cancel/link/session/cookie behavior, not live email delivery. Later enabling email/password requires real delivery/recovery verification before changing the flag.


V1 scope update: Google and local/test email/password only; no company SSO/OIDC or live email delivery requirement for initial release. Production email stays disabled until the generic sender endpoint, API key, and verified site sender are configured. Missing provider configuration does not block sequential local implementation. README defines separate local and release gates.

These are mandatory defaults for all five specifications. Values may be reduced after benchmarking. Raising them requires a recorded cost/reliability decision and rerunning the relevant gate. Server code reads one shared configuration module; do not repeat independent literals in browser/API/worker implementations.

## Service boundaries

Static Astro pages stay on Vercel. Root `api/` handlers implement Better Auth and small JSON operations. Uploaded/downloaded images travel directly between browser and private bucket. One Railway service runs a small parent scheduler and at most one native image child. One PostgreSQL database stores auth, billing and jobs. Do not introduce Redis, a second model worker, GPU service, image CDN transformations, or new hosted queue/cron subscription.

Same-origin browser mutations require the exact configured Origin and authenticated session or valid guest cookie, as appropriate. Reject absent Origin for these browser-only routes; do not reuse the existing helper that permits missing Origin. Better Auth/provider callbacks retain the library state/nonce/issuer/signature checks and required callback methods; do not reject a legitimate OAuth/OIDC callback solely for lacking browser Origin. Webhooks and internal maintenance have distinct signed/server authentication and are exempt from browser Origin rules. Never trust arbitrary forwarded headers to identify a client; use platform-documented trusted headers.

## API envelope

Application-owned billing/image API only: success `{ "data": { ... } }`. Better Auth routes retain the library response/cookie contract; do not wrap or rewrite them. Successful raw webhook acknowledgement remains the provider-required shape. Failure: `{ "error": { "code": "stable_code", "message": "plain user message", "retryAfterSeconds": 60 } }`; omit optional retry field unless meaningful. All account/job JSON responses use `Cache-Control: private, no-store`; CDN must not cache them. Return 400 validation, 401 no session, 403 forbidden, 404 nonexistent OR not-owned job, 409 conflicting/idempotency state, 410 owned expired job, 413 oversize, 429 limit, 503 dependency unavailable. Never return stack/provider messages directly.

For create/submit/render/checkout, require UUID `Idempotency-Key`. Unique operation scope is `(owner_id, operation, idempotency_key)`; repeated identical body returns original operation, different body returns 409. Storing a key in localStorage does not confer access. Webhook dedupe uses provider event ID instead.

## Default operational limits

| Item | Default | Enforcement |
|---|---:|---|
| Vercel API body | 8 KiB JSON; webhook 1 MiB raw | Stream cap before parse |
| PostgreSQL pool per API instance | 1 connection | Lazy shared pool; statement timeout 5s, acquire timeout 3s |
| Worker parent DB pool | 2 connections | No transaction across inference/provider IO |
| Model worker replicas / image concurrency | 1 / 1 | Platform replica setting and child semaphore |
| Replica resources | At most 2 vCPU / 2 GiB | Platform limits; model must pass under them; do not silently raise |
| Native inference/Sharp threads | 1 each | Explicit ONNX/Sharp settings, no nested auto-threading |
| Upload | 10 MiB compressed, 8,000,000 decoded pixels; max edge 8192 | Storage POST policy AND worker decoder |
| Pending jobs per owner | 1 awaiting/queued/processing | Unique/locked admission check |
| Global pending jobs | 20 | DB transaction; refuse more with retry message |
| Global non-expired uploads/jobs | 1,000 | Admission lock/counter; including abandoned and completed |
| Upload permit lifetime | 60s | Signed POST exact key and content-length-range |
| Awaiting-upload lifetime | 10min | Cleanup releases allowance reservation |
| Queued job lifetime | 10min | Terminal fail/release rather than infinite waiting |
| One child job timeout | 90s | Parent kills child; promise timeout alone is insufficient |
| Worker lease / heartbeat | 180s / 30s | Fenced finalize with lease token |
| Image attempts | Maximum 2 total per job | Stored attempt count; deterministic failure no retry |
| Model-child crash circuit breaker | 3 abnormal exits/hour | Pause image claims; parent billing maintenance stays alive |
| Railway whole-service restart policy | On failure, max 3 | No unlimited restart loop |
| Guest and free account attempts | 3/day | Counts attempts, not only successful previews; signing in never refunds guest attempts |
| Paid allowance | 200 successful AI jobs per entitlement month | Reservation at create, consumption once at ready |
| Paid processing attempts | 400 per entitlement month | Counts admissions, including terminal failed jobs; failures restore success allowance but not attempt count |
| Upload API burst | 5 create attempts/minute/owner; 20/minute trusted IP | Bounded counters; IP rate is abuse guard, not identity |
| Blur changes | Unlimited local preview changes; 3 server HD renders/job | Explicit UI/API error after server limit, no infinite variants |
| Download signing | 10/minute/owner, 100/day/job | Signed URL 60s; direct storage delivery |
| Status polling | 3s initially, 10s after 30s; stop after 10min | Pause hidden tab; stop unmounted/terminal |
| Output retention | 24h from initial ready, never extended | Render/checkouts do not reset expiry |
| Output artifacts | ≤128 MiB total/job | Includes input, mask, preview, base/current HD and staging output; stream writes and abort before cap |
| Cleanup batch | 100 DB rows/object operations per 5min | Retry failed deletes; no full-bucket scan per request |
| Logs | Safe IDs and counts; 7-day target retention | No image/model arrays or per-poll verbose logs |
| Staging | Local by default; one temporary service during gates | Stop/delete staging compute and test files after evidence; no permanent model replica |

Counters live in PostgreSQL with atomic increments and expiry; use Better Auth's database-backed rate limiting where supported and one small SQL counter helper for application limits. No in-memory-only production protection. Fixed limits on IP/counter row retention prevent an abuse-driven infinite table.

## Upload/storage policy

Use presigned POST, not an unconstrained PUT URL. Policy fixes the random upload key, permits only 1..10 MiB, expires after 60s, and excludes arbitrary key prefixes/ACL. Bucket CORS permits configured site origins only. Object versioning and multipart uploads are off. Presigned POST is reusable until expiry: do not call it single-use. The worker reads one bounded object snapshot, validates/normalizes it, and writes a new worker-only canonical key before inference. All preview/mask/HD rendering uses that canonical snapshot; never reread the guest-writable upload key later. Store the canonical hash/size. The guest cannot upload to the canonical key. Delete temporary upload keys after their permit expires; a late replay cannot alter an already-generated result. Canonical outputs use fenced attempt keys so an expired worker cannot overwrite the current attempt. This avoids artificial upload delays and an extra server-side copy service.

Guest-upload quota is reserved before issuing any upload permit, and persisted attempt counters are incremented then. No refund for abandoned/malformed upload attempts. A signed user with Premium reserves successful allowance at create and increments attempt counter; terminal failures release only successful allowance. Global spend reservation precedes signed URL issuance. Storage lifecycle expiry is a fallback; normal object deletion also has an explicit retry queue. Never delete the DB key before object deletion is confirmed.

Free previews use 65% of normalized source dimensions, capped at a 900-pixel longest edge. The picker and drop zone reject multiple selected files without replacing the current image. Free jobs store preview and compact mask plus bounded canonical original only for potential HD conversion; full HD is generated on first authorized request. Do not pre-render/store HD for every free visitor. Preview contains no original pixels beyond its resized image. Source uploaded by a guest is not proof of Premium, and possession of the original does not unlock its processed HD.

## Budget semantics

Set one launch configuration with `freeVariableDailyUsd=0.25`, `freeVariableMonthlyUsd=5`, `allImageVariableDailyUsd=2`, `allImageVariableMonthlyUsd=30`. These are deliberate initial restrictive defaults, not a capacity promise. All are checked atomically at admission/render, and earlier limits win. On exhaustion return 429 without upload permit or work; show retry/reset time. Never charge a customer automatically for exceeding allowance. Paid customers still require a measured capacity forecast that demonstrates these caps can deliver sold allowances; gate 5 cannot launch if expected subscribed usage exceeds configured budget/capacity.

Before enabling server work, benchmark the worst allowed image, cold start and two attempts. Configure a conservative upper reservation per job and per HD render in integer USD micro-units; no unbenchmarked guessed $0.001 in enforcement. Successful and failed work consume financial budget; a refunded user allowance never refunds CPU already spent. Reserve worst-case remaining exposure for admitted work; settling returns only demonstrably unused reservation. A crash/unknown measurement settles the full reservation. Configuration changes never retroactively release uncertain spend.

Application estimated budgets are not platform invoice caps. They omit some abusive API/network activity and billing lag. Also configure supported provider spend/resource controls and record their actual scope. A hard Railway workspace limit can stop the MCP/database too; never apply it to an existing shared workspace without documenting every affected service. A Vercel project pause can stop static pages, sign-in and billing recovery. First pause expensive admission at 80% application budget; platform emergency pause is a last resort with its availability tradeoff stated.

Before deploy, list existing + new fixed costs, including commercially appropriate Vercel plan, DB, resident model memory, backups, staging, email, storage, Dodo fees on taxed checkout amounts, payout/FX costs and other projects sharing a bill. Record gross and incremental costs separately. Initial total dedicated website infrastructure target is ≤$75/month excluding payment fees, with provider overage settings recorded; this is a review threshold, not a guarantee. Missing acceptable limits or higher fixed cost is a release blocker pending explicit cost decision. Do not claim 80–85% margin at low subscriber count.

## Scheduler

Introduce `background-service/` in spec 2. Parent loop has indexed due-work queries: billing inbox every 15s, maximum 10 events/tick; expired subscription reconciliation once/hour, maximum 50/hour, pending checkout verification only as requested; full active-subscription sweep staggered over 24h rather than simultaneous. Make budgets configurable and queue backlog visible. On DB error back off 15/30/60s; no hot retry loop. Billing tasks have priority over image claims. Image queue polls every 5s when active/backlog, 30s while empty. Do not claim sleeping savings: persistent polling prevents reliable autosleep and the service/database incur an idle bill. Allowance periods are created lazily in admission/status transactions, not per-account cron tasks.

## Test command contract

Each spec adds `test:premium:NN` for its deterministic node/integration tests and `test:e2e:premium:NN` for its API-runtime Playwright subset. Integration tests need `TEST_DATABASE_URL`; abort if it equals live/staging DB or has no explicit test marker. `dev:premium` starts the real API/static harness; `dev:premium:worker` starts the one worker when required. `db:migrate` applies checked SQL. Scripts are to be implemented, not currently available. Use `PUBLIC_SITE_URL=https://safeimagetools.com pnpm build` for existing production checks. Evidence includes exact command, exit code and provider/manual results. No passing mock substitutes for a required real payment or IdP check.

## Parent availability and row retention

Add singleton `service_health` row in spec 2, updated every30s by a non-overlapping timer: parent heartbeat, image_ready (false before spec3), image_circuit_open and safe version. Image create/render in spec3 fails503 before financial/storage reservation if heartbeat older than90s, child not ready or circuit open. Parent async provider calls cannot block this timer; no native CPU in parent. Cleanup/billing maintenance runs independently of paused image child. Do not queue new paid images against a worker known to be offline.

Bound maintenance tick by at most10 due events and10s of started work; finish the currently bounded provider call, then yield. Do not start overlapping interval ticks. Indexed retention batches delete expired rate counters after48h, completed checkout attempts after30days, image operation/idempotency metadata after7days (late retry gets expired/not_found, never restarts old work), and compact job manifests after objects are confirmed deleted plus7days. Retain financial aggregate counters and billing period audit as required; prune expired operational rows without deleting financial ownership/history.

Account state is read from DB, not static render/cache. Any pending checkout/access stale verification is bounded by shared reconciliation limits. Under API/DB attack, financial admission guards cannot prevent every provider request charge: require provider/firewall controls where available and document the remaining exposure. No spec may claim an absolute invoice ceiling.


## Browser previews for Premium — 2026-10-11

New jobs admitted against paid allowance store the canonical photo and full subject mask, but no preview/source-preview/mask-preview objects. The download endpoint checks current verified Premium ownership before signing those full-size inputs. The browser reuses the selected photo and fetches only the mask on the initial run; restored jobs fetch the canonical source too. Both inputs are reduced to preview dimensions before compositing; blur changes remain local. HD remains an authorized on-demand server render with the existing deduplication, three-variant limit, expiry, budget and quota rules. Free jobs and existing stored previews remain compatible. Apply migration `006-browser-premium-previews.sql` before deploying API/worker code. Full masks must never be signed to free accounts; revoked Premium access returns 403 on re-fetch.

## Cost follow-up after first paying customer

Trigger: the first successful **live**, settled subscription payment (sandbox payments do not trigger this work). Begin backend optimization and ad monetization for free users. Measure resident worker RAM, processing/HD CPU, object bytes and requests, API/database costs, failed jobs, free-user traffic, payment fees and actual usage per customer. Prioritize fewer redundant transfers/renders and lower idle costs, while preserving output quality and existing spend/admission limits.

Add ads to the free experience after selecting the network and meeting its requirements. Keep upload/edit/download controls clear, reserve ad space to prevent layout shifts, and measure completion rate and mobile performance before expanding placements. Premium remains ad-free. Advertising revenue is not assumed until measured; one customer is the start of optimization, not proof of profitability. Recalculate contribution margin and allocated infrastructure costs using observed bills before changing pricing or quotas. The owner subsequently approved $1.99/month and $19.99/year. These prices require a new contribution-margin and capacity decision before production checkout is enabled.


## Recurring term correction — 2026-10-11

Dodo `payment_frequency_*` controls how often a customer is charged; `subscription_period_*` controls the total contract lifetime. The previous one-month/one-year term prevented renewal. Both Premium products must have `subscription_period_count=10` and `subscription_period_interval=Year`, separate from one Month / one Year payment frequency. `PREMIUM_SUBSCRIPTION_TERM` is the shared validation contract. Prices, monthly usage allowance, cancellation and paid-period verification are unchanged. The total ten-year term never grants ten years of paid access: only a confirmed settled billing period does. Schedule a term-extension review before year nine; Dodo stops renewals at the term end. Production products must use these corrected fields. Historical staging subscriptions do not automatically change when a product is edited.

Source: [Dodo subscription pricing fields](https://docs.dodopayments.com/features/subscription#pricing).


## Recurring term correction — 2026-10-11

Dodo `payment_frequency_*` controls how often a customer is charged; `subscription_period_*` controls the total contract lifetime. The previous one-month/one-year term prevented renewal. Both Premium products must have `subscription_period_count=10` and `subscription_period_interval=Year`, separate from one Month / one Year payment frequency. `PREMIUM_SUBSCRIPTION_TERM` is the shared validation contract. Prices, monthly usage allowance, cancellation and paid-period verification are unchanged. The total ten-year term never grants ten years of paid access: only a confirmed settled billing period does. Schedule a term-extension review before year nine; Dodo stops renewals at the term end. Production products must use these corrected fields. Historical staging subscriptions do not automatically change when a product is edited.

Source: [Dodo subscription pricing fields](https://docs.dodopayments.com/features/subscription#pricing).
