# Setup and scope handoff — 2026-10-10

## Authoritative changes

User deferred company SSO/OIDC and live email delivery. Initial release uses Google; email/password is local/test-only until its server capability flag and verified sender configuration are enabled. Keep email verification and safe explicit linking; never replace delivery with logs or expose verification links in production.

README now separates local completion from release completion. Finish each spec's locally executable implementation/tests before the next. Missing external credentials or real-provider tests do not stop subsequent local implementation. They block release. Historical evidence stays intact; do not claim deferred checks passed.

Active SSO plugin/config/routes/UI and its direct dependency have been removed. The email sender now exposes a generic HTTPS contract; no production sender is selected, and test capture remains test-process-only. Do not rewrite checksummed migrations already applied to a database.

## Verified Vercel identity

Computer Use verified the signed-in dashboard and project domain settings:

- Team: `some1uknows-projects` (Hobby displayed).
- Project: `fast-edit-fully-client-side-image-editor`.
- Repository: `Some1Uknow/iluvimg`.
- Project URL: https://vercel.com/some1uknows-projects/fast-edit-fully-client-side-image-editor
- Domains URL: https://vercel.com/some1uknows-projects/fast-edit-fully-client-side-image-editor/settings/domains
- Domain settings show `iloveimg.fun` redirects 308 to `www.iloveimg.fun`; `www.iloveimg.fun` and `fastedit.raghav.codes` target Production.

Earlier evidence that no matching project or domain exists reflects the agent's accessible tooling/account lookup, not the actual browser dashboard. Do not search only for a project named iLoveIMG or create a duplicate website project.

No Premium deployment or infrastructure was provisioned by this scope update. No credentials were created. The conditional $50.25 estimate is not an approved purchase or chosen architecture; no permanent second database or paid email plan is authorized by that estimate.

## Subsequent explicit sender decision

User selected: defer live email/password; test locally and launch Google first. Follow the AUTH_EMAIL_PASSWORD_ENABLED contract in README. Email delivery is not a blocker for the Google-only launch; live email routes must remain disabled.

Google Cloud browser opened a neutral project inventory; no clearly named image-site OAuth project was listed. A new project form is prepared as `iluvimg-auth`, but creation was rejected by automatic approval review because a new persistent project was not specifically authorized. It was not created. Reading OAuth clients in the console's default unrelated project was also rejected; no unrelated OAuth client details were inspected. No credentials or billable resources were created.

## Google project created — subsequent user authorization

The user explicitly approved creating `iluvimg-auth` without billing. Computer Use submitted creation and verified Google Auth Platform shows project `iluvimg-auth` and "Google Auth Platform not configured yet". No billing account was attached or paid service created.

Project URL: https://console.cloud.google.com/auth/overview?project=iluvimg-auth

Consent setup is prepared with app name `iLoveIMG` and the existing signed-in account selected as support contact. The wizard is at Audience. Internal is unavailable for this account. External is described by Google as testing mode, restricted to explicitly added test users. Automatic approval review rejected selecting External because it changes the audience/access boundary and requires specific authorization. No OAuth client was created and no credentials were generated or installed. Consent configuration is not complete.

Next steps: authorize External testing audience; finish contact/policy consent; prepare a Web application OAuth client with local callback http://127.0.0.1:4345/api/auth/callback/google and live callback https://www.iloveimg.fun/api/auth/callback/google, plus an exact staging callback once a stable staging host is selected. Credential creation or secure installation may require user handoff under computer-use rules. Never store secrets in this evidence file.

## Google OAuth credentials supplied by user

User created the web OAuth client and downloaded its JSON into `src`. The JSON was untracked. It has been moved to `.secrets/google-oauth-client.json` with owner-only file permissions; `.secrets/` and Google credential JSON patterns are ignored by Git. `.env.google.local` contains the server-only GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET, also ignored and owner-only. Secret values were not printed. A content scan found no client secret in `dist` or `public` at this time.

Validated registered callbacks: http://127.0.0.1:4345/api/auth/callback/google and https://www.iloveimg.fun/api/auth/callback/google. No staging callback was supplied. These files are LOCAL configuration only and are not installed in Vercel. A later local success is recorded below.

## Local Google consent completed — 2026-10-10

The user continued the Google consent flow in visible Brave. The real local `dev:premium` runtime returned through the registered localhost callback to `/account`; the account page showed a verified Google method and sign-out. The disposable database held one user, one session and one Google link at the time of verification. An earlier local cancellation was also confirmed. OAuth credentials, tokens, account identifiers and screenshots containing personal account details were not retained. This verifies the local real-provider journey only. Production callback/cookie behavior and a staging callback remain release gates.

For real local Google testing, load `.env.google.local` explicitly into the server process (Node's env-file support or the existing supported loader), alongside local database/auth configuration. Do not assume Astro loads this custom filename. Never load these credentials into a PUBLIC_ variable. The existing deterministic test harness sets fake Google values; inspect and adjust its explicitly real-provider development path before claiming a real OAuth test. Preserve fake provider behavior for deterministic tests.

## Local OAuth evidence — 2026-10-10

`pnpm dev:premium` now loads `.env.google.local` explicitly and starts the real local API/static runtime without test credentials or mail capture. A separate disposable PostgreSQL database was migrated for this run. The real Google flow reached the account chooser and consent screen, then cancellation returned to the local sign-in page with an actionable message. A successful consent/login was not completed; do not report the Google login as verified. See [Spec 1 completion evidence](01-completion.md).
