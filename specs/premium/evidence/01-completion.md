# Specification 1 — completion evidence

Updated: 2026-10-10, after the Google-only initial-release decision.

## Verdicts

- **Local: PASS.** The scope-adjusted account runtime, migration checks, email-enabled integration flows, disabled-email route matrix, Google-only UI, production-origin build, and desktop/mobile browser checks pass.
- **Release: OPEN.** This local run verified real Google consent success and cancellation. Staging and production callback/Secure-cookie behavior, database connection capacity, and the release cost inventory remain unverified. These are release gates and do not block local Spec 2 work.

## Implementation and scope

Better Auth owns database-backed sessions, Google OAuth and local/test email-password flows. The server returns only `{google,emailPassword}` capability booleans. `AUTH_EMAIL_PASSWORD_ENABLED` defaults off and turns on only in the test harness or in production with the generic HTTPS sender URL, API key, verified site sender, and explicit flag. Disabled signup, sign-in, verification, recovery/reset, change-password, change-email, and set-password routes return 403 before account, rate-limit, or mail work. Static auth UI waits for this endpoint and hides unsupported controls when email is disabled.

Active company SSO/OIDC configuration, callback routes, client plugin, UI, policy helper/test, and direct dependency have been removed. The existing `ssoProvider` table remains in `001-auth.sql` to preserve the applied migration checksum. No migration was edited during this scope update. The Resend-specific sender was replaced by a generic HTTPS sender contract. Test mail capture is installed only in the test process and uses an `.invalid` endpoint that production configuration rejects.

`dev:premium` starts the real local API/static harness and explicitly loads ignored `.env.google.local`; deterministic fake provider values remain isolated in `tests/support/premium-server.mjs`. Local Google callback: `http://127.0.0.1:4345/api/auth/callback/google`. Google credentials were not printed or copied into build output. Both the credential file and `.secrets/` directory are ignored; the files remain owner-only.

## Local checks

| Command | Result |
|---|---|
| `pnpm check` | PASS — 170 files, 0 errors/warnings/hints at the latest build |
| `pnpm lint` | PASS |
| `TEST_DATABASE_URL=postgresql://postgres@127.0.0.1:55432/premium_test_scope_20261010?application_name=premium-test pnpm test:premium:01` | PASS — 13 tests; disposable loopback PostgreSQL database |
| `TEST_DATABASE_URL=postgresql://postgres@127.0.0.1:55432/premium_test_scope_20261010?application_name=premium-test pnpm test:e2e:premium:01` | PASS — Chromium desktop, WebKit 320px, and Google-only capability UI checks |
| `PUBLIC_SITE_URL=https://www.iloveimg.fun pnpm build` | PASS — check, lint, 91 logic tests, 12 SEO tests, 70 static routes and content/output checks |
| `DATABASE_URL=postgres://postgres@127.0.0.1:55432/premium_test_google_resume_20261010?application_name=premium-test pnpm db:migrate` | PASS — applied all five additive migrations to a separate disposable database; the existing `001-auth.sql` checksum remains `89f333a76c3bae3af88e9e6234210ffeb293314b1e812a2f6de5b1551b83e334` |

Browser evidence:

- [Email-enabled signup — Chromium](01-a12-chromium.png)
- [Email-enabled signup — WebKit 320px](01-a12-webkit-320.png)
- [Google-only UI — Chromium](01-google-only-chromium.png)

Google-only browser checks confirmed that signup, recovery, and reset pages expose no email/password fields or links, sign-in offers Google, and the account view hides email/password changes while retaining sign-out.

## Real provider evidence

The real local dev process loaded the ignored Google credentials, used a temporary local auth secret, and completed the registered `http://127.0.0.1:4345/api/auth/callback/google` flow in visible Brave. After the user continued the consent, Google returned to `/account`; the page showed a verified Google method and sign-out, confirming that the browser session was accepted. The disposable database contained one user, one session and one Google account link at verification time. No personal account details or OAuth tokens were retained in evidence. An earlier visible run also verified consent cancellation and the app's actionable cancellation message. This is real local-provider success and cancellation evidence. Because the local callback uses HTTP, this run does not verify HTTPS Secure-cookie behavior. No staging/production callback was attempted and no deployment occurred.

The deterministic Google integration tests in A08 remain fake-provider tests. They cover state/token validation, explicit linking, stable user ownership, and conflict rejection; they do not count as real-provider evidence.

## Remaining release gates

- Verify real Google success/cancellation and Secure-cookie behavior on staging and production. No staging callback is registered yet; local OAuth success and cancellation are verified.
- Install server-only Google/Auth/database variables in the correct Vercel project, then verify deployed callback, secure cookies, and no-store behavior. No deploy was performed.
- Verify the selected PostgreSQL provider's connection ceiling/pooling against the Vercel plan and expected concurrency.
- Finish the shared monthly cost inventory and provider-specific release budget before launch. No production email sender is selected; email remains off and is not needed for the initial Google-only release.

No paid resources, provider plans, live charges, or deployments were created. Changes remain uncommitted.
