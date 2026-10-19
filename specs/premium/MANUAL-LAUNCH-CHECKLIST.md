# Premium manual launch checklist

> Deployment status updated 19 October 2026: Cloudflare serves the website and proxies API requests to the existing Railway production service. Google-only auth is deployed; public checkout is disabled. Use [the current runbook](RUNBOOK.md) for runtime IDs, deployment, flags and rollback. Older launch/resource-provisioning statements below are historical acceptance requirements, not instructions to recreate or reconfigure production. This repair adds no database migration and does not establish live payment acceptance.

Production website/API runtime is deployed; public paid checkout remains disabled. This checklist separates code verification from live provider acceptance. Deployment is authorized. Keep paid checkout off until the critical live configuration and access checks below pass. Extended cost optimization is deferred by the owner.

## Approved first release

- Google sign-in only. Email/password, SSO and email delivery remain disabled.
- Remove Background and Blur Background; free single-image uploads and reduced previews. Premium downloads preserve original dimensions; Premium previews render in the browser.
- Monthly: **$1.99**. Yearly: **$19.99**, displayed as **$1.67 per month, billed annually at $19.99**. Yearly saving: 16.3%. No introductory offer. Taxes calculated at checkout.
- Keep the existing 200 successful-image monthly allowance. Measure and optimize payment fees, worker, database and storage costs after the first settled customer; retain admission limits from day one. Earlier $6.99/$49 margin estimates are historical and do not establish profitability now.

## Account and spending gates

- Owner chose to retain the current Vercel plan for now; no upgrade or purchase is authorized. Railway workspace-wide $4 hard cap was authorized, but Railway rejected it because its minimum positive hard cap is $10. No substitute cap was saved.
- Confirm Dodo merchant onboarding, supported countries, live payments and actual fees, including fixed transaction fees. Verify both low-price products are accepted.
- Confirm legal business/support/refund details on the public pages.

## Production environment

- Use the existing Cloudflare site and Railway API/worker on Node 24; verify the current runbook and gateway checks. Vercel-only packaging instructions are historical.
- Configure secrets securely in provider environment managers. Do not commit `.secrets`, OAuth JSON files, backups, tokens or signed storage URLs.
- Set the production site/auth origin to `https://safeimagetools.com`. Register `https://safeimagetools.com/api/auth/callback/google` on the production Google OAuth client. Confirm consent-screen publishing and HTTPS cookie round trips.
- Preserve the existing isolated production PostgreSQL database; verify verified TLS, connection limits, backups and a restore test on the selected PostgreSQL version. Apply migrations in order, including 007-cancelled-subscription-history.sql before enabling checkout; never reuse the staging database.
- Configure private production object storage, exact allowed browser origins, upload limits and expiry/cleanup. Verify objects cannot be read anonymously.
- Deploy the reviewed minimal API/worker bundle with its Dockerfile and one replica and documented memory/CPU limits. Use the normal worker command, not the staging 900-second launcher. Verify model health, queue processing, restart recovery and maintenance scheduling.
- Configure production Dodo API key, business ID, monthly/yearly product IDs and a separate signed webhook secret. Require `DODO_PAYMENTS_ENVIRONMENT=live_mode` and the production deployment environment. Never use sandbox values or a custom provider URL in production.
- Product base amounts: 199 and 1999 USD cents, quantity one, monthly/yearly payment frequency. Total subscription term: 10 years, separate from payment frequency. Existing subscriptions do not automatically change price after catalog edits. Schedule contract-term review before year ten.
- Keep email/password disabled and checkout/paid processing disabled during preparation. Inventory all required environment variable names against the runbook; the current production runtime already has server-side configuration; do not overwrite it.

## Engineering acceptance before deployment

- Rebuild and run the Premium tests after the price change; assert the annual card and dialog show the monthly equivalent and the full annual charge together.
- Deploy the matching API and worker to staging, update only Test Mode products to 199/1999, and make fresh monthly and yearly purchases using authorized test accounts. Old $6.99/$49 subscriptions are historical evidence.
- Verify signed payment/webhook delivery grants access, duplicate delivery is idempotent, and out-of-order updates do not restore refunded access.
- Verify an actual provider-driven renewal with the corrected ten-year total term, failed renewal, expiry, cancellation and full refund. A mocked renewal is not live provider acceptance.
- Verify signed dispute/replay behavior, customer portal access and account isolation. Record unresolved provider scenarios explicitly.
- Test both tools on landscape, portrait, transparent and large images: previews retain aspect ratio; original-size downloads retain aspect ratio; free multi-select rejects the entire selection; paid preview rendering does not create preview storage objects.
- Measure hosted load, memory, queue wait and costs under the selected limits. Local timing and sparse idle metrics are not hosted capacity evidence.
- Restore test subscription cancellation, stop the staging worker, and check usage against the staging ceiling.

## Deployment and controlled release

- Review the isolated Premium candidate against production main; exclude unfinished batch/MCP changes and all secrets. Preserve a reproducible patch and file manifest.
- Production deployment is already authorized. A real payment still requires the owner’s authorized payment action; deployment authorization does not authorize a charge.
- Deploy with checkout off; verify Google login, signed webhook routing, database/storage access and worker health on the production host.
- With explicit approval, run a restricted live canary purchase and refund, check invoice currency/amount/cadence and original-size downloads, then open checkout to users.
- Monitor failures, webhook backlog, worker memory, queue time and spend. Document rollback to the previous deployment and disabling checkout without deleting subscription records.

## After the first paying customer

After the first settled live purchase, measure backend cost per successful image and prioritize backend optimization. Evaluate ads for free users with clear consent and placement rules. Do not include speculative ad income in the launch profitability calculation.

## 12 October cache and region completion

Shared billing display cache, subscriber pricing, loading/error states and Singapore function placement are implemented and deployed to Preview. Verification and remaining gates: [cache review](../../reports/premium-cache-2026-10-12/STATUS.md). Production environment, hosted capacity/cost and remaining provider acceptance are still open; this is not production approval.

## Verified deployment status — 12 October 2026

| Item | Status | Next action |
| --- | --- | --- |
| Isolated release patch | Ready; clean main apply-check passed | Preserve batch/MCP exclusions |
| Local regression and build | Passed; 50 Premium checks and browser evidence recorded | Repeat only for new relevant changes |
| Staging Google and monthly/yearly payments | Passed at current prices | Verify separate live configuration |
| Production Vercel environment | Missing; only PUBLIC_SITE_URL and PUBLIC_MIXPANEL_TOKEN exist | Install separate production credentials securely |
| Dodo live merchant verification | Incomplete; Live Verification asks to activate payments/payouts | Owner completes identity/business verification |
| Production database and private storage | Not configured/verified | Isolate from staging, migrate, verify private access |
| Continuous production worker | Not deployed; staging worker is stopped | Deploy matching bundle, verify model and billing heartbeat |
| Railway $4 workspace cap | Rejected by provider; not saved | Owner chooses an available limit; never silently substitute $10 |
| Production Google callback/cookies | Not verified | Test success, cancel, logout on canonical HTTPS host |
| Live signed webhook and paid access | Not verified | Verify signature, durable event, entitlement and original-size download |
| Public paid checkout | Off | Open only after critical live smoke checks |

Extended load studies, 80–85% margin targets, backend optimization and free-user ads are follow-up work after the first settled subscriber. Local tests do not substitute for live merchant activation, working credentials or a running billing consumer.

## 16 October production rollout

Dodo is approved. Deployment is authorized. Current verified resources and remaining actions are recorded in `reports/premium-production-2026-10-16/STATUS.md`; October 12 status entries above are historical. Railway $10 workspace cap is now approved and applied. Production backend is deployed; website Google configuration and live canary remain pending.
