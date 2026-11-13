# Sponsorship marketplace — staging candidate

## Scope and integration decisions

Developed and qualified on staging. Production release remains a separate approval-gated step; this document does not authorize a main merge, production deployment, live charge, mail campaign or production migration.

- Homepage has a single horizontal row of ten sponsor boxes above the tool search. Free positions are clickable `+` invitations that open a native accessible dialog with $39.99/month pricing for up to three years, cached RUM traffic, top five countries and the official locally hosted Cloudflare PNG wordmark. Occupied positions that are not currently deliverable render a non-clickable reserved placeholder, so publicly shown availability always matches grid occupancy and unapproved creative is never exposed. No traffic values are invented while configuration is missing.
- Static Astro `/advertise`, with a client-loaded snapshot and exact recurring price disclosures. `/advertise/portal` and `/advertise/admin` are noindex, excluded from sitemap and generated Markdown. `/advertise` is English-only; existing French review and German exclusion policies stay intact.
- Better Auth verified sessions and existing email/password or Google access, origin checks, PostgreSQL-backed rate limits. Admin permission is a server-side user-ID allowlist, never an email submitted by a browser.
- Existing Worker -> authenticated Railway gateway -> API router. No new service. An independent bounded timer in the existing Railway process runs durable daily traffic work, billing reconciliation and safety checks. It does not hold the image-maintenance dispatch gate, and loads sponsorship modules only when enabled. It must remain awake for scheduled refreshes; a stopped staging service catches up at its next start. Data age remains visible.
- Existing PostgreSQL/Neon pool and migration runner; new migrations `012-sponsorship.sql` and `013-sponsor-payment-routing.sql` are isolated from Premium tables.
- Existing private S3-compatible image storage. Original and re-encoded PNG objects have separate prefixes, `sponsors/private/` and `sponsors/approved/`. Both prefixes MUST remain private. The approved prefix name does not grant public access: only authorized API responses deliver a creative. No original upload is publicly served. Decode/type/size/dimensions are checked server-side. Current originals/revisions are retained; an automated object-retention policy is not included.
- Existing Dodo SDK and raw-body webhook signature verifier. Sponsorship events use an isolated inbox and current-provider reconciliation; Premium event handling is retained. Refund/dispute receipts route through the stored current sponsor payment ID without provider network requests in the receipt path. Missing early receipt mappings are caught by hourly current-state reconciliation. Dodo mode and checkout host are matched to the deployment environment; staging uses test mode and production uses live mode. Production checkout exposure remains gated on the approved API-first, website-second release.

## Traffic verification performed

Read-only account GraphQL checks on 7 November 2026 confirmed:

- account `46fae98a8edbe57c0f2845990c3a4f59` has `rumPageloadEventsAdaptiveGroups` enabled;
- `maxDuration=8035200`, `notOlderThan=15897600`, `maxPageSize=10000`, `maxNumberOfFields=30`;
- fields `count`, `avg.sampleInterval`, `dimensions.date`, `countryName`, `requestHost`, `siteTag` and the `bot:0` filter are available;
- production `safeimagetools.com` returns data for site tag `09d46d7f43e845a2bf8575829b1551cb`; the variable-based ingestion query was executed successfully for one completed day.

The RUM site-list REST endpoint returned 403 because this connector lacks Account Settings Read. GraphQL nevertheless directly established the production host/site tag and accessible dataset. No account plan was changed and no analytics beacon was installed. Production data was read, never mutated or seeded into the development database.

Daily work uses one settings query plus 30 sequential one-day RUM queries, with a production host AND site-tag filter and known bots excluded. A 1000-row result is treated as potentially truncated and rejected. All days publish in one transaction. Missing days from a successful complete query are measured zero; an unavailable query is never converted to zero. A failure preserves the full previous 30-day window and timestamp. Country shares use all measured pageviews, including unknown countries, as denominator. Adaptive `count` is already estimated: never multiply it by sampling interval. No HTTP request or visits fallback exists. Revalidate settings on every ingestion. One daily scheduled attempt at 02:00 UTC (plus initial catch-up); failures remain visible until the next scheduled run.

Official references: [Cloudflare dataset settings](https://developers.cloudflare.com/analytics/graphql-api/features/discovery/settings/), [sampling](https://developers.cloudflare.com/analytics/graphql-api/sampling/), [limits](https://developers.cloudflare.com/analytics/graphql-api/limits/), [Web Risk Lookup](https://docs.cloud.google.com/web-risk/docs/lookup-api), [Dodo checkout validity](https://docs.dodopayments.com/developer-resources/checkout-session).

## Inventory and publication

Ten preallocated slot rows are authoritative. Reservation, rotation selection, billing inventory changes and admin moderation share one transaction lock. Approved unpaid campaigns can reserve once; retries reuse the same checkout URL. The checkout request has an attempt UUID for provider idempotency. Unknown outcomes retain inventory and require reconciliation; they are never blindly retried. Dodo documents 24-hour hosted-session validity. After 25 hours, maintenance retrieves the session and payment before releasing an abandoned reservation. Processing/unknown payments retain the position. No expiry alone releases a potentially paying checkout.

Only a provider-retrieved USD 3999 monthly subscription with a three-year term, no trial, discount, PPP or tax-inclusive price, and a verified successful current-period payment can serve; it also needs a reserved position and fresh URL evidence. When payment is active and URL checks pass, the system marks the current revision eligible and publishes it without administrator approval. Browser return navigation never activates a campaign. Past-due/on-hold/paused subscriptions retain their position and stop delivery. Terminal canceled/failed/expired subscriptions release their position. Scheduled cancellation retains delivery through the current confirmed paid period while the provider still reports active. Safety suspension stops delivery but deliberately does not release a paid slot or cancel billing.

URL screening is HTTPS-only and requires public DNS, DNS-pinned IPv4 HEAD probes, and a bounded validated redirect chain. Google Web Risk checks every destination in that chain; Cloudflare URL Scanner v2 scans unlisted and its final destination must match the validated chain. Malicious, prohibited, mismatched, missing, or uncertain verdicts fail closed. IPv6-only destinations remain unavailable for automated verification. Banner uploads use Sharp for size, exact 300×300 dimensions, PNG/JPEG format, single-frame validation, decoding, metadata stripping and safe PNG re-encoding. This does not analyze banner visual content; advertisers remain responsible for ensuring the image follows the published ad rules.

Only campaigns with confirmed current-period payment are sent to screening, preventing unpaid submissions from consuming provider quota. Scanner submission IDs persist in findings; maintenance polls the same ID (404 means pending), does not submit another scan while one is pending, abandons scans after 15 minutes, and applies bounded backoff to failures and exhausted daily limits. Rescreening starts after 23 hours; the last clear evidence remains usable only until its 24-hour expiry, so a successful scan can refresh evidence without a routine daily outage. If checks remain pending or fail at expiry, paid delivery stops until they clear. Clear URL results automatically change eligible pending revisions to `approved` and write a `system:auto-publication` audit entry. Unsafe URL results reject publication; banner validation only covers file integrity and format. Manual admin approval is not supported; administrators can still reject or suspend immediately, and automation excludes those states and uses conditional updates so it cannot undo a concurrent emergency action. Suspension retains paid inventory and does not cancel billing.

Serving: up to ten approved paid banners in the English homepage row, plus one rotating banner on explicitly opted-in English guide article pages, at >=1280px. Empty homepage boxes are invitations, not measured impressions or guaranteed available inventory. Tool/editor, payment/account and error surfaces do not mount paid units. Mobile shows empty invitations only; paid banners are excluded. Premium suppresses the complete homepage row and guide unit. Server additionally validates eligible path, same-origin request/referrer, session/Premium status and known automation/prefetch headers. Rotation is least-recently-served across eligible campaigns; it is fair selection, not an impression guarantee. First-party random permits expire after ten minutes. Impressions require a loaded image >=50% visible in a foreground desktop tab for >=1 second; server verifies permit age and single use. Clicks require a prior impression and single-use permit. Daily counters retain campaign/day only. Permits contain no visitor ID/IP/UA and are pruned. Like any browser measurement, this cannot prove human attention or eliminate sophisticated forged clients.

Screening provider calls use the existing shared PostgreSQL rate limiter: at most 100 Web Risk lookups, 20 new Cloudflare scans, and 100 Cloudflare result reads per UTC day across all processes. Failed requests also consume the allowance. Exhaustion prevents the provider call, records `screening_daily_limit` in the review findings, and keeps the campaign unpublished. A pending scan is polled at 1, 2, 5, 10 and 15 minute intervals without new scan submissions; transient failures use bounded backoff up to six hours. These application limits do not configure a billing-account spending cap or cover unrelated usage in the same provider account. The database concurrency regression confirms that 21 competing scan submissions invoke the provider at most 20 times.

## Required staging configuration (not configured by this implementation)

Run `pnpm db:migrate` explicitly against the **staging** Neon database, using the existing secret configuration. Never point a staging runtime at production data, storage, Dodo keys or backend services.

Railway staging environment:

| Variable | Value / purpose |
| --- | --- |
| `SPONSOR_RUNTIME_ENABLED` | `true` only after migration and staging configuration |
| `SPONSOR_CHECKOUT_ENABLED` | `true` only after sandbox qualification; database admin toggle is also required |
| `SPONSOR_ADMIN_USER_IDS` | Your verified Better Auth user ID; comma-separated, no wildcards |
| `SPONSOR_CF_ACCOUNT_ID` | Verified account ID above |
| `SPONSOR_CF_ANALYTICS_TOKEN` | Least-privilege account Analytics Read token capable of the verified GraphQL queries |
| `SPONSOR_CF_SCANNER_TOKEN` | Token with account URL Scanner permissions |
| `SPONSOR_WEB_RISK_KEY` | Restricted Google Cloud key with Web Risk API enabled |
| `SPONSOR_DODO_PRODUCT_ID` | Dedicated **test** recurring USD $39.99 monthly product with a three-year term; no trial/discount/PPP |
| `DODO_PAYMENTS_ENVIRONMENT` | Existing `test_mode` |
| `DODO_PAYMENTS_API_KEY`, `DODO_PAYMENTS_WEBHOOK_KEY`, `DODO_BUSINESS_ID` | Existing staging Dodo test account credentials; signed events go to existing `/api/dodo-webhook` |
| `AUTH_EMAIL_PASSWORD_ENABLED` | Existing `true` if email/password sign-in is desired |
| `AUTH_EMAIL_SENDER_URL`, `AUTH_EMAIL_SENDER_API_KEY`, `AUTH_EMAIL_SENDER_FROM` | Existing transactional-mail setup. Existing sender validator requires an `iloveimg.fun` sender domain; this change preserves that contract. |
| Existing `BETTER_AUTH_*`, `DATABASE_URL`, `IMAGE_STORAGE_*`, gateway secrets | Reused; separate staging resources only |

No credentials belong in browser `PUBLIC_*` variables. Do not grant admin rights based on a client-supplied ID. Sign in, read `user.id` from your own `/api/auth/get-session` session (or existing account tools), and set your server allowlist. The frontend account's email is not an authorization key.

The admin screen exposes emergency suspend/reject actions, global delivery/checkout toggles, opted-in demand, notification action, job status and webhook/unknown-checkout failures. It has no campaign-approval action. Lists are deliberately bounded (200 campaigns/waitlist entries, 100 failures); full history remains in PostgreSQL. Unknown checkout outcomes without a returned session ID need manual provider support/dashboard reconciliation. They cannot be force-released in the UI. Terminal subscribers may reserve again; current-attempt fencing prevents late events for a previous subscription from replacing the new one. No automatic refunds are performed; use the Dodo portal/support process after reviewing a billing error.

Waitlist uses the account's verified email and explicit opt-in, unique per account/email. Joining never creates a checkout. Admin-triggered notifications are limited to ten opted-in, not-yet-notified entries and only allowed when a position is available. Delivery uses the existing mail sender and includes an unsubscribe link. The link opens a confirmation action; unsubscribe is POST with origin protection. A notification is neither a reservation nor a charge.

## Qualification and release

- `TEST_DATABASE_URL` must be an explicit loopback test database with `application_name=premium-test`.
- `pnpm test:sponsorship`: real PostgreSQL migration/concurrency, signed webhook, idempotency, lifecycle, portal/Premium checks, waitlist and traffic tests plus pure security/parser regressions.
- `pnpm test:e2e:sponsorship`: desktop/mobile UI, stale/unavailable metrics, sold-out CTA, login/noindex and placement behavior. Browser traffic in this suite is mocked; it does not prove configured external service behavior.
- Existing `pnpm verify:prepush`, build, SEO/output, localization and tool suites remain required. New suites are added to staging CI.
- Before enabling staging checkout: configure and exercise Scanner and Web Risk with safe/malicious/redirect examples; exercise valid and invalid banner format, dimensions, animation, size and decoding cases; verify private storage and banner processing; configure the test product and signed Dodo endpoint; complete hosted sandbox payment, cancellation, renewal failure, expiry and reconciliation flows; verify mail and unsubscribe delivery. These external qualification steps are untested until credentials are supplied.
- Before any production change: verify the live product and webhook, screening credentials and quotas, private storage access, applied migrations, runtime flags and exact service provenance. Obtain explicit approval and deploy the API before exposing the website checkout.
