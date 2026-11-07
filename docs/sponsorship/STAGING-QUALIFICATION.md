# Staging qualification — 7 November 2026

## HTTP dashboard and popup update — 7 November, 17:25 UTC

The user added Zone Analytics Read to the existing staging token; no secret rotation was required. Verified zone `a9fa4cb403e5b5069c742e46af8ae4fa` has access to `httpRequests1dGroups` and `httpRequests1hGroups` with adequate window/retention limits. Migration 014 was applied only to the previously verified isolated staging database; 001–013 remained unchanged.

Stored real Cloudflare aggregates: 10,703 period-level unique IPs for October 8–November 6 UTC, daily maximum 1,427 and minimum 0. Country window November 6 17:00–November 7 17:00 UTC contains 4,413 HTTP requests. Display only US 1,192, IN 894, SG 568, HK 189, FR 119. Tier 1 (explicitly US/CA/GB/AU/NZ) is 1,307 / 4,413 = 29.6%; countries outside the visible five are included. These are zone HTTP metrics, including automated/non-page traffic, and are not RUM pageviews or guaranteed sponsor reach. Snapshot timestamp: 2026-11-07T17:24:38.032Z. The original RUM snapshot remains separate.

Local verification: 24 sponsorship tests with no skips; 22 existing monetization tests; 32 runtime tests; site logic and SEO checks; Astro build/type checking and focused lint; static output/content/tool-depth/resize checks with the exact staging origin and French review configuration. Sponsorship and localization browser checks: 31 passed, one intentionally skipped desktop-only visibility check on mobile. A new missing-HTTP-data check confirms no RUM substitution. Initial local runs exposed missing staging build/locale environment flags and the migration-manifest expectation; corrected these and reran successfully. Production French/German release policies and unrelated tool logic are unchanged. Provider checkout/lifecycle and transactional email gates below remain outstanding.

## Later qualification update — 7 November, 17:04 UTC

This update supersedes the configuration and deployment status recorded below; the earlier pass remains historical evidence.

- Source `b57e91eaa70db7d5eeb9a62cc1ee096bc668c72c` adds shared PostgreSQL screening budgets: 100 Web Risk lookups, 20 Scanner submissions and 100 result polls per UTC day. Failed requests consume allowance; exhaustion retains manual review. Focused sponsorship tests pass on Node 24 and 26, including a concurrent 21-request/20-admission check. Core billing/runtime and monetization checks pass. CI was still running when this update was recorded.
- Railway deployment `d083380d-14b6-42ab-9bc3-fa06e8301d62` was observed SUCCESS. The previously pending bounded launcher/configuration was applied. The worker session is limited to 3,600 seconds; daily maintenance catches up when running, but this does not qualify unattended daily availability.
- Cloudflare Analytics/Scanner and Web Risk credentials are configured server-side. Runtime and environment checkout flags are enabled. Database checkout and delivery switches remain disabled pending the interactive qualification below. Public API returns HTTP 200, ten available positions and `checkoutEnabled: false`.
- Real RUM ingestion stored 1,044 pageviews for complete UTC days October 8–November 6, updated November 7 at 16:42:48.996 UTC. Adaptive sampling is disclosed. Top five countries are IN 296, US 264, BD 95, PK 63 and CN 42, with shares calculated against all 1,044 pageviews. This is RUM page-load data, not HTTP requests. The API reported a fresh snapshot on readback.
- A benign SafeImageTools URL passed DNS-pinned redirect validation, Cloudflare Scanner and Google Web Risk. Google's documented malware test URL was rejected. These checks qualify the external URL services; actual campaign/banner review and update re-review remain outstanding.
- The configured Dodo sandbox endpoint is enabled with payment/subscription events, and its signing secret matches the deployed server variable. No successful signed provider delivery or hosted subscription lifecycle is claimed yet. One dashboard example was sent, but delivery was not verified.
- Formspree inquiry form is configured for staging. Formspree does not supply transactional account/reset or waitlist notification emails; those sender variables and delivery qualification remain outstanding.

Interactive portal, actual banner submission/moderation, signed hosted checkout, billing portal, cancellation, renewal failure/expiry and resulting delivery remain release gates. Computer control failed to connect with “native pipe startup failed” after the user unlocked the Mac; a reset did not restore it. No authentication bypass or fabricated paid campaign was used. Production/main remain untouched and no live charges were made.

## Earlier deployment and scope

Uploaded the clean, previously verified staging source at `71d0f71bc9e0ffdacaea83b2e687de41274b6aa5` to the existing Railway service; did not reuse its old image.

- Project: `de0f4398-baa6-4d1a-8d8c-9a36b41fafff`.
- Environment: staging, `d2a83126-3231-4514-b267-e9678b63da27`.
- Service: premium-worker-staging, `59b697fc-6483-408e-848b-225a6b5b0f60`.
- Deployment: `3b4697c7-14fe-4830-add5-664bdff36b07`, observed `SUCCESS`.

The four pre-existing pending Railway changes remain staged and unapplied: bounded worker launcher, restart policy type/max retries, and image idle sleep variable. No environment-wide accept-deploy was performed. The currently deployed start command is the existing unbounded worker command; this check does not qualify the pending bounded-session configuration or daily availability.

## Checks completed

- Verified staging environment, public origin, test-mode Dodo configuration and disabled sponsorship runtime/checkout flags without printing credentials.
- Compared database identity fingerprints with production before migration: distinct endpoints/databases. Applied only `012-sponsorship.sql` and `013-sponsor-payment-routing.sql`; migrations 001–011 were unchanged. Read back ten inventory rows and both database switches `false`.
- Both the Railway origin through its authenticated gateway and the staging Cloudflare Worker now return HTTP 503 `sponsorship_unavailable` with the preparation message for `/api/sponsorship/public`. The handler is deployed; the deliberate runtime gate explains 503. Previously the endpoint returned `not_found`.
- Retrieved and validated Dodo test product `pdt_0NrQImOL5xEeau7jdgeNC` using the configured service credentials: USD 3900 cents, monthly recurrence, no trial or discount, correct business and product contract. No checkout or subscription was created.
- The public staging webhook rejected an invalid signature with HTTP 401 `invalid_webhook`. This does **not** establish valid provider delivery, endpoint registration, subscribed events or signing-key agreement.
- Compared storage identity fingerprints with production before writing: distinct staging storage. Put/read two small generated verification objects, one in each `sponsors/private` and `sponsors/approved` namespace. Unsigned requests returned 403. Deleted only these objects and confirmed they were absent. No campaign creative or personal data was uploaded.

## Remaining release gates

1. Configure `SPONSOR_CF_ANALYTICS_TOKEN`, `SPONSOR_CF_SCANNER_TOKEN` and `SPONSOR_WEB_RISK_KEY` server-side. These were absent. Qualify real RUM snapshot ingestion, sampling/country semantics, daily execution and stale-data retention in staging.
2. Configure `AUTH_EMAIL_SENDER_URL`, `AUTH_EMAIL_SENDER_API_KEY` and `AUTH_EMAIL_SENDER_FROM` according to the existing sender contract. None was present. Qualify email access and waitlist notification/unsubscribe delivery.
3. Verify a real signed Dodo sandbox webhook and lifecycle events, hosted checkout, portal, cancellation, failed renewal, expiration and reconciliation. A webhook key is present but its endpoint configuration is not independently verified.
4. Qualify real URL Scanner/Web Risk results, banner review, destination changes and negative moderation cases. Do not approve around missing screening services.
5. Verify the configured owner's portal/admin authorization against staging. The allowlist is present; this operational pass did not reuse or forge an account session.
6. Only after qualification, deliberately enable the sponsorship runtime, checkout and delivery gates in staging. Database checkout/delivery and environment runtime/checkout remained disabled throughout this pass.
7. Any production migration, main merge or live payment enablement requires explicit approval and the separately reviewed live-mode implementation described in `IMPLEMENTATION.md`.

No production mutation, live product, charge, email notification, campaign publication or fake traffic snapshot occurred. Existing local verification results remain in `HOMEPAGE.md` and `VERIFICATION.md`; this operational pass changed documentation only.
