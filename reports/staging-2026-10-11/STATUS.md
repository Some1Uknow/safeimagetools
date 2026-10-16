# Premium staging — 11 October 2026

**Core staging flow: PASS. Production release: HOLD.** Changes remain uncommitted. The live website and existing MCP service were not changed.

Staging: https://staging-9923067f7dfca24ecd9572409d69d229.iloveimg.fun

This exact host is public and password-free by explicit user approval. It has noindex/nofollow, robots Disallow /, normal account authentication, exact verified tester allowlisting, Dodo Test Mode and signed webhook verification. Random naming is not an access control.

## Verified end-to-end

| Check | Actual result |
|---|---|
| Google HTTPS sign-in | Owner and approved ReelPrepAI accounts signed in and email verification passed |
| Google abandonment | Account chooser Back returned safely to the signed-out page; explicit access_denied callback remains untested |
| Auth protection | OAuth state cookie Secure + HttpOnly + SameSite=Lax; session endpoint private, no-store |
| Monthly payment decline | Documented decline card failed; signed events processed; no paid access granted |
| Yearly successful purchase | Actual Dodo sandbox payment, signed events, active subscription, browser Premium confirmation |
| Monthly successful purchase | Separate approved account, actual sandbox payment, signed events, active subscription, browser confirmation |
| Portal and cancellation | Both plans cancelled at next billing date; signed updates retained paid-through access |
| Account isolation | Second account could not restore the first account’s image; corrected UI returns to clean upload screen |
| Shared quota | Two monthly-account jobs consumed two units; 198/200 remaining, zero reservations |
| Real image processing | Four native CPU jobs and four HD renders succeeded, no processing errors |
| Anonymous admission | Valid anonymous create request rejected with staging_tester_required |
| Storage | Private signed upload/HEAD/delete verified; exact-host CORS and one-day expiry configured |

## Image output evidence

All files below were downloaded through Brave, then decoded with Sharp.

| Tool / input | Preview | Actual HD PNG |
|---|---|---|
| Remove background, landscape | 900 × 600 | 1200 × 800 |
| Remove background, portrait | 682 × 1024 | 1200 × 1800 |
| Blur background, landscape | 900 × 600 | 1200 × 800 |
| Blur background, portrait | 682 × 1024 | 1200 × 1800 |

The portrait free blur preview was also downloaded and verified at 682 × 1024. HD dimensions match accepted source dimensions. Removal output has nonconstant alpha; compositing over white confirmed a subject cutout. Small preview rounding is expected. These cases establish functionality and aspect preservation, not perfect segmentation on every image.

Artifacts: `/private/tmp/staging-landscape-remove-hd.png`, `/private/tmp/staging-portrait-remove-hd.png`, `/private/tmp/staging-landscape-blur-hd.png`, `/private/tmp/staging-portrait-blur-hd.png`, `/private/tmp/01-clear-portrait-blurred-background.png`.

## Bugs found and fixed during actual staging tests

1. Vercel’s named rewrite capture added an internal path query parameter, causing strict checkout-status validation to reject valid polling. Router strips only the matching transport capture; unexpected and duplicate parameters remain visible to validation.
2. Failed initial payment incorrectly marked a checkout confirmed, although paid access stayed locked. Reconciliation now marks unpaid failed/expired subscriptions failed and confirms only settled payments.
3. Dodo payment list summaries omit business ownership, refunds and disputes. Reconciliation retrieves current-period payment details before validating paid access. Regression fixtures now match the real sparse list shape.
4. A foreign saved image after switching accounts left a misleading “Creating preview” panel beside the error. Unavailable account-scoped images now clear the saved context and return to the upload screen. Verified in the deployed browser.
5. Railway health endpoint now respects the provider PORT.

Final fresh disposable database regression: **56 passed, 0 failed**, sequential Specs 1–5 plus routing and staging-gate tests. Full staging build passed: 176 Astro files checked, 70 routes built, logic/SEO/static checks passed. Vercel’s server-function builder still emits existing Better Auth/S3 TypeScript diagnostics while successfully bundling; this remains a build hygiene item before production. git diff --check passed.

## Current infrastructure and cost

- Vercel existing project `prj_8GnXMCp6KyFA2lvEbFmGYDNUKLYw`, Preview deployment `dpl_GJqiacem7sgDc7eoEBq1WAeeWyph`. Official exception for the approved custom staging host; global protection remains enabled. No project-wide bypass token was shared with Dodo.
- Neon Free PostgreSQL in Singapore, strict verified TLS, five additive migrations. No Railway PostgreSQL was provisioned.
- Railway worker `59b697fc-6483-408e-848b-225a6b5b0f60`, staging environment `d2a83126-3231-4514-b267-e9678b63da27`: one CPU, 2 GB RAM, one replica, restart NEVER, one-hour bounded launcher.
- Worker explicitly stopped after acceptance. Latest deployment `b7238af1-f4d0-4f3d-8dc5-4c41fa55051b` is REMOVED; previous successful deployments are also REMOVED. Deployment evidence is in worker-deployments.json. The MCP connector reported stale initial-deployment metadata, so current CLI deployment records were used to verify shutdown.
- Current reported worker usage: **USD 0.012396**. Reporting can lag and this excludes private bucket charges; it is not a final invoice or hard cap. Authorized additional staging ceiling remains USD 0.50. Sampled peak RAM was 0.906 GB; samples can miss short peaks.
- Private bucket remains configured with one-day expiry. Google and page UI remain available. New processing requires restarting the bounded worker; readiness admission blocks stale workers. Do not start an always-on worker under this budget.

**Superseded October 12:** do not run the historical redeploy command below; it rebuilt stale uploaded source. Upload the reviewed minimal bundle with `railway up` and exact identifiers instead. See the current runbook.

Historical restart instruction:

```sh
railway redeploy --service 59b697fc-6483-408e-848b-225a6b5b0f60 --environment d2a83126-3231-4514-b267-e9678b63da27 --project de0f4398-baa6-4d1a-8d8c-9a36b41fafff --yes
```

Stop after testing with the same identifiers and `railway down --yes`. Never select the MCP service or default production environment.

## Remaining before production

- Production Google client/secrets, Dodo live products/key/webhook and separately authorized live acceptance.
- Eligible commercial Vercel plan and measured worker/database connection, backup/restore, load, storage/egress and margin decisions.
- Actual staged renewal/refund/dispute scenarios, provider-driven replay, full retention expiry/deletion, mobile/browser release matrix and failure-recovery drills. Local coverage exists; this report does not claim these live provider gates passed.
- Review the uncommitted diff and isolate finished Premium changes from unfinished batch changes before any production release.
- An early CLI linkage attempt created a separate staging-only Vercel project; it did not replace the live site and fails closed. Permanent project cleanup remains pending rather than silently deleting it.

Email/password, SSO and Resend remain deferred on deployed staging. No live charge was attempted.
