# Premium operations runbook

Status: production release remains off. Premium staging is deployed to the existing Vercel project and is undergoing real provider acceptance. Current inventory, results and remaining gates are in [the staging report](../../reports/staging-2026-10-12/STATUS.md). Staging uses Neon Free PostgreSQL, a bounded Railway worker and private Railway storage; do not reuse the separate `mcp-app/railway.json` configuration.

## Keep new sales and processing off

Until the release checklist in [Spec 5](05-live-release-and-operations.md) passes, keep these production values set in the server environments:

```text
PREMIUM_CHECKOUT_ENABLED=false
PREMIUM_CHECKOUT_ACCOUNT_ALLOWLIST=
PREMIUM_IMAGE_PROCESSING_ENABLED=false
AUTH_EMAIL_PASSWORD_ENABLED=false
```

The checkout route also requires an exact verified user ID in `PREMIUM_CHECKOUT_ACCOUNT_ALLOWLIST`. An explicit `*` means general checkout and must only be set after the controlled launch is accepted. The anonymous pricing response never exposes the account list. Image processing also fails closed until the five `IMAGE_*_USD_MICRO_*` rates and budget reservations are configured.

Disable checkout first if billing safety is uncertain. Disable image processing to stop new admissions when reliability or cost is unsafe. That leaves account identity, subscription management, and ready downloads available while their dependencies remain healthy. A platform cap can stop the shared database or auth service, so treat it as emergency containment rather than a per-feature guarantee.

## Existing project and inventory

- Vercel project: [fast-edit-fully-client-side-image-editor](https://vercel.com/some1uknows-projects/fast-edit-fully-client-side-image-editor), owned by `some1uknows-projects`.
- Production domains: [domain settings](https://vercel.com/some1uknows-projects/fast-edit-fully-client-side-image-editor/settings/domains). `www.iloveimg.fun` is the canonical host and `iloveimg.fun` redirects to it.
- The signed-in dashboard handoff showed Vercel Hobby. Hobby is limited to non-commercial personal use; a commercial Premium release must use an eligible plan on this same project. Confirm the actual team billing and seat amount before release.
- Railway Hobby workspace: `481944be-d7fb-4645-b27a-b3db95f8b791`. Existing project: `de0f4398-baa6-4d1a-8d8c-9a36b41fafff`. Staging environment: `d2a83126-3231-4514-b267-e9678b63da27`; stopped Premium worker: `59b697fc-6483-408e-848b-225a6b5b0f60`; shared MCP service: `81c0c51a-c1e6-4f22-b588-abae0eb49897`. Production Premium resources remain unconfigured. Preserve shared MCP. PostgreSQL staging uses Neon Free in Singapore, not Railway PostgreSQL.
- Use one Premium parent service and one model child in that process. Current staging limit is one replica at 1 vCPU / 2 GiB; verify production limits before launch. Do not apply a workspace hard limit until every shared service it could stop has been inventoried.

## Local checks and migrations

From the repository root, use a local/test database only:

```sh
pnpm check
pnpm lint
pnpm test:logic
pnpm test:seo
pnpm test:premium:01
pnpm test:premium:02
pnpm test:premium:03
pnpm test:premium:04
pnpm test:premium:05
PUBLIC_SITE_URL=https://www.iloveimg.fun pnpm build
```

Database-backed commands require `TEST_DATABASE_URL` to name a disposable loopback database and use `application_name=premium-test` for tests. Never point a test command at staging or production. For a reviewed release migration, set `DATABASE_URL` to the existing database and run `pnpm db:migrate`. Migrations are additive. Back up first and prove the restore on a scratch database; do not use an older database snapshot as a code rollback.

The real local Google path is `pnpm dev:premium`, which explicitly loads the ignored `.env.google.local` and uses `DATABASE_URL`, `BETTER_AUTH_SECRET`, and the registered callback `http://127.0.0.1:4345/api/auth/callback/google`. Do not use the test server's fake provider values in this process. Local Google success/cancel must be checked in a visible browser. Production Google callback is `https://www.iloveimg.fun/api/auth/callback/google`. The approved random staging host has its own registered callback; real HTTPS Google sign-in has passed there. See the staging report for the exact host.

## Deploy only after approval and release acceptance

Production deployment is authorized by the owner. Use the isolated reviewed candidate; do not commit unrelated root changes. Live credentials and merchant activation remain required before paid checkout opens.

1. Review and commit the intended changes on the existing `Some1Uknow/iluvimg` repository. Confirm the deploy contains no `.env.google.local`, `.secrets/`, test credentials, test routes, or local artifacts.
2. Deploy the static site through the existing Git-connected Vercel project above. Confirm the target is Production and the canonical domain remains `www.iloveimg.fun`; do not create another Vercel project.
3. After the Railway inventory identifies the **existing approved Premium service ID**, deploy only to that service and the verified environment. Railway CLI supports `railway up --service <service-id> --environment production`; never omit the target when the workspace contains shared services. The intended parent start command is `pnpm dev:premium:worker` (`node --experimental-strip-types background-service/index.mjs`). Confirm one replica and explicit resource limits before starting the model.
4. Keep checkout and public image processing off. Verify migrations, health, Google-only auth, private object access, cleanup, and provider sandbox behavior before enabling any account.

Railway CLI commands use the linked workspace/project, so inspect `railway status --json` before running service commands. Current syntax is documented in [Railway deploy](https://docs.railway.com/cli/deploying), [logs](https://docs.railway.com/cli/logs), and [SSH](https://docs.railway.com/cli/ssh).

## Health, logs, inbox, and customer reconciliation

The parent health endpoint is `GET https://<verified-private-or-service-host>/health` on the configured health port (local default `4346`). A healthy response is `200` with `parent:"ready"`; `imageReady` separately reports the warmed child. Production logs must retain only safe IDs, state codes, counts, and timing; do not log images, filenames, emails, webhook bodies, auth links, or signed URLs.

After identifying the correct service, stream its logs with:

```sh
railway logs --service "$PREMIUM_WORKER_SERVICE_ID" --environment production
```

The parent already processes at most 10 due webhook events every 15 seconds, reconciles at most 50 subscriptions per hourly pass, expires image work and deletes known-object manifests in batches of at most 100 every five minutes, and applies bounded retry/backoff. Manual actions use the same code paths and limits:

```sh
railway ssh --service "$PREMIUM_WORKER_SERVICE_ID" --environment production -- \
  node --experimental-strip-types scripts/premium-maintenance.mjs inbox

railway ssh --service "$PREMIUM_WORKER_SERVICE_ID" --environment production -- \
  node --experimental-strip-types scripts/premium-maintenance.mjs reconcile

railway ssh --service "$PREMIUM_WORKER_SERVICE_ID" --environment production -- \
  node --experimental-strip-types scripts/premium-maintenance.mjs cleanup
```

`inbox` processes only due pending rows and keeps webhook dedupe/idempotency. It does not force dead-lettered events past their retry policy. `reconcile` checks at most 50 stale subscriptions and shares a PostgreSQL advisory lock with the parent, so a concurrent run returns `skipped` instead of issuing duplicate provider reads. `cleanup` processes at most 100 known expiry/delete/retention items; it does not list or purge the bucket. Never reset states, edit allowances, or delete storage rows by hand. For a dead event or account/provider mismatch, inspect the safe event ID and provider state, preserve the audit trail, and ship a reviewed change using the same reconciliation functions.

Use the authenticated account status route `GET /api/billing/status` to inspect one customer's local access and allowance. It is private and no-store and does not call Dodo. Use the account's provider portal for customer self-service. Do not grant access by changing a counter or row directly.

## Database backups and restore drills

Before a migration or release, confirm the database provider and its existing scheduled backup/PITR settings. For Railway PostgreSQL, use the service's Backups tab for snapshots and point-in-time recovery, plus a logical dump for a portable copy. Railway's official restore guide describes the tunnel and `pg_dump` / `pg_restore` flow: [Back Up and Restore Postgres](https://docs.railway.com/guides/postgres-backups-restores).

With a verified Railway project/service linked, start a private tunnel in one terminal:

```sh
railway connect postgres --tunnel-only
```

In a second terminal, use the connection string shown by the tunnel without copying it into chat, source control, or shell history:

```sh
pg_dump "$PREMIUM_DATABASE_TUNNEL_URL" --format=custom --no-owner --no-acl --file="$PREMIUM_BACKUP_FILE"
pg_restore --list "$PREMIUM_BACKUP_FILE"
```

Restore only into a named scratch database and verify required tables and migration checksums before recording the recovery time. A live restore is a separate incident decision; do not overwrite production just to roll code back. Store backup files in approved encrypted storage, never in the repository.

## Secret rotation

Use the [existing Vercel project's Environment Variables page](https://vercel.com/some1uknows-projects/fast-edit-fully-client-side-image-editor/settings/environment-variables) and the verified Railway service's Variables page. Rotate only after recording which runtime uses each value. Server-only credentials include Better Auth secret, Google client secret, database URL, Dodo API/webhook keys, private bucket access keys, and Premium image cost rates. Keep `AUTH_EMAIL_PASSWORD_ENABLED=false` until a real sender has been separately verified; no sender is configured for this Google-only release.

After rotation, redeploy/restart only the affected existing service, check health, verify sign-in and a safe test event, and document session or webhook-key consequences. Never print values, put them in `PUBLIC_*`, or paste them into a runbook. `.env.google.local` and `.secrets/google-oauth-client.json` are local ignored files only.

## Alerts and pause/rollback

Review the existing Railway logs/metrics and email alerts for: oldest webhook inbox event over 5 minutes; oldest image queue item over 2 minutes; three abnormal image-child exits in one hour; cleanup backlog over 2 hours; 80% and 100% image variable budget; and image failure rate above 5% only after at least 20 jobs in 10 minutes. Empty traffic is not an error rate. At 80%, pause free admissions/promotions and review the paid liability. At 100%, stop new expensive work. The customer allowance must already be funded; an alert is not an entitlement cap.

For billing uncertainty, set `PREMIUM_CHECKOUT_ENABLED=false` first. For unsafe image cost or reliability, also set `PREMIUM_IMAGE_PROCESSING_ENABLED=false`. Keep the billing parent running where possible so webhook recovery and portal access continue. If a code rollback is required, redeploy the previous compatible Vercel deployment and existing Railway service. Do not roll the database backward; reconcile against the provider's settled subscription state after the rollback. A Railway workspace hard cap or Vercel project pause can take the entire shared service offline.

## Release record

Record deployed commit/version, exact Vercel/Railway project and service IDs, plan/cap scope, backup and restore timestamps, health response, migration checksum, cost-budget values, provider event IDs (never raw payloads), support owner, and unresolved issues. Keep only necessary aggregate logs and safe IDs for seven days. No first renewal, live customer purchase, or production cost is claimed by this runbook.

## Browser preview update — 2026-10-11

Apply additive migration `006-browser-premium-previews.sql` before updating API and worker. New paid jobs store canonical source and mask only, with `client_preview=true`; the browser draws previews locally. Free previews are 65% with a 900 px longest edge. Existing paid stored previews remain compatible. Cost optimization and free-user ads start after the first settled live subscriber; see CONTRACTS.md. Current approved pricing is $1.99/month and $19.99/year. Batch functionality is excluded from this release and must not be advertised as a Premium entitlement. See the October 12 staging evidence before promotion.


## Restart the isolated staging worker with matching source

Use `railway up --detach --project <approved-project-id> --environment <staging-environment-id> --service <premium-worker-service-id>` from the reviewed minimal worker bundle. Do not use `railway redeploy` for this staging service: acceptance on October 12 showed that it rebuilt an older uploaded source snapshot and failed health checks. Verify the new upload build version and health before replaying previously verified inbox events. Keep the 900-second launcher and one replica; stop the service after acceptance. Never restart the shared MCP service.

## Latest owner decisions

Keep the current Vercel plan for now; no upgrade was purchased. Extended optimization and margin validation follow the first settled subscriber. The authorized Railway workspace-wide $4 hard cap was rejected by Railway (minimum positive hard cap $10); the $4 email alert was also rejected (minimum positive alert $5). Neither was applied. Dodo Live Verification remains incomplete. Use the current status table in MANUAL-LAUNCH-CHECKLIST.md rather than historical acceptance status.
