# Specification 3 — Image processing, protected outputs and costs

Status: LOCAL PASS — image processing, allowance accounting, fixture-quality review, and the local worker/browser harness pass. RELEASE OPEN — production storage, deployed worker limits and provider cost/capacity verification remain outstanding. Specification 2's locally executable scope is complete. [Shared contracts](CONTRACTS.md) are mandatory; do not enable public processing until release gates pass.

## First-draft critique and correction

The draft gave upload URLs before reserving quota, allowed reusable input to change after processing, suggested 24 MP originals without RAM proof, stored full HD for free users, and left blur variants/failed retries/storage cleanup unbounded. It confused SDK promise timeouts with stopping CPU and asked the not-yet-migrated UI to prove server behavior. V1 reserves before upload, snapshots one canonical input, supports at most 8 MP under measured 2 GiB limits, renders HD only after authorization, caps variants/attempts, kills timed-out child processes, and uses a test-only API browser harness at this gate.

## Feature contract

Both actions use one selected general subject model with no client mode selection. Free visitors obtain a resized preview. Premium accounts obtain supported original-resolution output. Both tools share the 200-success allowance. Blur slider preview changes run locally on low-resolution foreground/background assets; server HD render happens only when an authorized user downloads. No browser model or GPU fallback.

HD for both actions initially PNG. Decode/normalize EXIF orientation before calculating source dimensions. HD retains those normalized source dimensions; never upscale or silently clamp an accepted input. Unsupported formats, animations, oversize or excessive decoded dimensions fail with clear instructions. Accept JPEG/PNG/WebP; never fetch caller-controlled URLs.

## Exact implementation sequence

1. Benchmark baseline and one stronger candidate locally before provisioning large resources. Record model revision/license, exact preprocessing/output tensor/postprocessing, compatible `onnxruntime-node` version and known edge limitations. Choose one model. No dynamic model-download fallback during requests.
2. Extend the existing `background-service/` from spec 2; do not add `image-service/` or another Railway deployment. Parent has no model import. Add one persistent supervised Node child using native ONNX and Sharp, one thread each. Parent continues inbox/health/cleanup while child processes. Child exchanges small job references/status via IPC; streams bounded private objects itself. No image array dumps over IPC/logs.
3. Pin model/runtime/dependencies, package verified weights once into image/cache with checksum. Health/readiness proves one warm-up; no reload per request. Measure full cold/warm memory including parent+child. Container max 2 vCPU/2 GiB, replica count 1; do not raise silently to get a model passing. Lower supported size/model if needed and update published contract before gate.
4. Add `004-images.sql`: job/reservation/render tables and due/expiry/owner indexes. Specification 2 added a separate `003-billing-checkout-verification.sql` migration, so image tables continue the additive sequence. Add SQL admission function/helper under `api/_lib/image-jobs.ts`; implement all quota, pending, attempt and financial counters in one transaction before granting upload. Read the shared service_health row and reject before admission if image child is not ready/heartbeat stale/circuit open. Share bounded scheduler/lease utility with billing only if genuinely used; no generic workflow framework.
5. Configure one private Railway bucket with exact site CORS, presigned POST content-length policy, no multipart/versioning. Add `api/_lib/storage.ts` with get/head/bounded-put/delete/sign operations. Never route binary upload/download through Vercel. Add provider-supported lifecycle fallback if available; explicit deletion queue is required regardless.
6. Implement create/submit/status/claim/download/render routes below and storage snapshot rules in CONTRACTS. Use server-authenticated owner everywhere. No uploaded file path, customer ID, output object key or arbitrary URL input.
7. Implement processing/fenced finalize, real timeouts, failed-job reservation release, financial settlement and cleanup. Ready preview consumes success allowance once. All image work, failed or successful, spends financial budget.
8. Implement low-res preview/mask export for browser blur and at most three paid HD render settings per job. No full-resolution alpha/input in free responses. Keep at most current/previous unexpired signed-output artifacts plus staging within total artifact cap; eagerly delete superseded artifacts after issued links expire. Render request/polling is async through same child queue.
9. Build API-runtime review harness under `tests/support/image-review.html`; never ship it as a public tool. Run ten real fixtures and negative cases through this harness and decode every download.
10. Add `test:premium:03` and `test:e2e:premium:03`; produce cost spreadsheet/JSON and evidence with decision. Only then specification 4 starts.

## Database and state transitions

`image_jobs`: UUID, user_id nullable, hashed guest owner ID, action enum, input/temp/canonical keys and SHA256, decoded dimensions, state, upload expiry, job expiry, lease token/until, attempts, output/mask keys and bytes, reservation ID, safe error code, timestamps. One owner/action cannot overwrite another's job. State graph: awaiting_upload → queued → processing → ready OR failed; any expirable state → expired. Failed/expired cannot requeue under same idempotency key. Owner can cancel awaiting/queued work under the same locked row; processing cannot be cancelled in v1. A cancel-vs-claim race has one winner. Cancel does not refund admission attempt counters or delete an upload permit early enough to permit replay; cleanup still follows permit expiry.

`usage_reservations`: job_id unique, user_id/period_id nullable, free budget scope, state (`reserved|consumed|released`), reserved financial micro-units, actual/settled financial micro-units. Success allowance release/consume CAS transaction makes repeated finalization harmless. Financial settlement is separate from user allowance. Attempts remain counted after failure.

`image_renders`: UUID, job_id FK, integer strength, settings_hash, state/lease/attempt fields, output key/bytes, budget reservation. Unique `(job_id,settings_hash)` returns existing output instead of rerendering. Different settings limited to three admitted renders, including failed renders. Scale brightness/blur transforms never alter canonical source or original expiry.

Queue admission uses locked global admission/budget rows; checking `COUNT(*)` outside a transaction is insufficient. Reserved counters cannot go negative; global outstanding includes abandoned permits. Index due/expiry lookups, no full image-history scan per poll. Counter/table retention bounded by cleanup.

## Route contracts

| Route | Request | Successful response |
|---|---|---|
| POST create | `{action:"remove-background"|"blur-background"}` + UUID idempotency | `{jobId,upload:{url,fields,expiresAt},expiresAt}` |
| POST submit | `{jobId}` + UUID idempotency | `{jobId,state:"queued"}` after object existence/size checked |
| GET status | owned job ID | `{jobId,state,previewUrl,previewDimensions,hdDimensions,expiresAt,errorCode}`; non-ready URLs null |
| POST cancel | `{jobId}` + idempotency | awaiting/queued → failed `cancelled`; 409 if already processing; release only unspent reservation |
| POST claim | `{jobId}` + current session + guest cookie | `{jobId,claimed:true}`; transaction transfers one rightful ownership |
| POST render | `{jobId,strength:integer 0..40}` + idempotency | 202 `{renderId,state}` or ready existing variant |
| POST download | `{jobId,kind:"preview"|"hd",renderId?:UUID}` | `{downloadUrl,dimensions,expiresAt}`; 409/202 if authorized HD render needs completion |

Define status render polling within the status route with owned renderId; no second generic job API. Use 404 for foreign job to avoid existence disclosure. Shared JSON errors and all anti-cache/Origin rules apply. Do not expose original/mask/canonical key paths. Preview URLs and low-res alpha assets may be signed for rightful guest owner; full-resolution mask is signed only for an owned paid job after checking current Premium entitlement.

Guest identity is one 256-bit random HttpOnly/Secure/SameSite cookie; DB stores hash. SessionStorage only holds job ID and chosen preview state. Claim requires matching guest proof and valid session, cannot be won by knowing ID alone. Multiple guest jobs can belong to one cookie; preserve cookie through sign-in. Claim does not grant HD unless Premium, and does not consume a second AI unit for an already-produced free preview.

## Worker and rendering algorithm

Read input object once with byte cap; decode actual metadata under pixel/frame limits; normalize once into private canonical object inaccessible to upload POST; record hash and bounded size. Compose results only from this immutable canonical snapshot. A later overwrite of temporary upload cannot change preview/HD. Use deterministic keys per attempt and fence promotion in DB; stale worker cannot overwrite current result.

Inference once produces full subject mask; store bounded mask privately. New paid jobs skip preview generation/storage; the browser reuses the selected photo (or fetches signed canonical source on restoration), and resizes the full mask locally before compositing. Existing paid jobs with stored previews keep working. Preview scale = min(0.65,900/max(width,height)); dimensions floor with minimum 1. If a dimension is already 1 pixel, cannot reduce it further; UI does not promise every dimension is smaller. No upscale. Free blur assets contain only this scaled original/alpha, sufficient for local composite. HD removal composes canonical RGBA with alpha; HD blur composites canonical source with same mask and integer strength (normalized to source size consistently). Define actual blur radius mapping in pure shared function and test strength 0/20/40 at both preview/HD scales.

Parent heartbeat every 30s. Timeout 90s sends graceful stop then kills child within 2s; release/retry according to stored attempt count. A promise timeout without kill fails the gate. Parent restarted with child: leases recover; old fenced attempt may produce orphan keys, swept deterministically. No infinite retry/reload on OOM. Three abnormal child exits/hour pauses new image claims until operator/model fix; billing parent keeps running. Do not retry invalid files or a known oversized/OOM job automatically.

Financial reservation covers two allowed inference attempts plus later render reservation separately. Ready jobs cannot reset cost/attempt counters by altering an idempotency key. HD download requires current paid access AND ownership AND unexpired ready job/variant; legacy batch permission never qualifies. Jobs accepted while paid but expired before worker claim fail/release success reservation. Existing stored previews remain downloadable until file expiry; browser-only paid previews require active paid access to fetch their full-size inputs again. Already downloaded local files remain in the browser. HD requires active paid access. Document this behavior in product UI.

## Retention and cost accounting

24h fixed expiry from first ready, never extended by slider/checkout/download. Temporary uploads expire 10min and are deleted after permit lifetime. Cleanup reserves/records known object keys before writes; deterministic attempted keys recover partial uploads. Delete confirmed objects before removing final DB manifest. If deletion fails, retain retry reference; provider lifecycle is second defense. Artifact cap 128 MiB/job; check byte stream limits and reserve output storage before writing. Global retained/admitted cap applies before URL issuance. No public file archive.

Use shared financial caps and measured upper bounds. `actual_variable_cost` includes CPU, read/write egress, HD render and failed attempts; resident RAM is fixed cost. Bucket egress can be free while writing from worker costs service egress. Model weight downloads/restarts, image encodes and previews have costs too. API polling/auth/billing and storage requests are separate cost lines. Benchmarking itself is capped to fixtures, not load against unbounded production URLs.

## Test matrix

| ID | Setup/action | Required assertion |
|---|---|---|
| I01 | Anonymous create before/after quota/global caps | Reservation occurs before signing; capped request has no URL, row/job work or spend |
| I02 | Real presigned POST at max/over max/wrong key | Storage itself rejects oversize/wrong key; HEAD/decoder enforce remaining limits |
| I03 | Rewrite temp upload after submit/inference | Canonical hash/preview/HD unchanged; replay cannot alter worker-only key |
| I04 | Ten fixtures + no-subject negative | Decoded valid preview, expected subject; no corrupt/blank accepted download |
| I05 | Paid original supported dimensions | HD matches normalized source dimensions; no silent shrink/upscale |
| I06 | Free/foreign account GET and download | No HD URL/bytes/full-res mask; foreign job 404; bucket rejects direct GET |
| I07 | Twenty simultaneous admissions, quota remaining 1 | Exactly one success reservation; no counter overshoot/negative |
| I07b | Cancel awaiting/queued versus simultaneous worker claim | One terminal/processing winner, no leaked success reservation; processing cancellation returns 409 |
| I08 | Kill child/parent mid-job, expire lease | At most two attempts; one success consumption; stale finalization rejected |
| I09 | Repeated invalid file/OOM/timeout | Bounded attempt budget; allowance restored once; CPU budget spent retained; kill stops CPU |
| I10 | Preview slider 50 changes; HD four distinct strengths | No new inference; at most three admitted HD renders; fourth 429; duplicate reuses |
| I11 | Guest claim racing/foreign proof | One owner, no privilege transfer by ID; no double consumption |
| I12 | Expiry/delete outage and permit replay | Private keys eventually removed; retry manifests retained; expiry not extended |
| I13 | Budget race with many guest identities | Global financial reservations do not overshoot; paid/free policy explicit |
| I14 | Idle service + polling for 30min | No model reload, hot loop, full table/bucket scan or repeated Dodo fetch |
| I15 | Visible Brave harness and mobile representative cases | Real browser outputs inspected/downloaded, no crashes/errors |

I04 manual review includes hair/fur/glass/group/object boundaries at 100% zoom and side-by-side baseline/candidate output. Record imperfections; cannot claim maximum quality from merely passing dimensions.

## Completion gate

Apply README’s separate local/release gates. Passing local tests permits the next specification; missing real-provider checks remain documented release blockers.


Measure cold start and 30 warm jobs, p50/p95, CPU-seconds, parent+child RSS, failed work, HD variants and maximum supported input. Run two-process/concurrency stress only locally within allowed resource limit; production remains concurrency 1. Include API/DB/email/polling/storage and always-loaded RAM in fixed monthly model. Evaluate 100/500 subscribers and observed free-to-paid ratio at both 50/200 paid jobs. Margin formula: (net revenue - payment fees - allocated fixed costs - paid/free variable work - reserve)/net revenue. Never count Railway usage credit twice or assume no VAT affects fee base.

Automated I01–I14 plus browser I15 pass, provider-private storage checks real, cost reservations conservatively bounded, quality reviewed, no hidden service or staging bill. If target 80–85% is not achievable at stated scale, record honestly and keep USD39 offer off; revise allowable size/model/pricing/capacity before declaring gate complete. `pnpm test:premium:03`, `pnpm test:e2e:premium:03`, benchmark script and existing build pass; evidence saved. Specs are not implementation and estimates are not a bill cap.

Cost optimization and free-user ads begin after the first settled live subscriber, per [CONTRACTS.md](CONTRACTS.md#cost-follow-up-after-first-paying-customer). No ad revenue or 80–85% margin is assumed before measurement.
