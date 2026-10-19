# Premium operations runbook

Status checked 19 October 2026: website and API runtime are deployed. Public auth is Google-only (`emailPassword=false`); public pricing reports `checkoutEnabled=false`. These observations do not establish owner/tester entitlements or real payment acceptance. Preserve existing rollout flags during repairs; do not re-enable paid checkout or email/password as a side effect.

## Current topology and admission controls

- Website: Cloudflare Worker `safeimagetools`, canonical `https://safeimagetools.com`. Both `www.safeimagetools.com/crop-image` and `iloveimg.fun/crop-image` return path-preserving 301 redirects. Keep the old domain and MCP subdomain working.
- `/api/*` is streamed by `cloudflare/worker.ts` to the existing Railway API/worker. Required edge bindings: `ASSETS`, `API_PROXY_SECRET`, `RAILWAY_API_ORIGIN`. The origin gateway authenticates the edge secret and derives trusted IPs only after authentication. Direct origin requests must not bypass it.
- Railway project `de0f4398-baa6-4d1a-8d8c-9a36b41fafff`, production environment `f96d7dbe-6b7f-49ae-8249-fe747561357f`, Premium service `1077bf9c-9ed4-417f-b635-a355e0ad8616` (`premium-worker-production`). Existing limit: one replica, 1 CPU, 2,000,000,000 bytes, Singapore. Read back configuration before changing it.
- Existing MCP service `81c0c51a-c1e6-4f22-b588-abae0eb49897` is a separate service. Its endpoint remains `https://mcp.iloveimg.fun/mcp`. Never target it with a Premium upload.
- Staging service `59b697fc-6483-408e-848b-225a6b5b0f60`, staging environment `d2a83126-3231-4514-b267-e9678b63da27`. Old staging reports are historical evidence, not current production instructions.
- Vercel project `fast-edit-fully-client-side-image-editor` is retained legacy infrastructure. It is not the current public website or Cloudflare API origin. Do not redeploy it or change its plan for this repair.

Production already has database/auth/payment/storage configuration. Do not provision replacements or run migrations without a specific schema change, backup and acceptance plan. This repair has no new schema migration or secret requirement. Existing `RAILWAY_API_ENABLED=1` enables the API gateway; standalone local tests and non-gateway deployments remain opt-in.

The production parent starts with `node --experimental-strip-types background-service/index.mjs`; its gateway, trusted-proxy support and resource metrics were previously present only in the uploaded runtime bundle. They are now retained in source to prevent the next worker release from removing the API. `background-service/package.json` includes the existing gateway auth dependencies.

For uncertain billing, disable new checkout first. For unsafe processing cost/reliability, disable new processing admissions. Preserve account access, webhook reconciliation and existing downloads where their dependencies remain healthy. Never enable a wildcard checkout allowlist or modify customer allowances as part of a release.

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
PUBLIC_SITE_URL=https://safeimagetools.com pnpm build
```

Database-backed commands require `TEST_DATABASE_URL` to name a disposable loopback database and use `application_name=premium-test` for tests. Never point a test command at staging or production. For a reviewed release migration, set `DATABASE_URL` to the existing database and run `pnpm db:migrate`. Migrations are additive. Back up first and prove the restore on a scratch database; do not use an older database snapshot as a code rollback.

The real local Google path is `pnpm dev:premium`, which explicitly loads the ignored `.env.google.local` and uses `DATABASE_URL`, `BETTER_AUTH_SECRET`, and the registered callback `http://127.0.0.1:4345/api/auth/callback/google`. Do not use the test server's fake provider values in this process. Local Google success/cancel must be checked in a visible browser. Production Google callback is `https://safeimagetools.com/api/auth/callback/google`. The approved random staging host has its own registered callback; real HTTPS Google sign-in has passed there. See the staging report for the exact host.

## Deploy only after approval and release acceptance

Production deployment is authorized by the owner. Use the isolated reviewed candidate; do not commit unrelated root changes. Live credentials and merchant activation remain required before paid checkout opens.

1. Review and commit the intended changes on the existing `Some1Uknow/iluvimg` repository. Confirm the deploy contains no `.env.google.local`, `.secrets/`, test credentials, test routes, or local artifacts.
2. Deploy the static site through the existing Cloudflare Worker `safeimagetools`. Confirm the target is Production and the canonical domain remains `safeimagetools.com`; do not create another website project.
3. Run `pnpm release:premium:prepare` from the reviewed release checkout, inspect the minimal output, and deploy only to Premium service `1077bf9c-9ed4-417f-b635-a355e0ad8616` in production environment `f96d7dbe-6b7f-49ae-8249-fe747561357f`. Railway CLI supports `railway up --service <service-id> --environment production`; never omit the target when the workspace contains shared services. The intended parent start command is `pnpm dev:premium:worker` (`node --experimental-strip-types background-service/index.mjs`). Confirm one replica and explicit resource limits before starting the model.
4. Preserve current rollout flags. Verify gateway-protected health/API behavior, Google-only capabilities and existing private/no-store responses. No real payment or production image job is needed for this repair.

Railway CLI commands use the linked workspace/project, so inspect `railway status --json` before running service commands. Current syntax is documented in [Railway deploy](https://docs.railway.com/cli/deploying), [logs](https://docs.railway.com/cli/logs), and [SSH](https://docs.railway.com/cli/ssh).

## Health, logs, inbox, and customer reconciliation

The parent health endpoint is `GET https://<verified-private-or-service-host>/health` on the configured health port (local default `4346`). A healthy response is `200` with `parent:"ready"`; `imageReady` separately reports the warmed child. Production logs must retain only safe IDs, state codes, counts, and timing; do not log images, filenames, emails, webhook bodies, auth links, or signed URLs.

After identifying the correct service, stream its logs with:

```sh
railway logs --service "$PREMIUM_WORKER_SERVICE_ID" --environment production --lines 100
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

Use the verified Railway service Variables page and the Cloudflare Worker secret manager for the runtime that actually uses the value. Rotate only after recording which runtime uses each value. Server-only credentials include Better Auth secret, Google client secret, database URL, Dodo API/webhook keys, private bucket access keys, and Premium image cost rates. Keep `AUTH_EMAIL_PASSWORD_ENABLED=false` until a real sender has been separately verified; no sender is configured for this Google-only release.

After rotation, redeploy/restart only the affected existing service, check health, verify sign-in and a safe test event, and document session or webhook-key consequences. Never print values, put them in `PUBLIC_*`, or paste them into a runbook. `.env.google.local` and `.secrets/google-oauth-client.json` are local ignored files only.

## Alerts and pause/rollback

Review the existing Railway logs/metrics and email alerts for: oldest webhook inbox event over 5 minutes; oldest image queue item over 2 minutes; three abnormal image-child exits in one hour; cleanup backlog over 2 hours; 80% and 100% image variable budget; and image failure rate above 5% only after at least 20 jobs in 10 minutes. Empty traffic is not an error rate. At 80%, pause free admissions/promotions and review the paid liability. At 100%, stop new expensive work. The customer allowance must already be funded; an alert is not an entitlement cap.

For billing uncertainty, set `PREMIUM_CHECKOUT_ENABLED=false` first. For unsafe image cost or reliability, also set `PREMIUM_IMAGE_PROCESSING_ENABLED=false`. Keep the billing parent running where possible so webhook recovery and portal access continue. If a code rollback is required, roll back the Cloudflare Worker/static assets and the affected existing Railway service to compatible previously successful versions. Do not roll the database backward; reconcile against the provider's settled subscription state after the rollback. A Railway workspace hard cap or Vercel project pause can take the entire shared service offline.

## Release record

Record deployed commit/version, exact Cloudflare/Railway version, project and service IDs, plan/cap scope, backup and restore timestamps, health response, migration checksum, cost-budget values, provider event IDs (never raw payloads), support owner, and unresolved issues. Keep only necessary aggregate logs and safe IDs for seven days. No first renewal, live customer purchase, or production cost is claimed by this runbook.

## Historical acceptance records

The October 11–12 browser-preview/staging launch notes and earlier Vercel deployment/cost assumptions are historical. Current batch entitlements, prices and browser-preview behavior are defined in source and the live capability responses; do not disable working features or recreate infrastructure to satisfy an old launch checklist. Real merchant approval, renewals and publisher attestations require separate evidence and are not established by local mocks or this runbook.
