# Loading, account cache and final production completion

Status: implementation plan; not deployed. Keep the Premium-only release candidate isolated from unfinished batch and MCP changes. Production remains disabled until acceptance and provider gates pass.

## Observed causes

- PricingExperience renders its signed-out explanation whenever session.data.user is absent, including session.isPending. This causes the sign-in flash.
- PricingExperience never reads subscription status; existing subscribers see the purchase UI until the backend rejects another checkout.
- NavAccount pending state is an empty 44px span. It appears as a missing account control until hydration/session lookup completes.
- BillingSummary and the image tools fetch billing status separately; normal full-page navigation recreates client state. Better Auth already shares a client instance; measure requests before claiming duplicate session calls.
- Astro is configured output: static, with React client:load islands. Better Auth cookieCache is explicitly disabled. Current account APIs correctly use private, no-store.
- Database/function cold starts, region distance and the one-connection pool may contribute to actual latency. They are hypotheses until timings are recorded; do not increase pool capacity blindly.

## 1. Immediate and correct rendering

1. Keep an account icon visible from initial HTML. While identity is unknown, use a neutral icon and reserved dimensions, with an accessible loading label; do not render a fake signed-in account or Login/Sign up.
2. Pricing states must be explicit: loading identity; signed out; signed in with loading plan; free; paid; unavailable. Unknown identity must never be treated as signed out.
3. Known paid users see "You have Premium", current plan, renewal/cancellation date, remaining images, Manage subscription, and Continue editing. Hide new-purchase CTA and plan switch. Pending/on-hold/unresolved contracts route to billing management/check status, not another purchase.
4. Free users see current pricing. Signed-out users see public pricing, with sign-in instructions only after sign-out is established. Unknown/failed subscription checks offer retry and keep purchase unavailable until checked.
5. Loading must not replace the entire page: render static prices/benefits and stable controls immediately; skeleton only the personalized section. Reserve account and CTA dimensions to prevent layout shifts.

## 2. Shared data and bounded caching

Keep Better Auth as the authentication authority. Do not add Redis, a second auth system or an Astro SSR migration for this change.

- Create one small shared billing store/hook for Navbar, PricingExperience, BillingSummary and PortraitAIImageTool. Use React useSyncExternalStore for island subscriptions; no new query dependency is necessary.
- Key every billing entry and in-flight request by the current verified user ID. Share one in-flight request; discard responses from an older account generation after logout/account switch.
- Fresh billing display TTL: 30 seconds. Keep stale display data while one background refresh runs; a failed refresh must show its stale/unavailable state, not falsely declare the plan free. Do not extend freshness on failure.
- Optional same-tab sessionStorage: minimal display snapshot (user ID, plan, paid-through, remaining count, fetchedAt), maximum age five minutes. Never store session tokens, signed object URLs, email, provider credentials or upload data. Ignore malformed, expired, mismatched-account records. This is a UI hint, never permission to process/download/charge.
- First visit with no verified identity still uses a neutral placeholder. After Better Auth establishes the account, a matching saved billing snapshot may render immediately and revalidate if older than 30 seconds.
- Public prices already come from lib/premium-pricing.ts. Render them immediately; avoid fetching them just to know their amounts. Existing /billing/plans includes account-specific checkout eligibility and must not receive public CDN caching. Share its result or include eligibility/block reason in the existing private billing status response after authentication.
- Use at most one session refresh and one billing refresh per page/account transition. Verify this with network traces; Better Auth may already deduplicate session subscribers.
- Invalidate/refetch on confirmed purchase, cancellation/refund/dispute refresh, portal return, successful image admission/completion, login/logout and account switch. Use BroadcastChannel for logout/account changes across tabs, with focus/pageshow refresh as fallback. Preserve freshness checks and debounce focus events.
- All paid operations and checkout remain server-validated against current records. Keep private HTTP responses no-store; client display caching does not change that.
- Better Auth signed cookie caching is a possible later optimization if DB session reads dominate measured latency. Do not enable it globally in this first fix. Before enabling it, prove protected handlers bypass cache, session revocation/logout remains immediate, and cookie size/expiry is bounded.

## 3. Measure and prove the fix

Record cold and warm timings on the real staging host: HTML, JS hydration, session, billing status and catalog eligibility. Compare query time, function cold start, region placement and DB wakeup; separate network throttling from server execution.

Acceptance targets (targets, not current measurements): cached same-account plan renders on the first usable client frame; warm account/plan settles within one second on normal connections. Cold paths must always have an immediate stable placeholder, never false sign-in/free state.

Browser checks, desktop Chromium/Firefox/WebKit and mobile 320/390px:

- Delay session and billing responses by three seconds. Signed-in users never see sign-in copy; paid users never see an enabled purchase CTA.
- Same-account navigation/reload uses valid display cache and performs at most one billing revalidation. Expired cache revalidates; unknown account never borrows another account's snapshot.
- Logout, account switch, second-tab logout, expired session, storage unavailable, malformed cached data, background refresh failure and back/forward navigation.
- Purchase confirmation updates navbar, pricing and tool access together. Existing subscriber sees management; cancelled-but-still-paid retains access; ended cancellation permits a new plan; past-due/on-hold is never treated as a fresh free buyer.
- Refund or revoked access cannot download HD even if a cached paid card is visible. Backend denial immediately updates the UI.
- Image quota updates locally from confirmed server results and is refetched; concurrent edits cannot grant extra quota from cached counts.
- No layout overflow, false login flash, duplicate checkout request or account-data leakage. Track layout shift and network request counts.

Run strict candidate build, relevant logic/security tests and the complete Premium regression after wiring all consumers. Retain reproducible patch/manifest; preserve root Git index.

## 4. Complete remaining staging acceptance in the same release

Start a matching bounded staging worker only for active tests; stay inside the existing $0.50 ceiling. Keep billing processing alive through checkout acceptance; stopping the consumer while asking a user to pay caused the previous stranded-confirmation flow. Drain and verify the inbox before shutdown.

- New-price monthly and yearly purchases and yearly activation passed; repeat only if new billing changes require it. Verify the shared UI reflects the already-confirmed yearly plan.
- Complete hosted Remove Background and Blur HD downloads on the current yearly account: landscape, portrait and chosen blur strength; original dimensions; browser-only paid previews; zero paid preview storage objects.
- Actual failed renewal/grace/on-hold, cancellation, full refund and signed webhook replay/out-of-order handling. Provider dispute scenarios need supported sandbox evidence or an explicit outstanding release gate; local mocks are not provider acceptance.
- Demonstrate retained-object expiry/deletion, worker crash/restart recovery and billing backlog recovery. Test the checkout confirmation path with delayed webhooks, not only normal arrivals.
- Run a small bounded concurrency/load test; record memory, queue wait, errors and provider usage. If the authorized ceiling cannot support required evidence, record the specific budget gap rather than claiming completion.
- Stop the staging worker after tests and verify removal. Never touch the shared MCP service.

## 5. Production preparation and final release gate

1. Review the isolated Premium patch, including migration 007, and exclude secrets, unfinished batch work and MCP changes.
2. Confirm commercial hosting eligibility, actual payment fees and a production infrastructure budget. The staging ceiling does not authorize production spending. Validate economics at $1.99/$19.99 and 200 successful images/month; do not count future ads as current revenue.
3. Prepare production Google callback/consent configuration, separate verified-TLS database, migrations 001–007, private storage, cleanup schedule, pinned worker and production connection/memory limits. Test backup restore on the chosen DB version.
4. Prepare Dodo live merchant approval, API key, monthly/yearly product IDs and separate signed webhook. Configure live_mode explicitly and exact production origin. Keep checkout/processing flags off during preparation.
5. Billing needs continuous processing/reconciliation and alerts in production. The 900-second test launcher cannot be the production worker. Monitor dead events, backlog age, confirmation delay, image errors and spend; retain kill switches and rollback instructions.
6. Finish manual staging review with the user: account transitions, subscriber pricing, both image downloads, responsive layout, recovery, billing portal and cancellation details.
7. Present the completed evidence and any unresolved gates. Production deployment remains a separate final approval. Deploy disabled, verify live-host auth/storage/worker/webhook, then an explicitly authorized restricted live purchase/refund before opening checkout publicly.

Email/password, SSO, paid batch features and new infrastructure patterns remain outside this release. After the first settled live customer, optimize measured backend costs and evaluate free-user ads separately.

## 12 October cache and region completion

Shared billing display cache, subscriber pricing, loading/error states and Singapore function placement are implemented and deployed to Preview. Verification and remaining gates: [cache review](../../reports/premium-cache-2026-10-12/STATUS.md). Production environment, hosted capacity/cost and remaining provider acceptance are still open; this is not production approval.
