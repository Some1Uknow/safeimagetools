# Production readiness plan — 11 October 2026

> Deployment status updated 19 October 2026: Cloudflare serves the website and proxies API requests to the existing Railway production service. Google-only auth is deployed; public checkout is disabled. Use [the current runbook](RUNBOOK.md) for runtime IDs, deployment, flags and rollback. Older launch/resource-provisioning statements below are historical acceptance requirements, not instructions to recreate or reconfigure production. This repair adds no database migration and does not establish live payment acceptance.

## Scope and current status

The first release is Google-only Premium for Remove Background and Blur Background. Approved prices are $1.99 monthly and $19.99 yearly, with the existing 200 successful-job monthly allowance. Yearly displays $1.67 per month, billed annually at $19.99. Recheck payment fees and compute costs at these prices before launch; earlier margin estimates are superseded. Email/password, SSO and ads are not activated. Core provider staging acceptance passed before the browser-preview update. That update passes locally but must be deployed and accepted in staging. The staging worker is stopped. Production billing/processing remains off.

The SEO/editor release is independent: no Premium API, account controls, image-worker dependencies, AI routes or batch changes. Do not promote the dirty experiment branch wholesale. Each phase below has a completion gate; proceed sequentially and record safe evidence. No date-based claims of readiness.

## 1. Rebase and review the remaining implementation

Start a clean branch from the released main commit. Inventory remaining diff against the experiment branch, including committed branch divergence; separate Premium, batch, MCP and local artifacts. Port Premium as a dependency-complete change: API router/auth/billing/images, UI, shared settings, worker, migrations, dependencies and Vercel packaging. Reconcile shared navigation, tools/content and editor files with the released versions; never overwrite release changes with stale copies. Exclude test credentials, debug endpoints, stores, raw signed URLs and unnecessary browser model assets. Review model license/distribution and pin native runtime/model files. Resolve Better Auth/S3 Vercel build diagnostics rather than accepting a successful bundle as a clean build.

Gate: clean install from the release lockfile, check/lint/logic/SEO/Premium suites and actual Vercel Preview build pass; staged diff has no secrets or unrelated batch/MCP changes. Record commit and package/model versions. Do not turn on sales.

## 2. Accept the latest preview policy in staging

Use the approved random staging host, Dodo Test Mode and exact verified tester allowlist. Confirm noindex, staging-only credentials and private bucket origins. Back up the staging database; apply migration 006 after verifying 001–005 checksums. Deploy API/UI and matching worker version. Restart only the bounded staging worker for the test window, within the existing $0.50 additional staging authorization; do not infer this is a production budget.

Test both tools: free multi-select and multi-drop reject before upload; replacing with one file succeeds; free preview uses 65%/900px and correct aspect ratio; paid initial browser preview reuses the original and fetches mask once; reload restores source/mask; slider does not trigger another model run; paid jobs have no preview objects; HD retains normalized original dimensions and selected blur strength. Verify portrait, landscape, EXIF rotation, transparency and 8 MP mobile inputs. Recheck cross-account isolation and revoked paid access. Verify Google and checkout return flow after deployment.

Gate: actual signed private-storage/browser acceptance with downloads decoded for dimensions/alpha; no crash, overflow or unhandled error; API and worker versions agree. Stop staging compute afterward and record usage. Existing local 27-case matrix is supplementary, not this gate.

## 3. Close billing and recovery scenarios

Using supported sandbox actions and approved tester accounts, exercise failed payment, success, scheduled cancellation, monthly and annual allowance rollover, renewal, refund and dispute. Trigger provider-driven replay/delay, stop/restart the parent and demonstrate durable webhook recovery. Ensure settled payments alone grant access, annual subscriptions replenish monthly rather than granting 2,400 immediately, and refund/dispute denial is not undone by reconciliation. Portal restore/fresh-device state must agree with provider. No duplicate simultaneous subscriptions for one account.

Exercise expired images and failed delete retries against the real bucket; preserve known-object manifest cleanup without unbounded listing. Disable checkout and image admission separately; verify existing account/portal/ready downloads remain usable while dependencies are healthy. Test DB backup restore in a scratch DB and compatible code rollback; never overwrite live purchase state to roll back code.

Gate: event IDs, states, allowance counts, cleanup outcome and recovery/restore timings recorded without raw payloads/secrets. Unsupported sandbox scenarios are explicitly outstanding; local mocks cannot be described as provider acceptance.

## 4. Decide production infrastructure and funded launch capacity

Inspect current provider accounts and eligibility before configuration. Confirm commercial Vercel plan, one production parent/worker replica, database provider/region/TLS/pooling ceiling, private bucket/origins/retention, backups, logs and cost owners. Staging defaults/one-hour shutdown must not accidentally become production settings. Keep MCP outside worker deployment targets and cost-stop scope.

Benchmark intended production limits with warmed and cold model, 8 MP inputs, HD, retries and concurrent demand. Record p50/p95 job latency, peak RSS/CPU, DB connections, idle worker cost, object bytes/egress and provider billing calls. Calculate fixed cost plus realistic and full advertised-allowance scenarios, payment fees and taxes/FX/payout exclusions. Set five IMAGE_*_USD_MICRO_* rates from actual provider rates and conservative reservations. Fund sold allowances; restrict admitted subscriber count if one worker/budget cannot deliver them. Application budgets are admission controls, not guaranteed provider invoice caps. Do not add autoscaling or extra always-on services to hide a capacity failure.

Gate: updated cost decision identifies limits, queue capacity, fixed/monthly exposure, funded paid allowance, free budget, cap scopes and owner. Production spending authorization is a separate decision; the staging $0.50 ceiling does not authorize production infrastructure.

## 5. Install production configuration with features off

Use production-only secrets in provider managers: Better Auth origin/secret, registered production Google callback, TLS database connection, Dodo live key/product IDs/webhook secret, private bucket credentials and cost/budget values. Do not copy sandbox products/events/accounts or staging allowlists. Confirm canonical safeimagetools.com origin, Secure/HttpOnly cookies, callback state, private/no-store session endpoints and narrow CORS. Keep AUTH_EMAIL_PASSWORD_ENABLED=false; no test mail capture/provider. Keep PREMIUM_CHECKOUT_ENABLED=false and PREMIUM_IMAGE_PROCESSING_ENABLED=false; no wildcard checkout allowlist.

Back up and migrate production before deploying API/worker. Deploy to explicitly selected service/environment. Verify readiness, model pin, one replica, signed webhook endpoint, scheduled bounded inbox/reconciliation/cleanup and absence of public test routes. Check model starts without repeated downloads. Validate Vercel packaging includes shared preview settings.

Gate: exact environment inventory, migration checksums, build version, health and backup evidence recorded; no secret values. Successful deploy alone is not permission to enable public sales.

## 6. Controlled production acceptance and public launch

Enable only approved verified purchasers first with a funded budget. Separately authorize real monthly and annual charges/accounts before executing them; sandbox authorization is not live-charge authorization. Check amount/tax/renewal text, one settled entitlement, monthly quota, Google HTTPS/fresh-device access, real output/HD, portal cancellation and paid-through access. Repeat flag containment and browser/mobile smoke. Keep general checkout closed for any critical failure. Turn on public checkout only when Spec 5 L01–L12 evidence and cost/capacity decisions pass.

Gate: signed-off release record, authorized live payment/event IDs, no duplicate grants, valid original-size downloads and operational owner. Monitor first genuine renewal later; do not claim it has already passed based on simulation.

## 7. Operate and release batch separately

Use existing provider logs/alerts: inbox >5 min, queue >2 min, three abnormal child exits/hour, cleanup >2 h, variable budget 80%/100%, failure >5% after at least20 jobs/10 min. Disable new checkout first on billing uncertainty; stop image admissions on unsafe cost/reliability, preserving parent maintenance where possible. Record rollback version and keep migrations additive. Verify temporary staging worker remains stopped and review lagging usage/storage bills.

After the first settled live customer, start measured backend optimization and free-user ad implementation as specified in CONTRACTS.md. Reserve ad layout space, measure mobile performance/completion, keep Premium ad-free; do not count unmeasured ad revenue as margin. Validate the approved $1.99/$19.99 prices against actual unit economics before enabling checkout.

Batch is a separate feature release: audit existing Batch Pass sales and entitlement compatibility, define subscription batch behavior/limits, verify CPU/memory-safe processing and ZIP output, cancellation/retry, quota/account isolation and pricing text. Keep new batch paywalls/limits out of the initial Premium launch until that review passes. Email/password later requires real verified sender and delivery/reset acceptance; SSO is a separate later scope.

## Evidence and working references

- reports/staging-2026-10-11/STATUS.md: previous real provider acceptance and infrastructure.
- reports/preview-policy-2026-10-11/STATUS.md: latest local matrix and packaging tests.
- specs/premium/05-live-release-and-operations.md: L01–L12 acceptance contract.
- specs/premium/RUNBOOK.md: operational controls; reconcile stale inventory before launch.
- specs/premium/evidence/05-cost-decision.md: replace assumptions with measured production decision.
