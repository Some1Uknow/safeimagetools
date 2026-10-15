# Specification 2 — Subscriptions and access

Status: LOCAL PASS — database/API lifecycle tests, Chromium/WebKit account coverage, parent worker health, and production build pass. Dodo sandbox purchases and the authorized Batch Pass sales audit remain RELEASE gates. Read [shared contracts](CONTRACTS.md). Local completion permits Spec 3.

## First-draft critique and correction

The first draft required plugin-owned webhooks plus custom durable acknowledgement without proving the plugin could do both. It exposed arbitrary checkout routes needing extra middleware, left duplicate checkout recovery vague, and relied on a scheduler that did not exist until spec 3. Annual calendar/re-purchase allowance semantics were underspecified. V1 now uses the existing SDK directly, one durable webhook, one background service introduced here, fixed cadence policy, and explicit uncertain-payment handling.

## Feature contract

Verified users buy one monthly or annual Premium subscription, recover access across devices, see paid-through/renewal state and open Dodo's portal. Cancel renewal retains purchased access until its verified end. No license key and no client-side authority. No trials, seats, prorations, custom invoices or automatic overages in v1.

Monthly/yearly prices are USD 199/1999 minor units, one seat/quantity 1, approved products only. Yearly saves 16.3% against twelve monthly payments. No introductory promotion; existing subscriptions are not automatically repriced by a catalog edit.

## Exact files and sequence

1. Extract a generic Dodo SDK initializer in `api/_lib/dodo-client.ts` without removing legacy Batch Pass functions. Set environment explicitly; key/webhook secret server-only. Provider timeout 10s, automatic creation retries off unless idempotency is confirmed for the installed API. Read actual SDK request/response/status types and record a mapping fixture, not guessed property names.
2. Add reviewed `002-billing.sql` with tables below. Use parameterized SQL and transactions. Do not create Dodo customers at signup; first verified checkout initializes a mapping. Do not search/link live payment ownership by an unverified submitted email.
3. Add `api/_lib/billing.ts`: product validation, customer creation, checkout and portal. Implement `api/billing/checkout.ts`, `status.ts`, `portal.ts`; use Better Auth session lookup, exact Origin and shared envelopes.
4. Adapt existing `api/dodo-webhook.ts` into the single subscription inbox receiver. Keep legacy routing inside that receiver if required; do not configure both plugin and custom subscription handlers. Preserve raw-body size limit and SDK `webhooks.unwrap` signature verification.
5. Add `api/_lib/billing-events.ts` and `entitlements.ts` for current-state reconciliation and account access. All callers use these same functions.
6. Introduce `background-service/` package now: small Node parent, `pg`/Dodo SDK, health endpoint and bounded scheduled inbox/reconciliation. Add the shared `service_health` heartbeat row/timer; image_ready remains false. No ONNX/Sharp/model loaded yet. Native image child is added in spec 3, not a second service. Follow shared polling/retry limits; do not assume frequent Vercel cron is available on the current plan.
7. Add `/account` billing summary integration for provider-independent state; a small sandbox test checkout screen can be test-only UI. Full tool purchase dialog belongs to spec 4.
8. Add `test:premium:02`, `test:e2e:premium:02`, `dev:premium:worker` scripts and tests; audit legacy purchases; write evidence.

## Tables and invariants

`billing_customers`: user_id PK/FK, unique customer_id nullable until confirmed, creation_state (`none|creating|ready|unknown`), lease_token/lease_until, safe_error. One user owns one confirmed customer; one customer cannot belong to two users.

`checkout_attempts`: UUID PK, user_id FK, plan enum, request_body_hash, unique owner/idempotency key, status (`creating|pending|confirmed|failed|unknown|expired`), unique provider_session_id nullable, expires_at, lease fields. One unresolved attempt/account, enforced by unique partial index plus transaction. Provider session expiry—not a guessed client timeout—permits replacement.

`billing_subscriptions`: provider_subscription_id PK, user_id/customer FK, approved product/currency/cadence, normalized provider status, last_confirmed_paid_from/through, cancellation-effective fields, access_block_reason, source_payment_id and last_verified_at. One eligible subscription/user; conflicting provider subscriptions are flagged for manual reconciliation, not silently double-counted or double-charged.

`billing_events`: webhook_id PK, business_id/type/resource ID, verified safe resource references, received_at, due_at, state (`pending|processing|done|dead`), attempts, lease fields, last error code. Do not retain full raw payload by default: SDK verification happens before extracting the minimum signed references required for authoritative retrieval. Unknown/unneeded event types safely acknowledge without privilege changes. A malformed relevant signed event is retained as dead/alert, never guessed into success.

`entitlement_periods`: `(user_id, period_index)` unique; period start/end, quota=200, consumed/reserved integers >=0, attempt_count >=0, CHECK(consumed+reserved<=quota). `billing_cycle_anchor` is preserved on user billing record. Quota is account-scoped across subscription replacements, not reset by a new subscription ID. Add reservation rows in spec 3.

Monthly entitlement windows use calendar months from first paid activation in UTC, clamped to each month's last day using original anchor day/time; Jan 31 → Feb 28 → Mar 31, leap year Feb 29. Intervals are [start,end). Annual has exactly these monthly windows while paid. Paid status is separately bounded by provider-confirmed paid-through, even when calendar entitlement boundary differs. Re-purchase/cadence change preserves anchor and existing window usage. Lazy creation occurs only for currently paid access; do not schedule one timer per customer.

## API contracts

`POST /api/billing/checkout`: exact body `{plan:"monthly"|"yearly"}`, UUID Idempotency-Key. Verified session required. Returns data `{checkoutUrl,attemptId}`. Active account returns 409 `already_subscribed` with portal action, never creates another sale. Empty/unknown/extra fields fail validation. Product ID/customer/quantity/trial/discount/return URL cannot be supplied by caller.

Checkout URL must match approved Dodo host/environment. Signed metadata includes server-side user/attempt reference. Missing/mismatched reference never transfers purchase to somebody else. Product price/cadence/business/currency validated once at service readiness and after config changes, not every status poll.

`GET /api/billing/status`: data `{premiumActive,paidThrough,plan,renewalAt,cancelAtPeriodEnd,usage:{total,used,reserved,remaining,resetsAt}}`; null dates are explicit. Local DB read normally, no provider call on every poll. Checkout confirmation can request one bounded reconciliation for its own attempt no more than once/30s, max 10 checks/attempt; pending UI stops after 5min and offers account recovery. Access >24h since provider verification pauses new protected work until bounded reconciliation, without erasing previously stored paid state. Worker must normally keep it fresher.

`POST /api/billing/portal`: empty body, verified session. Lookup current customer; use installed SDK customer portal API and allowlisted return. Return `{portalUrl}`; no user-supplied customer IDs.

`POST /api/dodo-webhook`: raw signed body with SDK verification. Validate business; identify subscribed event/resource. Transaction insert unique inbox row; respond 200 only after commit, duplicates also 200, DB failure 503, bad signature 401, oversize 413. No provider API call required before acknowledgement. Parent picks due inbox work afterward; no unawaited promise processing in serverless route.

## Customer/checkout crash safety

Claim short DB lease for creation, commit, then call provider; never hold transaction over network. Reuse recorded operation/reference when provider idempotency exists and is verified. On timeout/unknown result mark unknown, do not blindly create again. Recover using confirmed provider lookup/session/metadata with bounded queries. If no safe recovery API exists, keep checkout blocked and surface retry/support with manual reconciliation; this is preferable to duplicate charges. Releasing a lease does not automatically prove provider creation failed.

Portal and retrieval calls can retry once on transient error. Financial creation only retries under verified idempotency. Provider 429 respects retry-after and queue bounds.

## Lifecycle and maintenance

Event worker takes account lease, fetches current provider subscription/payment/refund/dispute state, then applies a fenced transaction. Paid entitlement requires approved product and confirmed settled payment for the relevant period; trials/redirects are insufficient. Stale event cannot overwrite newer verified state. SDK event names and date fields must come from installed types/captured sandbox fixtures.

Cancel at period end: continue until paid-through. Expired paid-through: deny new paid work; no grace extension in v1. Failed renewal: do not advance paid-through. Full current-period refund blocks that refunded period even if provider subscription still reads active; partial refund does not revoke everything. Open dispute suspends premium; settled reversal/win clears only the corresponding block after authoritative verification. Reconciliation cannot accidentally clear a refund/dispute block merely on an active subscription response.

V1 disables self-service immediate monthly/yearly switching/proration. Customer cancels and changes after paid term expires. Verify Dodo portal settings enforce this; if impossible use only supported portal capabilities with app-level replacement checks and document actual behavior before gate. Do not sell a second subscription concurrently.

Inbox retry delays 15s, 1min, 5min, 30min, 2h; max 5 retries then dead/alert/manual replay. Due indexes `(state,due_at)`, `(last_verified_at)`, unique resource/account indexes. Process max 10 events/tick. Parent health independent of provider outage. Never log full payment payloads. Prune done events after 30 days but preserve compact dedupe IDs 180 days; replay still idempotent after retention because provider reconciliation never grants/reset quotas blindly.

## Legacy path

Read authorized Dodo sales for existing Batch Pass product; record aggregate counts. If zero confirmed, disable new one-time checkout and retain no unnecessary license migration UI. If sales exist, preserve original license/receipt benefits for ordinary batches and build verified account restoration separately; never grant AI HD from legacy batch eligibility. Missing sales access blocks the audit verdict; do not assume zero.

## Tests

| ID | Action | Expected result |
|---|---|---|
| B01 | Anonymous/unverified checkout; arbitrary product/customer/trial | 401/403/400; zero provider creation calls |
| B02 | Concurrent identical checkout requests | One attempt and at most one financial provider operation; same result |
| B03 | Creation timeout after provider succeeds | Unknown recorded; next click reconciles/blocks, never blindly creates another subscription |
| B04 | Valid webhook, replay, DB insert failure | Commit before 200; duplicate no second effect; failed insert 503 and retry recoverable |
| B05 | Bad signature/business/product | No access grant; wrong business ignored safely; bad signature rejected |
| B06 | Event processing restart and reversed ordering | Current verified access correct; one period/quota, no lost inbox event |
| B07 | Annual activation + Jan31/leap calendar + re-purchase | Monthly 200 only; usage preserved within same account period |
| B08 | Cancel, renewal failure, paid expiry | Paid-through respected; no unpaid extension; no quota reset |
| B09 | Full/partial refund and open/resolved dispute | Explicit policy survives reconciliation and provider active status |
| B10 | Real sandbox monthly and yearly purchase | Settled correct amount/cadence/customer; fresh browser restores same access |
| B11 | Real portal cancellation | Portal cancellation verified; date/access agrees with provider |
| B12 | Provider outage/429 + scheduler idle/backlog | Bounded calls/backoff, no hot loop or per-status full-provider lookup |
| B13 | Foreign session/customer, forged success/local flag | Own status only; no false Premium; private/no-store responses |

## Completion gate

Apply README’s separate local/release gates. Passing local tests permits the next specification; missing real-provider checks remain documented release blockers.


Run `pnpm test:premium:02`, `pnpm test:e2e:premium:02`, worker integration and existing build. B10/B11 need actual sandbox provider; local fixtures do not count. Record schema, product IDs (non-secret), raw-signature test, parent uptime/poll query counts, uncertain-checkout recovery, legacy audit and fixed idle-service cost in `evidence/02-completion.md`. One service only; no hidden cron/pooler subscription. Proceed only when complete.
