# Neon compute: three-step implementation and release specification

Status: implementation authorized; staging first, then promote the verified candidate to main and deploy production. No quota, billing-accounting, retention-policy, credential, database-schema, dependency or resource-limit changes. Preserve unrelated working-tree files. Target <=0.9 CU-hours/day using the user's November15 allowance snapshot; this is an observation target, not a release promise.

## Step1 — Park empty queues; retain durable deadlines

Replace recurring empty image polls and the30-minute sweep with one-shot scheduling. After queue drain, no image poll remains armed. Startup, committed work, child completion/recovery and actual future job deadlines resume processing. Native child idle unload uses a memory timer, not a database poll. Failed database operations retain bounded retries.

Read the next actionable database deadline after startup and work/maintenance transitions. Include billing pending events and processing leases, queued/future image work, image processing leases, upload/queue/output expiry, object deletion/retry leases, pending checkout expiry, existing archival/pruning thresholds, stale subscriptions, sponsorship billing/moderation/safety checks, reservations and daily traffic jobs. Preserve existing bounded batch limits and reconciliation/cleanup retry spacing. Never interpret housekeeping's unconditional next_run_at as proof that real work exists. Due work cannot cause a sub-second empty loop.

Wake ownership: image enqueue occurs in submit/render handlers; billing/sponsor event insertion occurs in the signed webhook handler; cancellation and checkout operations can create cleanup/reconciliation obligations. These handlers run in the existing API gateway. The maintenance CLI processes existing work and can create deletion retries. No automatic maintenance CLI/cron is configured in the checked repository/service topology; manual out-of-process writes require a parent restart/rescan. Verify the live service remains one replica before removing the sweep. Multi-replica/external-writer support is not added; if discovered, retain recovery and stop promotion until its wake contract is resolved.

Acceptance: red/green regression for a24-hour virtual empty window with no repeated SQL; queued work drains then parks; future work and retries run without traffic; restart recovers stored deadlines; idle model unload performs no SQL; delayed database/provider operations recover with bounded backoff; cleanup batches eventually drain without starvation. Keep heartbeat-before-image-admission, circuit and monetary checks intact. Exercise the real deadline SQL against migrated isolated PostgreSQL.

## Step2 — Wake only the affected subsystem

Pass validated request path/method/status to existing gateway hooks. Refresh admission heartbeat only for relevant image mutations; successful image writes wake image work as needed and schedule maintenance. Signed webhooks and successful billing/sponsorship writes schedule their own obligations. Read-only, unknown, gateway-rejected or health requests never restart unrelated queues or maintenance. Known writes returning5xx also trigger a bounded rescan because a durable commit can precede a dependency/response failure. Preserve end-user auth, proxy validation, body limits, webhook validation and checkout allowlists. Anonymous plans requests without a Cookie header may skip session lookup; any cookie-bearing request retains the existing auth path and exact checkout contract.

Acceptance: real gateway tests cover hook ordering, rejected traffic, unrelated GETs and write classification. Anonymous plans responses stay identical; authenticated checkout policy and all billing/refund assertions pass. Frequent requests cannot postpone timers or strand a late enqueue while maintenance is already running.

## Step3 — Observable budget and staged release

Emit bounded structured wake/task records with reason, work counts, success/failure and elapsed time; never log cookies, credentials, image keys, event payloads or customer identifiers. Health stays SQL-free and preserves its existing contract while reporting process liveness, cached DB-operation status/failures, parked image queue and next scheduled deadline. Old DB-success age alone is not a failure during intentional idle. Add an offline budget calculator consuming recorded allowance/usage timestamps: remaining daily budget, measured burn and conditional exhaustion; no polling SQL, paid-plan change or automatic upgrade.

Acceptance: deterministic budget tests, health tests proving no SQL, sanitized event tests, all targeted suites and existing required lint/build/CI. Existing optional detector golden fixture remains documented/unchanged. No required tests are weakened or skipped.

## Staging gate and production promotion

Use disposable loopback-only PostgreSQL databases and tracked-only snapshots for checks; exclude unrelated untracked lint artifacts without editing/deleting them. Commit each completed step as a small scoped commit. Deploy the final candidate to staging using the existing workflow. Verify exact API provenance, native image readiness, public/API contracts and the single-replica assumption. Perform one bounded idle observation using memory-only health and Neon control-plane state; no psql probes. Verify a real authorized staging wake if an existing approved test account/session is available; never fabricate paid/live webhooks. If live activation cannot be exercised, report that gate rather than claiming it passed.

Promote only after staging gates pass, through the repository-required staging-to-main PR; preserve production-only workflow guards. Verify required PR/main CI, deploy the tracked-only Premium bundle to the explicit production service, check provenance and read-only public contracts, and preserve the previous rollback identity. No duplicate upload on uncertain deployment state. Record exact SHAs, changed files, tests, staging observations and limits in a release report.

Observe24-hour production CU usage after release as an operational follow-up. Success: eliminate empty-queue periodic wakes without overdue work, first-request failures, crashes or billing/cleanup regression. Roll back the scoped runtime release for verified stranded work or deadline regression; do not change accounting logic to make a test pass.
