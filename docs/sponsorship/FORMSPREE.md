# Formspree staging inquiries

The owner's existing Formspree account now has a separate `SafeImageTools staging` dashboard project (`3129760820183957411`) and sponsorship inquiry form (`myeeapjd`). Its public endpoint is `https://formspree.io/f/myeeapjd`; the form ID is not an API secret.

The project accepts submissions only from `safeimagetools-staging.raghu250407.workers.dev` and its subdomains. The form's built-in Formshield spam filter is enabled. No paid upgrade, CAPTCHA service, extra SDK or sending API key was added. The owner's already-linked email is the configured notification recipient; the unrelated portfolio form is unchanged.

`SponsorInquiry.astro` renders only in staging builds of the English `/advertise` page. It sends an email address, a short question and an empty honeypot using an ordinary HTML POST. It loads no Formspree scripts, makes no third-party requests before submission, and displays the provider privacy disclosure. Formspree handles the submission result on its hosted page. The configured Formspree submission archive is enabled; requests are stored there and emailed to the owner. No banner, account token, payment information or campaign approval is sent through this form.

Formspree is an inquiry relay, not the app's transactional sender. It does not configure `AUTH_EMAIL_SENDER_*`, authenticate advertisers, send password resets or send later slot-availability alerts. Campaigns still use the existing authenticated submission/moderation flow, and the Neon waitlist retains its own opt-in/unsubscribe state. Those email delivery qualification gates remain open.

Browser regression tests intercept the exact Formspree endpoint locally and verify the native POST payload, hosted success navigation and absence of third-party scripts on desktop and mobile. They do not submit real email or consume provider submission quota. Actual Formspree receipt/email delivery is not yet qualified.

On 7 November 2026, the complete `pnpm verify:prepush` exited zero with the French review build enabled and the isolated loopback test database. This includes type/lint, logic, SEO, build/content/localization, monetization, sponsorship database and browser tests, image formats/utilities, small-screen and WebKit checks, runtime/staging regressions and staging Wrangler dry run. Sponsorship browser coverage passed 21 cases with one desktop-only case explicitly skipped on mobile. The existing opt-in real-model golden fixture remains unconfigured. The focused inquiry test also passed separately on desktop and mobile. No source dependency was added or changed.

## Related staging operations

The owner created Dodo sandbox endpoint `ep_3LmOEksuWESZ5ySXcXsBrRUWQS4` for `https://safeimagetools-staging.raghu250407.workers.dev/api/dodo-webhook`. It is enabled in Test Mode for 25 payment, subscription, refund and dispute event types; no delivery attempts were shown at inspection. The owner replaced the pending Railway webhook key, and a private comparison confirmed it matches this endpoint's signing secret. The secret was not rotated or committed to source.

The pending Railway restart retry limit was corrected from invalid `0` to `1` with the owner's approval. The Web Risk key was then saved successfully into the pending staging patch, confirmed by the Railway API. An earlier UI save had been rolled back by validation; it was not configured in the running environment.

The saved pending patch contains the bounded staging launcher, retry limit, existing image idle-sleep variable, Web Risk key and Dodo signing key. It has not been applied or deployed. Runtime, checkout and ad delivery remain disabled. The two scoped Cloudflare token drafts still require the requested credential-creation confirmation; no token was issued by this work. Production and main remain untouched.
