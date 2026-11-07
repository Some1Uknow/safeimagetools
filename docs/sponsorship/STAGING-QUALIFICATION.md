# Staging qualification — 7 November 2026

## Deployment and scope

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
