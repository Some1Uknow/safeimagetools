# Specification 2 completion evidence

## Local verdict

**PASS.** Subscription setup, checkout, local entitlement state, durable webhook inbox, reconciliation worker and account summary run against disposable loopback PostgreSQL with a deterministic Dodo provider fake. The fake verifies application behavior only; no sandbox or live-provider check is claimed.

## Implementation and evidence

- Added `002-billing.sql` and `003-billing-checkout-verification.sql` without modifying the applied `001-auth.sql` migration. Schema tracks customer ownership, one unresolved checkout per account, provider subscription state, webhook dedupe/inbox, monthly allowance periods, bounded checkout verification and parent health.
- Added a shared Dodo SDK initializer using the installed `dodopayments@2.54.0` SDK. Checkout uses server-selected USD 6.99/month or USD 49/year plans, one quantity, no trial, an account-scoped idempotency key and an allowlisted hosted checkout URL. The SDK timeout is 10 seconds and automatic retries are disabled for financial creation.
- Added verified checkout, local status, owned checkout reconciliation and customer portal API routes. Checkout reconciliation is limited to one provider check every 30 seconds and ten checks per attempt. Unknown provider outcomes block a second sale until manual reconciliation.
- Adapted the existing `/api/dodo-webhook` receiver to verify the raw body through the Dodo SDK, commit only signed resource references before acknowledgement, deduplicate event IDs and retain the existing Batch Pass handler for its own product events.
- Added current-state provider reconciliation, customer/business/product/plan checks, settled-payment gating, event-time fencing, refund/dispute blocks, anchored monthly allowance periods and one parent background worker. Local status reads do not contact Dodo.
- Added account billing summary and bounded return-to-account confirmation. Email/password remains test-only; no billing UI exposes provider credentials or caller-selected product IDs.
- Added Chromium desktop and WebKit 320px account/checkout coverage. Screenshots: [Chromium](02-account-chromium.png) and [WebKit 320px](02-account-webkit-320.png).

## Commands and results

| Command | Result |
|---|---|
| `TEST_DATABASE_URL=postgresql://postgres@127.0.0.1:55432/premium_test_accounts_20261010?application_name=premium-test pnpm test:premium:01` | PASS — 13 integration tests, including Google-only route denial, hidden email controls, verification, recovery and explicit Google linking |
| `TEST_DATABASE_URL=postgresql://postgres@127.0.0.1:55432/premium_test_accounts_20261010?application_name=premium-test pnpm test:e2e:premium:01` | PASS — Chromium desktop, WebKit 320px and Google-only capability UI |
| `TEST_DATABASE_URL=postgresql://postgres@127.0.0.1:55432/premium_test_billing_20261010?application_name=premium-test pnpm test:premium:02` | PASS — 14 integration cases covering checkout authorization/idempotency, unknown outcomes, webhook dedupe/rollback, current-state reconciliation, calendar periods, cancellation, refund/dispute policy, bounded retries and the shared reconciliation lock |
| `TEST_DATABASE_URL=postgresql://postgres@127.0.0.1:55432/premium_test_billing_20261010?application_name=premium-test pnpm test:e2e:premium:02` | PASS — signed-in account/status and duplicate checkout in Chromium; account summary at 320px in WebKit |
| `pnpm check` | PASS — 149 files, zero errors/warnings/hints |
| `pnpm lint` | PASS |
| `PUBLIC_SITE_URL=https://www.iloveimg.fun pnpm build` | PASS — check, lint, 89 logic tests, 12 SEO tests, static build and output verification |
| `dev:premium:worker` with the disposable test DB and local fake billing configuration; `GET http://127.0.0.1:4346/health` | PASS — HTTP 200, parent ready, heartbeat current, `imageReady:false`; process stopped after the check |

## Release verdict

**OPEN.** Local provider fakes do not count as Dodo provider acceptance. No real provider customer or charge, deployment, or infrastructure resource was created.

- Real Dodo sandbox monthly and annual settled purchases, same-account restoration and portal cancellation have not been run. Sandbox credentials/products are not installed in this workspace.
- No authorized Batch Pass sales dashboard audit was available; sales are not assumed to be zero. Preserve the existing legacy purchase path pending that audit.
- Production Dodo product IDs, business/webhook credentials, return behavior, tax display and cancellation/plan-change portal settings remain unverified.
- Real local Google consent success and cancellation are verified in [Spec 1 evidence](01-completion.md). Staging/production variables, callback and HTTPS Secure-cookie behavior, database connection ceiling, and full release cost review remain open.

## Migration note

Specification 2 adds the small bounded-verification extension as `003-billing-checkout-verification.sql`. Specification 3 uses `004-images.sql`; applied migration checksums are preserved.
