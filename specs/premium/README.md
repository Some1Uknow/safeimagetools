# Premium implementation specifications

## Initial release scope — user decision, 2026-10-10

Initial live release is Google sign-in only (Gmail and other Google accounts). Email/password remains implemented and tested locally, but is disabled server-side and hidden from production UI until a real sender is configured and verified. Company SSO/OIDC and live email delivery are outside the initial release scope.

Use one server-only `AUTH_EMAIL_PASSWORD_ENABLED` flag, false by default. Permit true only in the local test harness or with a configured real production sender. Gate email signup/sign-in, verification/resend, password recovery/reset, email change and set-password routes at the server, not only in the UI. Reject disabled mutations before account/mail work. Allow existing Google sign-in, sessions, sign-out and explicitly authenticated Google linking. Do not mark submitted email addresses verified or enable implicit email-based account merging. Return only safe sign-in capability booleans to the frontend, never credentials. Production UI shows Google alone; remove password/reset links and unsupported email controls while the flag is off. No test sender or captured links in deployed runtime.

Local test matrix must cover both email-enabled flows with test-process capture and Google-only configuration with email routes denied and UI hidden. Initial live acceptance tests require real Google success/cancel/link/session/cookie behavior, not live email delivery. Later enabling email/password requires real delivery/recovery verification before changing the flag.


Status: Local implementation and evidence for Specs 1–5 pass. Real local Google consent success/cancellation is verified; active SSO configuration and dependencies are removed while the applied SSO table remains in migration history. Production/provider/capacity/cost checks remain release gates. See [setup handoff](evidence/setup-handoff.md) and the [Spec 5 release evidence](evidence/05-completion.md).

Scope: one Dodo subscription for `/background-remover` and `/blur-background`, with existing ordinary batch tools connected to that same account. “Blue image” is interpreted as Blur Background. No payment-provider migration.

## Sequence and stopping rule

| Order | Specification | Local completion required before proceeding |
|---|---|---|
| 1 | [Accounts and runtime](01-accounts-and-runtime.md) | Local account flows, migration/integration/E2E evidence, and visible local Google success/cancel |
| 2 | [Subscriptions and access](02-subscriptions-and-access.md) | Local lifecycle API/tests, deterministic provider coverage, access checks and account E2E evidence |
| 3 | [Image processing and costs](03-image-processing-and-costs.md) | Local outputs, allowance accounting, fixture-quality review, and measured cost decision |
| 4 | [Tool and account experience](04-tool-and-account-experience.md) | Local browser purchase-to-HD journeys, shared batch access, full browser matrix, and visible Brave smoke |
| 5 | [Live release and operations](05-live-release-and-operations.md) | Local fail-closed controls, cost decision and runbook; staging and provider acceptance remain release gates |

Implement one specification at a time. Advance when its locally executable implementation and local tests pass. Missing credentials, real-provider tests, deployed callback checks, and provider capacity/cost verification are deferred RELEASE gates; they do not block local implementation of the next specification. Record separate local and release verdicts. Never mark a mock as a provider pass. Do not launch Premium until every applicable release gate passes. This rule overrides conflicting sequencing text elsewhere in these specs. Do not repeatedly recheck unchanged missing configuration.

For each specification maintain `specs/premium/evidence/NN-completion.md` with changed files, commands and results, staging checks, screenshots/traces, open issues, and a completion verdict. Never store credentials, raw payment payloads, customer emails, or uploaded images in source control. Sensitive quality fixtures must be approved for retention; existing public test fixtures are suitable.

## Fixed decisions

- Keep the public Astro site static on Vercel. Add same-origin runtime API handlers using the existing root `api/` deployment pattern. Do not convert all pages to SSR just for authentication.
- Better Auth owns users, linked accounts and sessions; the existing Dodo SDK owns provider calls; our database owns application access and usage. Do not install the Dodo Better Auth plugin in v1: its extra checkout/customer/usage routes and callback semantics add restrictions we would otherwise have to duplicate.
- Use PostgreSQL and parameterized SQL for application tables. Use Better Auth's documented PostgreSQL adapter and generated auth schema. No extra ORM; use the supported pg adapter.
- PostgreSQL inbox/job tables provide durable work. One Railway background service starts in specification 2 for billing recovery; specification 3 adds one supervised image child process. No Redis, paid cron requirement, event bus, generic workflow engine or extra worker deployment.
- A dedicated Railway background service handles bounded maintenance and image work. Its parent handles database/billing work; its child alone loads the model. Never load the model into both processes. Do not merge this service into `mcp-app`.
- Use one private Railway S3-compatible bucket, direct bounded browser uploads and short-lived downloads. No public HD output URLs, image proxy through Vercel, multipart uploads or object versioning in v1.
- One Premium offer, monthly/yearly billing, identical permissions. Approved prices: USD 1.99/month and USD 19.99/year. Display the yearly plan as USD 1.67 per month, billed annually at USD 19.99. No introductory promotion.
- Initially 200 successful AI jobs per entitlement month, shared between the two tools. Ordinary local batch operations do not consume this allowance. Preview processing consumes resources and has a separate free budget.
- V1 sign-in: Google (including Gmail accounts) and email/password in local/test mode. Company SSO/OIDC, SAML, SCIM and team features are deferred. Remove SSO plugin initialization and SSO UI/routes from the active implementation; preserve already-generated migration checksums rather than rewriting applied migrations. Verification/recovery require the generic HTTPS sender configuration before live email/password can be enabled. Do not bypass verification or account-linking safeguards.
- No claimed 4K enhancement. HD preserves supported source dimensions; preview has reduced dimensions, identical framing and subject treatment.

## Current repository facts

- `astro.config.ts` has `output: "static"`.
- `api/_lib/batch-pass.ts` requires a non-recurring USD 9.99 product and license entitlement.
- `api/dodo-webhook.ts` verifies raw signed payloads but delegates to Batch Pass logic.
- `lib/batch/pass-client.ts` stores seven-day signed purchase receipts in browser storage.
- `lib/batch/limits.ts` allows five free/100 paid images per ordinary batch.
- `components/PortraitAIImageTool.tsx` currently processes images locally; remover and blur use different model/output settings.
- `mcp-app/railway.json` describes a separate MCP application, not the new inference deployment.
- Existing Playwright tests normally use a static file server. That cannot validate auth, checkout, or worker behavior.

## Verification policy

Use node tests for transitions, allowance boundaries and validation; integration tests against disposable PostgreSQL for transactions and worker recovery; Playwright against a real local API runtime for account and purchase journeys. Provider fakes are permitted for deterministic failure tests, but cannot replace real Google and Dodo sandbox checks required before release. Live charges occur only in specification 5 with an authorized test purchaser.

Required product browser coverage: desktop Chromium, Firefox and WebKit; mobile Chromium and WebKit; a 320px viewport; an actual visible Brave smoke test for the image tools because of the prior dropdown renderer crash. Run narrow checks during development. Full browser product coverage is required at specification 4/5; specifications 1/2 use desktop Chromium plus mobile WebKit for their flows, and specification 3 uses an API harness plus its visible-browser quality smoke. Do not run unrelated full browser matrices on every small edit. Preserve existing SEO/static build verification and ordinary batch behavior.

## Sources and version checks

Read the installed package contracts before implementation; pin compatible stable releases and commit the lockfile. Better Auth and the existing Dodo SDK are independently versioned; verify their installed Node contracts rather than installing unrestricted `latest`. The Dodo Better Auth adapter was evaluated but is not part of the selected v1 implementation.

- https://docs.dodopayments.com/developer-resources/better-auth-adaptor
- https://docs.dodopayments.com/features/subscription
- https://docs.dodopayments.com/features/customer-portal
- https://docs.dodopayments.com/developer-resources/webhooks
- https://better-auth.com/docs/authentication/email-password
- https://better-auth.com/docs/concepts/users-accounts
- https://better-auth.com/docs/plugins/sso
- https://railway.com/pricing
- https://docs.railway.com/storage-buckets/billing

## Gate ownership

No user approval is required for ordinary local implementation and reversible verification already within scope. External account access, missing credentials and deployment permissions are practical dependencies, not reasons to invent an approval flow. Report any actual platform approval restriction verbatim and identify the blocked action. Never mark an external check passed from a mock.

## Authoritative contracts and cost controls

Read [CONTRACTS.md](CONTRACTS.md) before any implementation. API/library contract exceptions are explicit there; never wrap Better Auth responses in our custom JSON envelope. Its API shapes, limits, counters and budget semantics override earlier prose defaults. Do not invent alternate response envelopes, add hidden service subscriptions, or loosen limits to make a failing test pass. All limits are initial engineering defaults, not measured performance or a guarantee of a maximum invoice.

Each specification contains a numbered execution checklist and test IDs. Add the named package scripts during that specification; commands are target contracts, not claims that those scripts exist today. Evidence must distinguish a locally passing test from a deployed/provider check.

Review record: [REVIEW.md](REVIEW.md). This records the flaws fixed in the first draft and the unavoidable remaining external dependencies.
