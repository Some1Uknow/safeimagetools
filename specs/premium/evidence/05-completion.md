# Specification 5 — completion evidence

Updated: 2026-10-11.

## Verdicts

- **Local: PASS.** Rollout controls, budget defaults, the bounded maintenance interface, the cost decision, and the operator runbook are recorded and locally verified.
- **Release: HOLD.** Checkout and image processing were enabled only for two explicitly approved staging testers. The core real staging flow passed; production remains off. See [staging acceptance](../../../reports/staging-2026-10-11/STATUS.md) for the current inventory, evidence, bounded-worker shutdown and remaining provider gates.

## Local controls and operating evidence

The Premium controls fail closed unless their server-side flags, allowlists, and unit-cost inputs are configured. The maintenance CLI accepts only the bounded `inbox`, `reconcile`, and `cleanup` actions; it has no implicit action or unbounded batch mode. Running `pnpm premium:maintenance` without an action exited with code 2 and printed usage without connecting to a database or changing state. The Spec 5 integration suite passed all 3 checks for checkout allowlisting and disabled-by-default image processing.

The [cost decision](05-cost-decision.md) records local estimate assumptions, scenario ranges, and excluded provider costs. At the measured 8 MP preview upper case, the estimated variable cost is about $0.00040 per job; this does not establish a provider invoice cap or a launch margin. The [operator runbook](../RUNBOOK.md) documents bounded maintenance, readiness checks, rollback, and safe recovery steps. The Vercel Hobby plan's commercial-use restriction remains a release blocker until an eligible plan is confirmed.

| Command | Result |
|---|---|
| `TEST_DATABASE_URL=postgres://postgres@127.0.0.1:55432/premium_test_spec04_20261010?application_name=premium-test pnpm test:premium:05` | PASS — 3 assertions; checkout allowlisting and image budgets stay fail-closed |
| `pnpm premium:maintenance` | PASS — refused missing action with exit 2 and safe usage text |
| `PUBLIC_SITE_URL=https://www.iloveimg.fun pnpm build` | PASS — check, lint, logic, SEO, 70-route build, and static-output validations |

## Consolidated release dependencies

1. **Google in deployed environments:** add server-only credentials to the correct Vercel project, register staging and production callbacks, and verify successful sign-in, cancellation, HTTPS Secure cookies, and private/no-store session responses. The real local Brave consent success and cancellation have passed; production values were not installed.
2. **Dodo sandbox and subscription lifecycle:** verify monthly and yearly purchases, webhook signature and replay handling, paid-grant reconciliation, restore, portal access, renewal, cancellation-through-period, refunds, and disputes with approved sandbox products. Complete the final authorized live-payer acceptance only under a separate release decision. Audit Batch Pass v1 sales before changing its preserved purchase path; sales are not assumed to be zero. No live payment was attempted.
3. **Private object storage:** select the production S3-compatible provider and verify private bucket policy, upload/download signing, allowed origins and methods, object retention/deletion, and provider-specific storage/egress rates.
4. **Commercial deployment and service inventory:** confirm an eligible Vercel plan, the chosen worker host, PostgreSQL provider, pooling/connection ceiling, backups, secrets, health checks, rollback, and the fixed/incremental monthly cost inventory against the documented $75/month review threshold. The current provider-plan and capacity inventory is incomplete; no resources were created or upgraded.
5. **Measured production budget and capacity:** benchmark the pinned model with representative 8 MP previews, HD renders, retries, memory limits, worker concurrency, database use, and storage/egress at the intended launch volume. Preserve the 200 successful Premium jobs per billing month and 1,000 retained-job ceiling, then set real unit costs and admission budgets from provider rates. The local estimate is not an invoice or capacity guarantee.
6. **Staging release validation:** after the preceding owners/configuration are ready, complete L01–L12 from [the release specification](../05-live-release-and-operations.md): real image output/expiry; monthly/annual purchases; fresh-device access and portal cancellation; webhook replay and worker restart; cleanup recovery; flag disablement; controlled budget/load checks; DB restore/compatible rollback; full browser/mobile/Brave smoke; and final provider, secret, cost, cap-scope and staging inventory. Only then decide whether to enable production.

The 10 October local evidence above predates staging provisioning. On 11 October, Neon Free PostgreSQL, private Railway storage, a bounded Railway worker and a Vercel Preview were configured and tested. Both monthly and yearly sandbox purchases, signed event reconciliation, original-size downloads and period-end cancellation passed. The worker was stopped after testing. No live charge or live-site release was performed; changes remain uncommitted.
