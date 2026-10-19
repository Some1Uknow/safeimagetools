# Specification 1 — Accounts and runtime

> Deployment status updated 19 October 2026: Cloudflare serves the website and proxies API requests to the existing Railway production service. Google-only auth is deployed; public checkout is disabled. Use [the current runbook](RUNBOOK.md) for runtime IDs, deployment, flags and rollback. Older launch/resource-provisioning statements below are historical acceptance requirements, not instructions to recreate or reconfigure production. This repair adds no database migration and does not establish live payment acceptance.

## Initial release scope — user decision, 2026-10-10

Initial live release is Google sign-in only (Gmail and other Google accounts). Email/password remains implemented and tested locally, but is disabled server-side and hidden from production UI until a real sender is configured and verified. Company SSO/OIDC and live email delivery are outside the initial release scope.

Use one server-only `AUTH_EMAIL_PASSWORD_ENABLED` flag, false by default. Permit true only in the local test harness or with a configured real production sender. Gate email signup/sign-in, verification/resend, password recovery/reset, email change and set-password routes at the server, not only in the UI. Reject disabled mutations before account/mail work. Allow existing Google sign-in, sessions, sign-out and explicitly authenticated Google linking. Do not mark submitted email addresses verified or enable implicit email-based account merging. Return only safe sign-in capability booleans to the frontend, never credentials. Production UI shows Google alone; remove password/reset links and unsupported email controls while the flag is off. No test sender or captured links in deployed runtime.

Local test matrix must cover both email-enabled flows with test-process capture and Google-only configuration with email routes denied and UI hidden. Initial live acceptance tests require real Google success/cancel/link/session/cookie behavior, not live email delivery. Later enabling email/password requires real delivery/recovery verification before changing the flag.


Status: scope adjustment implemented locally; local integration, browser, production-origin build checks, and real Google success/cancellation pass. Release gates remain for staging/production callback and Secure-cookie verification, database capacity, and total cost evidence. External checks do not block Spec 2. Company SSO and production email delivery are outside initial scope.

## First-draft critique and correction

The first draft left session TTLs, email limits, local runtime and pool sizing vague; it allowed an extra ORM/pooler and SSO protocol choices. It even tested checkout eligibility before checkout existed. V1 now has explicit defaults, one database adapter, no billing calls at signup, deferred company SSO and exact auth-only test cases. SAML/SCIM/team billing are deferred.

## Feature contract

Users can sign up, verify their address, sign in with Google or email/password, reset/change their password, link Google while authenticated, view their account and sign out. Company OIDC/SSO is outside v1 scope. A single stable user ID survives linking and email changes. Public tools do not require login merely to view them. Email/password features in this contract are local/test-only until the capability flag is safely enabled.

Use Better Auth's supported cryptography, token validation and Node handler. Do not write custom password hashing, sessions, OAuth state or verification-token algorithms. Do not install the Dodo auth plugin or create Dodo customers here.

## Exact files and implementation order

Complete each numbered task before moving to the next; use one module per responsibility, not one per trivial helper.

1. Inspect `package.json`, `vercel.json`, `astro.config.ts`, existing `api/_lib/http.ts`, header behavior and static test server. Record installed/selected Better Auth and `pg` versions in completion evidence; pin compatible stable releases with lockfile. Existing Dodo dependencies stay unchanged.
2. Create `api/_lib/db.ts`: one lazily initialized `pg.Pool`, max 1 connection/API instance, 3s acquisition and 5s SQL timeout. Worker configuration comes later. Use valid TLS; no `rejectUnauthorized:false`. If provider needs a pooled connection URL, use its supported URL rather than deploying an extra PgBouncer service. Record provider connection ceiling and expected serverless concurrency; cannot launch when aggregate connections are unbounded/unproven.
3. Generate reviewed auth migration under `database/migrations/001-auth.sql` using the selected Better Auth CLI. Create `scripts/db-migrate.mjs` and `db:migrate` package script: transaction + schema lock + migration checksum table. Existing migration with different checksum fails. Runtime never applies migrations automatically. Local integration runs only on explicitly test-marked `TEST_DATABASE_URL`.
4. Create `api/_lib/auth.ts`: database-backed sessions, Google and email/password; explicit trusted origin. Session expiry 7 days, refresh/update age 24h. Verification TTL 1h, reset TTL 15min. Require verified email for normal email login. Google email verification rules follow validated provider claims; never set `emailVerified=true` from submitted client input.
5. Create `api/auth/[...all].ts` using the installed Better Auth Node adapter. Disable request body preprocessing if the adapter requires the raw stream. Prove multiple Set-Cookie values survive Vercel and local harness. Route accepts only documented methods/paths. Auth responses cannot be cached.
6. Create `api/_lib/email.ts` with a small generic HTTPS sender contract (`AUTH_EMAIL_SENDER_URL`, `AUTH_EMAIL_SENDER_API_KEY`, `AUTH_EMAIL_SENDER_FROM`) and test-process-only capture. Production email stays disabled unless the configured URL uses HTTPS, the sender address is on the verified site domain, and the provider is verified operationally. Never enable public email signup without working verification delivery. Provider request timeout 5s; at most one immediate retry with an idempotency key. Verification/resets use the token/link generated by Better Auth. Await delivery lifecycle correctly; no fire-and-forget serverless promise.
7. Configure distributed rate counters: signup 5/hour/trusted IP; sign-in 10/minute/trusted IP and 5/minute/account key; verification/reset 3/hour/address + 10/hour/IP; global auth-mail limit 100/day. Return the same reset response for known/unknown addresses. Allowance checked before sending; no automatic infinite resend. Document provider-native free/paid mail limits, keeping unexpected overage disabled where supported. Do not log addresses or links.
8. Create `lib/auth-client.ts`, `components/auth/AuthForm.tsx`, `/sign-in`, `/sign-up`, `/forgot-password`, `/reset-password`, `/account` pages. Reuse current React styles. Account shows identity, verified status, linked Google status and sign-out. No premature billing controls.
9. Google: exact local/staging/live callback URLs; use provider state and validated callback data. Linking is explicitly initiated by an authenticated user and requires verified identities. If another account already owns that identity, reject with recovery guidance; do not auto-merge databases by matching an unverified email.
10. Defer company SSO/OIDC. Remove active SSO configuration/plugin, registration routes and UI. Do not require an issuer, member allowlist or SSO test. Remove unused SSO dependencies when safe; retain applied migration/checksum history. Google remains a separate supported social sign-in method.
11. Build `tests/support/premium-server.mjs` using the Node adapter and same API path mapping as production, plus static build assets. No new web framework. Add `dev:premium`, `test:premium:01`, `test:e2e:premium:01` scripts and test mail capture accessible only through test process/injected dependency, never a production HTTP mailbox endpoint.
12. Run tests below, staging provider checks, and existing build checks; write `evidence/01-completion.md`.

## Return URLs and identity changes

Allow return path only `/background-remover`, `/blur-background`, `/account`, `/pricing` and existing batch routes. Preserve opaque job ID in sessionStorage as a navigation hint, not authority. Reject external/protocol-relative URLs, encoded bypasses and backslash host tricks. Auth cookie and guest cookie are separate; signing in must not erase the guest proof needed later.

Email change requires current-session/re-authentication and verification of new address through supported Better Auth methods. Password reset revokes other sessions. Google-only users cannot be told they changed a nonexistent password; offer supported set-password/recovery behavior only after verified ownership. Use 12-character minimum passwords and library limits; do not require invented character rules.

## Required environment

`DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, and `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` are required server-side. Production email additionally requires `AUTH_EMAIL_PASSWORD_ENABLED=true` and the three generic `AUTH_EMAIL_SENDER_*` values; the flag alone does not enable it. All values are server-only; never use `PUBLIC_` variables. Staging and live have separate secrets/DBs. Local callback is `http://127.0.0.1:4345/api/auth/callback/google`; live canonical callback is `https://safeimagetools.com/api/auth/callback/google`. Login pages remain static shells; account state comes from runtime capability/session responses.

## Tests — setup, action, expected result

| ID | Setup/action | Exact required result |
|---|---|---|
| A01 | Empty test DB; apply migrations twice | Auth tables created; second run no changes; tampered checksum fails |
| A02 | Signup email/password; attempt login before verification | One user; verification sent; login denied; no Dodo request |
| A03 | Follow captured verification; replay and expire link | First valid use establishes verified state; replay/expired link cannot establish new verification |
| A04 | Known and unknown reset addresses | Same status/public body; only eligible known account receives bounded mail |
| A05 | Reset password from valid link | Old password fails; new password works; previous sessions revoked; replay fails |
| A06 | Forge session/Origin; open hostile return URL | No account data/mutation; no external redirect |
| A07 | Sign in, reload, restart API, sign out | Session persists until sign-out; revoked session cannot read account |
| A08 | Link Google to verified account in both supported entry orders | One stable user; conflicting identity rejected; no unverified email takeover |
| A09 | Exhaust resend/IP/global mail quotas | No extra provider call; safe response; parallel requests do not overshoot |
| A10 | Real Google OAuth success/cancellation | Correct session; cancellation returns to login with actionable state. Record local, staging, and production evidence separately. |
| A11 | Scope-removal verification | No active SSO plugin, routes, UI, or direct dependency; preserve the applied `ssoProvider` migration history. |
| A12 | Mobile keyboard and password manager flow | Labels, focus/errors/autofill work; no overflow at 320px |
| A13 | Deploy through Vercel callback | HttpOnly/Secure/appropriate SameSite cookies round-trip; no cache leak |

A01–A09: deterministic/integration. A10/A13: real provider/deployment evidence; a local Google cancellation is not a staging/production success. A11: scope-removal verification. A12: Playwright desktop Chromium + mobile WebKit. Inject test clock for expiration tests; never change production clock. Snapshot schema count and provider call counts where required.

## Completion gate

All locally executable implementation and tests must pass before moving to Spec 2. A10/A13 and selected database/cost checks remain release gates. Run `pnpm test:premium:01`, `pnpm test:e2e:premium:01`, and `PUBLIC_SITE_URL=https://safeimagetools.com pnpm build`. Evidence includes commands/exit codes, exact callback paths, cookie checks, versions and current cost inputs. No secret/test helpers in production bundle. Do not release Premium while required external gates remain open.
