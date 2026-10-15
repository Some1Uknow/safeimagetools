# Specification 4 — Tool, checkout and account experience

## Initial release scope — user decision, 2026-10-10

Initial live release is Google sign-in only (Gmail and other Google accounts). Email/password remains implemented and tested locally, but is disabled server-side and hidden from production UI until a real sender is configured and verified. Company SSO/OIDC and live email delivery are outside the initial release scope.

Use one server-only `AUTH_EMAIL_PASSWORD_ENABLED` flag, false by default. Permit true only in the local test harness or with a configured real production sender. Gate email signup/sign-in, verification/resend, password recovery/reset, email change and set-password routes at the server, not only in the UI. Reject disabled mutations before account/mail work. Allow existing Google sign-in, sessions, sign-out and explicitly authenticated Google linking. Do not mark submitted email addresses verified or enable implicit email-based account merging. Return only safe sign-in capability booleans to the frontend, never credentials. Production UI shows Google alone; remove password/reset links and unsupported email controls while the flag is off. No test sender or captured links in deployed runtime.

Local test matrix must cover both email-enabled flows with test-process capture and Google-only configuration with email routes denied and UI hidden. Initial live acceptance tests require real Google success/cancel/link/session/cookie behavior, not live email delivery. Later enabling email/password requires real delivery/recovery verification before changing the flag.


Status: LOCAL PASS — both image journeys, Premium HD, shared account allowance, batch access, responsive browser coverage and visible Brave smoke pass locally. RELEASE OPEN — provider purchase/portal and deployed storage/capacity checks remain outstanding. Specification 3's locally executable scope is complete. Follow [shared contracts](CONTRACTS.md). No live sale until Spec 5 acceptance passes.

## First-draft critique and correction

The draft offered both buttons and radio selection, both hosted and overlay checkout, and continuous server slider updates. It left repeated polling, failed upload replacement, cross-device guest restoration and provider-confirmation timing open to interpretation. V1 uses two action buttons, hosted redirect only, local low-res slider compositing, bounded polling, explicit pending-upload cancellation and same-browser guest claim. A job owned by a signed-in account restores across devices; an unclaimed guest job does not.

## Feature contract

One upload produces a useful free preview; Premium unlocks authorized original-resolution PNG downloads. Both actions share the same account and allowance. Sign-in/hosted checkout returns to the same unexpired owned job; ordinary batch processing stays local. No additional quality modes, format choices, image gallery or checkout presentation styles in v1.

## Exact files and sequence

1. Create `lib/image-client.ts` with typed shared API envelope; AbortController, generated operation UUIDs, finite polling and safe errors. Use the same contracts as API, no alternate endpoint names/envelopes.
2. Replace local inference path in `components/PortraitAIImageTool.tsx` with create → direct POST upload → submit → status. Keep input validation hints but server remains authoritative. Remove Fast/Quality dropdown and browser model imports from these two tools only.
3. Add `components/DownloadOptions.tsx` with Preview and HD action buttons. Use existing SVG icons or named Lucide imports. No resolution radio/menu/native details behavior; no technical model text.
4. Add local blur compositing from scaled original+mask and a shared strength function. No server call per pointer move. HD action POSTs render only for selected strength; same settings reuse render. Honor at most three server variants; all local slider changes remain available. After quota, show that preview changes are available but another HD variant cannot be generated for this job.
5. Add `components/PremiumDialog.tsx` and `/pricing`: one monthly/yearly toggle, accurate due-today and renewal text, hosted Dodo redirect only. Keep price source server config so display cannot drift from validated provider products.
6. Add `/billing/success` static shell: session lookup, own attempt reconciliation and safe return to tool/account. No success URL privilege. Update `/account` with billing/usage and portal action.
7. Connect `components/batch/BatchProcessor.tsx`, `lib/batch/types.ts`, `lib/batch/limits.ts` to shared account access. Preserve processing/archive limits and all five/100 file behavior. Remove new one-time purchases; preserve audited legacy restoration without giving legacy HD access.
8. Update tool metadata/FAQs/privacy/terms and static validators. Preserve indexable public pages. Remove unused browser model assets/dependencies only after `rg` confirms zero remaining usage and bundle/build tests pass. Do not delete assets serving an older deployed release before rollout is complete.
9. Add deterministic UI/E2E cases and required real sandbox journeys; inspect mobile and Brave. Write evidence.

## UI state machine

`empty → uploading → queued → processing → result`; `error` retains file/job context and displays retry/cancel action appropriate to server state. One pending job/owner. Upload or queued state supports Cancel using server cancel route; file input disabled while processing. Abort browser upload does not release server counters by itself. On network loss inspect existing job before retry; do not issue another create with a new key blindly. On ready/error allow a new image after server pending state resolved.

Status polling 3s initially, 10s after 30s, stops terminal/unmounted/hidden or at 10min; resume visible with one status request. Checkout confirmation every 5s up to 5min, reconciliation max once/30s as server allows. Account status fetch on page load, sign-in, checkout return and focus after ≥60s; never per slider render. Provider calls happen through bounded reconciliation, not arbitrary client polls. Prevent double clicks while request pending.

Plain status messages: Uploading…, Waiting…, Processing…, Your image is ready. On dependency outage: Could not process this image. Try again shortly. Limits show reset/retry time. Remove model size, GPU, CPU, worker/runtime and technical quality labels from the product flow. Input limits remain visible because they affect user choices.

## Download actions

Preview button: image icon, Preview, Free, exact dimensions. Click obtains owner-authorized preview URL and downloads PNG. HD button: download icon, HD, exact supported original dimensions, Premium badge. Lock for non-subscriber; check icon when paid access available. Checking account state is distinct from locked state; avoid upsell flash for subscribed users.

No 4K claim unless actual dimensions justify it, no upscaling promise. Dimensions shown derive server result, not raw untrusted upload metadata. Tiny input may not shrink every dimension; do not manufacture misleading larger HD.

HD click with Premium: authorize → queue/reuse HD render → finite status poll → fetch short-lived URL → download. If processing failed or usage render limit reached, show error without claiming download. No allowance consumed a second time. Link expiry retries authorization once, never reprocesses the image. Signed URL is not logged/analytics; use safe filename from a sanitized local basename, no server path leak.

## Sign-in and purchase continuity

Keep guest HttpOnly cookie and job ID in sessionStorage. HD signed out → show Google/email sign-in. Email verification link must remain in same browser or offer manual login in original browser; a different device cannot magically claim a guest cookie it never possessed. Explain this if needed; do not weaken ownership to recover it. Once claimed, signed account can fetch the job on another device within expiry. No cross-device gallery or permanent file library in v1.

After verified login, POST claim with guest cookie. On foreign/already-other-owner/expired job stop with correct message. If own subscription already active, skip checkout and download. Otherwise show pricing, require one approved plan slug and existing job reference as UI context only. Checkout attempt ownership comes from session, not context.

Hosted checkout success/cancel returns to allowlisted site route. Success page first checks server-confirmed access; then restores owned job and chosen strength. If provider is still pending, show Confirming your subscription… with finite retry, then account/help action. If image expired, subscription remains accurately active but prompt a new upload; do not extend file retention just because money was paid.

Prices: USD1.99 monthly and USD19.99 charged yearly. Display USD1.67 per month with “Billed annually at $19.99”. Show 16.3% yearly saving relative to twelve USD1.99 payments. Intro offer stays disabled. Tax treatment must match real checkout; do not call due-today amount exact where tax is still unknown. Display base + applicable tax note until provider checkout calculates final amount. No trial, immediate cadence switch or separate batch purchase.

## Account and batch

Account displays sign-in identity, verified state, plan, paid-through/renewal/cancellation date, remaining shared AI allowance and reset date. Manage billing opens fresh Dodo portal. No custom invoice/payment form, cancellation dark pattern or duplicate subscription sale. Expired accounts retain identity, billing history portal and free tool access.

Ordinary local batches are repeatable at five free/100 Premium files. Do not consume AI allowance for resize/convert/compress. Account access fetching controls UI, but no claim of tamper-proof client-only limits; server computational protection applies to AI. Legacy batch access only unlocks what was previously purchased. No changing unrelated batch output behavior to accommodate billing.

## Accessibility/analytics

Modal focus trapped/restored, Escape closes dismissible dialogs, labels/autofill/focus-visible errors, touch targets ≥44px, no overflow at 320px. Use accessible buttons and screen-reader live status only on meaningful transitions, not every poll. Respect reduced motion.

Use existing analytics/consent. Allowlist event + tool + plan + safe reason; no images/filenames/email/job capability/storage URL/session/payment details. Emit preview_ready once per job and subscription_confirmed once per transition. Analytics failure cannot block processing/billing. No new analytics SDK.

## End-to-end tests

| ID | Journey | Required result |
|---|---|---|
| U01 | Anonymous remover upload/preview/download | Real smaller decoded PNG; no HD bytes/URL in network |
| U02 | Blur slider 50 moves | Responsive local preview; zero extra inference/render API until HD action |
| U03 | Guest HD → email/Google → monthly sandbox purchase | Same claimed unexpired result, correct HD dimensions, one inference consumption |
| U04 | Blur strength selected → annual purchase → HD | Final chosen strength survives redirect; one model run; render matches selected settings |
| U05 | Subscriber fresh browser + batch routes | No duplicate sale; shared 200 balance; 100 ordinary batch files allowed |
| U06 | Cancel upload, login or checkout; refresh mid-request | Correct server state retained; no abandoned duplicate/new charge |
| U07 | Slow webhook/provider outage | Finite confirmation/recovery; never false unlock or infinite polling |
| U08 | Expired job/URL during purchase | Accurate subscription, explicit upload again; signing retry does not rerun inference |
| U09 | Attempt cap/success quota/render cap | Useful limit/reset message, no extra CPU, no automatic charge |
| U10 | Cross-device account and unclaimed guest | Account-owned job accessible; guest proof not bypassed on another device |
| U11 | Local entitlement tampering/foreign job | Protected download denied regardless of UI flags |
| U12 | Visible Brave, desktop and mobile/keyboard | Real downloads, no crashes, no details-selector regression, no 320px overflow |
| U13 | Local batch legacy/free/Premium | Existing resource/ZIP checks intact; legacy does not unlock AI HD |

Run primary complete journeys desktop Chromium/mobile WebKit; smoke Firefox, desktop WebKit/mobile Chromium, 320px and actual Brave. Real sandbox monthly/yearly required; deterministic mock failure tests additional. Assert network request counts and decoded files, not only button text. Add `test:premium:04`, `test:e2e:premium:04`; run existing relevant batch tests and production build.

## Completion gate

Apply README’s separate local/release gates. Passing local tests permits the next specification; missing real-provider checks remain documented release blockers.


All U01–U13 pass; no old mode/license/privacy copy on these two tool flows; network proves bounded work/private HD; sandbox checkout restoration and actual downloads verified. Evidence includes screenshots/traces, decoded dimensions/settings, request counts, unresolved provider checks (must be zero before release) and build exit code. No new paid service/library beyond approved dependencies. Spec 5 only after complete.
