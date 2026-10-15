## User scope update — 2026-10-10

Initial production sign-in is Google-only; email/password is locally implemented and disabled until a real sender is configured. Company SSO/OIDC and production email delivery are deferred. No verification bypass is authorized. Local passing gates permit sequential implementation; missing provider checks remain release gates. Earlier critique text below is historical and does not restore deferred requirements.

# Specification review — 2026-10-10

Verdict on first draft: useful architectural outline, but not sufficiently deterministic for a less capable implementation model. It included unresolved choices, contradictory handler ownership and material cost gaps. The revised version replaces them with fixed contracts, numbered file-level steps, explicit limits and test IDs. Specifications remain unimplemented and external provider behavior still needs verification.

## 1. Accounts/runtime

Fixed: vague session/mail/connection defaults; optional ORM/pooler; premature billing tests; unspecified identity scope; mail spam and abandoned serverless delivery. Current implementation uses native Better Auth, one pg pool, Google OAuth, explicit email quotas/TTL and no Dodo signup calls. Active company SSO has been removed; the migration table remains for checksum stability. Remaining dependencies are real Google success/staging/deployment verification and database connection-capacity evidence.

## 2. Subscriptions

Fixed: plugin callback durability assumptions; unrestricted checkout surface; scheduler absent until next spec; duplicate-charge unknown state; re-purchase allowance reset; refund access reappearing during active-state reconciliation. Now direct existing Dodo SDK + restricted route + durable raw-signed inbox + parent worker introduced here, account-scoped quota periods and explicit unknown-operation/refund blocks. Remaining dependency: installed SDK contracts, provider idempotency/recovery/cancellation settings and actual sandbox lifecycle evidence. Unknown creation blocks rather than guessing a retry is safe.

## 3. Image service

Fixed: URLs issued before quota; presigned upload replay altering future HD; 24MP/large output without RAM proof; free HD rendering; unlimited blur artifacts; CPU continuing after promise timeout; failure allowances hiding spent compute; orphan object leaks. Now 10MiB/8MP, one immutable canonical snapshot, one model child/one replica, lazy paid HD, local preview slider/three HD settings, real kill timeout, financial reservation before signing, bounded attempts/artifacts and persistent deletion manifest. Remaining dependency: measured model quality/cold RAM, CPU/output worst-case bound, private-storage enforcement and actual provider cost controls.

## 4. UX

Fixed: button/radio and overlay/redirect alternatives; polling on every interaction; duplicate upload retry; guest cross-device recovery ambiguity; inaccurate tax-inclusive due-today promise; extending file life during purchase. Now action buttons, hosted checkout only, fixed finite polling, same-browser guest claim, fixed expiry, exact server dimensions and source-of-truth pricing. No full-size original/mask leakage while offering low-res local blur. Remaining dependency: real redirect/cookie/browser/device tests.

## 5. Release/operations

Fixed: assumed free commercial hosting; permanent second staging model; whole-workspace hard caps affecting MCP; busy cron/sweeps; budget insufficient for sold allowances; untested paid backup/restore. Now explicit fixed/incremental inventory, temporary staging, real cap scopes, one bounded parent scheduler, capacity/exposure gate and controlled authorized live purchase. Remaining dependency: account settings/access, platform commercial plan eligibility, purchaser authorization and actual restore/rollout evidence.

## No hidden cost assumptions

- Polling worker and loaded model do not reliably autosleep. Resident RAM/DB are paid even without traffic.
- Preview still costs inference; HD is paid but free previews need financial caps before upload.
- Invalid/retried jobs consume processing budget even when successful allowance is restored.
- Signed uploads need storage-enforced size and exact-key bounds; Content-Type alone is insufficient.
- Multipart/versioning are disabled; output variants, abandoned permits and orphan objects are bounded.
- Local blur slider avoids server CPU per pointer event; HD settings and native threads are capped.
- Direct bucket delivery avoids Vercel image bytes; worker writes can still incur service egress.
- Status reads are not Dodo retrievals on every poll; backoff and call limits prevent storms.
- Platform caps can affect availability/shared services and may have accounting lag; application caps do not bound all malicious HTTP traffic.
- Revenue-priced annual discount is not free money: preserve monthly entitlements and count tax/payment/payout/FX/refund costs.
- Illustrative $30/month image budget does not cover 500×200 images at $0.001 each; capacity gate forbids advertising otherwise.
- Provider plan bases, production/staging duplicates, logs, backups and API/DB connection scaling belong in the cost inventory.

## Verification performed on the documents

Local links, five completion gates, numbered implementation sequences, unique test IDs and cross-document limits were checked with a temporary document-verification script; implementation libraries still retain their native API contracts where explicitly documented. These checks validate documents only. They do not prove the application, provider behavior, margin or an invoice ceiling. Execute every specification gate sequentially during implementation.

## Primary references checked

- Dodo signed raw webhook SDK verification: https://docs.dodopayments.com/developer-resources/webhooks
- Dodo auth adapter's broader checkout/customer endpoints (evaluated, not used): https://docs.dodopayments.com/developer-resources/better-auth-adaptor
- Railway resource/spend scopes and autosleep: https://docs.railway.com/pricing/cost-control
- Railway presigned POST content-length-range: https://docs.railway.com/storage-buckets/uploading-serving
- Vercel cron plan constraints: https://vercel.com/docs/cron-jobs/usage-and-pricing
- Vercel project pause affects production: https://vercel.com/changelog/spend-management-now-pauses-production-deployments-by-default
