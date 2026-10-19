# Production safety audit — 16 October 2026

> Historical audit, archived 19 October 2026. Astro/Sharp dependency findings were addressed in the subsequent release. Other findings are retained for follow-up and have not been dismissed or certified resolved by this cleanup. Cost and scan JSON files are dated evidence, not current configuration. See [release evidence](../../docs/WORKTREE-FIXES-2026-10-19.md).

Verdict: no credential exposure found in the inspected repository/history/browser build. Important decoder and MCP resource-abuse risks remain. This is a scoped audit, not proof of absence of compromise or a penetration-test certification.

## Scope and evidence

- Refreshed origin refs; scanned 1,593 Git blobs across remote-tracking history and local refs/stash, tracked/untracked nonignored work, and the generated browser build. Compared against 21 distinct credential values recovered locally without printing them, plus common private-key/token/credentialed-database patterns. Four blobs above 10 MB were excluded from content scanning; binary content is not a comprehensive steganographic scan.
- No history/working-tree/build matches; no tracked sensitive env/private-key paths. All 43 inspected local credential/config files are ignored. Repo is private; privacy is not a substitute for secret hygiene.
- Production requests to /.env, /.env.production, /.git/config and /.secrets/dodo-production.env returned 404. /_image without parameters returned 404. These checks do not enumerate every possible deployment/source URL.
- No-Origin image creation and checkout requests returned 403; unsigned Dodo webhook returned 401. No paid operation or production image job was created by these probes.
- Railway workspace hard limit read back at $10; current usage $0.7442, projected period bill $2.7659 (estimate, not an invoice). Period 13 October–13 November 2026. Applies to the entire workspace, including MCP and Premium; hitting it can take all workloads offline. No limit was changed.
- Vercel team plan read back as Hobby. Built-in project firewall configuration request returned 404; no claim that baseline platform DDoS protection is absent or that custom rules are enabled.
- Production MCP: NODE_ENV=production; max concurrent tool requests 2; 120 calls/IP/minute; 1 MiB JSON body; 24h output TTL; 100 retained outputs. These are live values.
- Classic main-branch protection returned Branch not protected; effective branch rules returned []. Dedicated secret scanning is absent from checked-in workflows. GitHub secret protection availability/enforcement could not be confirmed from the repository API projection.

## Findings, ordered by priority

### P1 — Patch image decoder dependencies

background-service/package.json:18 pins sharp 0.34.5. The worker processes untrusted uploads. The format check follows Sharp metadata parsing, so a declared JPG/PNG/WebP is not a substitute for a patched native decoder. No exploit payload was uploaded and code execution was not demonstrated.

Worker npm audit reports one high-severity vulnerable package (Sharp), covering libvips/libheif/librsvg advisories; fix offered is Sharp 0.35.5. MCP already uses 0.35.5 and its independent production audit reports zero advisories.

Website astro 7.2.7 is affected by the critical untrusted-AVIF optimization advisory; patched Astro starts at 7.2.8. The app builds static pages, and the public /_image endpoint probe returned 404, reducing demonstrated public reachability of this specific Astro path. It remains a dependency patch requirement, not proof the current website is remotely exploitable. Root audit reports 1 critical, 16 high, 11 moderate and 4 low findings; many involve build/development paths and need reachability triage rather than being labelled 32 public exploits.

Fix: upgrade worker/root Sharp to 0.35.5 or a verified patched compatible release, Astro to at least 7.2.8, regenerate each independent lockfile, audit again, run native image/pixel, PNG/JPG/WebP, auth/billing and full build checks. Roll out worker and website independently with known rollback builds. Do not use forceful automatic dependency updates.

Primary advisory sources:
- https://github.com/advisories/GHSA-26w7-cxv4-gfx2
- https://github.com/advisories/GHSA-f88m-g3jw-g9cj
- https://github.com/advisories/GHSA-rgj7-g3m4-5g8c
- https://github.com/advisories/GHSA-wq5f-xc86-pv6w

### P1 — MCP downloads are bounded after full allocation

mcp-app/lib/image-input.mjs:131–139 checks Content-Length, then calls response.arrayBuffer(), then checks actual size. A chunked response or dishonest/missing Content-Length can exceed 25 MB before rejection. The 30s timeout bounds time, not bytes allocated. Two public tool requests can cause memory exhaustion/restarts. No live load/OOM test was run.

Fix: stream into a counted reader, cancel immediately once 25 MB is exceeded, and release/destroy the upstream stream on error. Test chunked, missing/false length, redirect and abort cases against a controlled local server; retain DNS/socket protections.

### P1 — MCP request concurrency does not bound image-work concurrency or pixels

mcp-app/lib/image-tool.mjs:33 runs up to ten batch images through Promise.all. Two allowed requests can therefore run twenty image pipelines. resize-image accepts 16,384 × 16,384; one RGBA intermediate at that size alone is 1,024 MiB. Default Sharp input limits are not a safe budget for a small container, and encoded-output byte checks occur after expensive work.

Fix: one shared image-work semaphore across all single and batch tools; process batch images sequentially initially; enforce explicit decoded input and projected output pixel limits before rendering, including scale/rotation expansion; cap staged output bytes as well as count. Set request/worker deadlines and keep bounded retries. Test rejected dimensions without allocating giant images. Preserve legitimate normal-sized images and existing pixel results.

### P1/P2 — Direct output downloads can amplify bandwidth and memory

mcp-app/server.mjs:465 serves /outputs/{id} directly without requestGuard or per-output byte/request limits. Output-store reads the entire file synchronously even for HEAD. Random UUIDs prevent practical guessing but anyone who obtains a result URL can replay it for its 24h lifetime. Tool-call limits do not meter this path.

Fix: retain ChatGPT-compatible capability URLs, add bounded download admission/global egress allowance, shorter signed-link validity where compatible, and streaming GET/metadata-only HEAD. Protect the output route at the edge if available. Test repeated authorized fetches and rate-limit recovery without load-testing production.

Premium S3 URLs have a separate residual limitation: download counters charge URL issuance, not every object-store GET; a signed URL can be replayed during its 60s validity. Do not describe the application's estimated $5/$30 variable budgets as hard provider invoice caps.

### P2 — Secret prevention is not enforced before pushing main

.gitignore protects ordinary git add, but git add -f or a secret pasted into an allowed source file bypasses it. Main currently has no effective protection rules; existing build checks contain no dedicated secret scan. The private repository still exposes secrets to collaborators, integrations and any future visibility change if a credential is committed.

Fix: a redacting secret scanner for full initial history and every changed commit, CI fail on real findings and credential-like file paths, plus local pre-commit/staged checks. Require the security check before merging/deploying main, subject to account-plan support. Enable GitHub push protection if available; verify enforcement rather than assuming it. Add precise ignore patterns for supported credential formats; avoid ignoring arbitrary source JSON files.

If a real credential is ever committed, revoke/rotate it first, then remove it from source/history and inspect provider usage. Deleting the file or making the repository private does not invalidate a leaked credential. No credential rotation was performed because no leak was found in this scope.

### P2 — MCP IP identity depends on forwarded-header trust

request-guard.mjs takes the first x-forwarded-for value without explicit proxy trust. A local unit proof confirms changing that header creates a fresh rate bucket. Actual public spoofing depends on Railway's upstream header sanitation and has not been established.

Fix: use a documented trusted client-IP boundary; reject/ignore untrusted forwarded values. Keep global concurrency/work/egress budgets so safety never depends on IP uniqueness alone. Do not rate-limit all ChatGPT traffic to a single proxy address without verifying its delivery model.

### P2 — Staging and account controls need a separate verification pass

The randomized staging hostname previously approved by the owner is public and is not an authentication mechanism. Retain tester allowlists and signed webhooks, keep test/live credentials separate, and verify the staging worker stays off when unused. Provider access-token scope, account MFA/recovery, active sessions, bucket IAM and all external service billing limits were not exhaustively inspected in this pass. No claim that these are missing; they remain unverified.

### P3 — One local credential configuration file had mode 0644 (fixed locally)

.secrets/premium-vercel-env-result.json was readable outside its owner on the local filesystem. Changed that file to 0600. It remained Git-ignored, was not served by production, and no exposure was found. Other inspected local env/JSON credential files had restrictive permissions. Do not include .secrets or full provider env dumps in shared screenshots, logs, archives or support attachments.

## Existing protections confirmed in source

- Premium image API: exact Origin, server-resolved owner, verified entitlement for HD, owner-bound job/render lookup, expiry and short-lived signed URLs.
- 10 MB upload limit, 8 MP decoded limit, 90s worker deadline, max two attempts, one pending job/owner, twenty global pending and bounded retention.
- Atomic database admission/allowance/budget reservations; three daily free attempts, 200 successful paid images/month, 400 paid attempts.
- Estimated variable budgets: free $0.25/day and $5/month; all $2/day and $30/month. These omit some fixed costs, early request/database overhead and URL replay; they are not bank/invoice guarantees.
- Server-side Dodo webhook signatures, business identity checks, idempotent receipt processing and exact recurring-price/owner-discount checks; no browser-only Premium grants.
- Production PostgreSQL TLS certificate verification and bounded connection/statement timeouts; secrets are not logged by the database error handler.
- MCP production HTTPS/private-host protection validates actual socket DNS, not just preflight; request bodies and ordinary tool concurrency have existing bounds.
- Browser build references public analytics identifiers, not private provider credentials. Browser-local tools do not make paid AI-provider calls; AI images run on the dedicated worker.

## Cost controls and limits of this audit

Railway's hard limit shuts down workloads to stop additional resource use; it does not cover a separate provider account or protect against an attacker who obtains an administrative key and changes account settings. Vercel Hobby normally pauses at included limits; if upgrading to a metered plan, configure and verify pause/spend settings before enabling on-demand use. Do not infer all providers are capped by Railway's $10.

- https://docs.railway.com/pricing/cost-control
- https://vercel.com/docs/plans
- https://vercel.com/docs/spend-management

No destructive testing, payment, live exploit payload, provider policy change, dependency upgrade, deployment or key rotation occurred. The only hardening mutation was the local 0600 permission correction. Existing UI changes remain uncommitted.

Recommended order before the next production release: patched decoder dependencies; MCP streaming/pixel/work limits; download/egress bounds; enforced secret scan/main checks; then account/staging and provider-scope review. Keep each change testable and avoid conflating security fixes with unrelated UI behavior.
