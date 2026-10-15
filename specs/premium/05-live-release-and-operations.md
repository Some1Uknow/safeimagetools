# Specification 5 — Live release and operations

## Initial release scope — user decision, 2026-10-10

Initial live release is Google sign-in only (Gmail and other Google accounts). Email/password remains implemented and tested locally, but is disabled server-side and hidden from production UI until a real sender is configured and verified. Company SSO/OIDC and live email delivery are outside the initial release scope.

Use one server-only `AUTH_EMAIL_PASSWORD_ENABLED` flag, false by default. Permit true only in the local test harness or with a configured real production sender. Gate email signup/sign-in, verification/resend, password recovery/reset, email change and set-password routes at the server, not only in the UI. Reject disabled mutations before account/mail work. Allow existing Google sign-in, sessions, sign-out and explicitly authenticated Google linking. Do not mark submitted email addresses verified or enable implicit email-based account merging. Return only safe sign-in capability booleans to the frontend, never credentials. Production UI shows Google alone; remove password/reset links and unsupported email controls while the flag is off. No test sender or captured links in deployed runtime.

Local test matrix must cover both email-enabled flows with test-process capture and Google-only configuration with email routes denied and UI hidden. Initial live acceptance tests require real Google success/cancel/link/session/cookie behavior, not live email delivery. Later enabling email/password requires real delivery/recovery verification before changing the flag.


Status: LOCAL PASS — Specs 1–4 local completion evidence, rollout controls, cost decision and operator runbook are complete. RELEASE HOLD — required L01–L12 staging/provider acceptance is outstanding, and checkout/image processing remain disabled. [Shared contracts](CONTRACTS.md) apply.

## First-draft critique and correction

The draft treated provider spend caps as interchangeable, omitted Vercel commercial-plan eligibility and persistent staging costs, scheduled broad frequent subscription sweeps, and offered billing confirmation without an exact release sequence. It could stop an existing shared Railway workspace—including MCP/database—by applying a cap. V1 requires a cost inventory, actual cap scopes, one existing parent scheduler, temporary staging, bounded polling/maintenance, controlled live purchases and explicit pause/rollback behavior.

## Feature contract

Real verified customers can subscribe and use both protected tools. Recovery does not duplicate charges/allowances. No separate paid batch subscription. New purchases can be stopped while existing billing and ready-file downloads remain usable unless a provider-level emergency pause makes the service unavailable. Do not call this failure-proof or promise no possible overage.

## Exact release order

1. Verify evidence files `01..04-completion.md` and every required test ID. Missing IdP/Dodo/private-storage/benchmark checks are blockers. A documented supported limitation is not an excuse to omit an advertised feature.
2. Build environment inventory: existing Vercel plan and commercial-use eligibility; existing Railway workspace/projects/services/MCP; DB, storage, mail, backup and logs; list fixed/incremental bills and owners. Read current official pricing/plan eligibility, not an assumed free tier. Keep one production worker replica. Do not create permanent duplicate staging model service.
3. Write `specs/premium/evidence/05-cost-decision.md`: measured model costs/upper reservations, admitted active accounts and 200/job allowance exposure, free budget, output size/retention, provider fees including tax base/payout/FX, fixed monthly totals and 100/500-subscriber scenarios. Choose actual launch caps. Initial shared dollar defaults are restricted development/controlled-launch settings, not evidence of capacity for arbitrary subscriber count.
4. Compare worst allowed active-account use + free allowance against configured variable budget and queue capacity. Example: 500 users × 200 images × $0.001 = $100/month for inference alone; a $30 cap cannot deliver that offer. Either fund a measured bounded launch budget, reduce enabled subscriber count/allowance before sale, or change the offer. Do not sell allowances whose configured cap guarantees denial. Record latency/availability tradeoff of one worker at forecast peak; if insufficient, reduce launch scale rather than silently autoscale.
5. Configure provider cost controls at actual supported scope. Railway replica max 2 vCPU/2 GiB, one replica, bounded restart policy; workspace hard cap only after affected services identified. If it would stop shared MCP/DB, use isolated supported billing scope/workspace or do not pretend the image application has an independent hard cap. Account for any extra base fee before moving. Vercel pause can stop the entire project; note this in runbook. Application budgets are first-line admission controls, platform stop is emergency containment.
6. Verify live Dodo onboarding/payout eligibility, approved monthly/yearly product prices and no trial/seat/proration/unsupported promotion. USD39 intro off; yearly already discounted relative to monthly. Do not enable first-year discount until actual provider renewal behavior and measured margin tests pass.
7. Verify production Google callbacks, canonical host/origins, Secure cookies, email capability disabled (or real delivery verified if later enabled), TLS database, bucket CORS/private access, secrets and no test endpoints. Separate production/test credentials; never install test mail provider/fake payments through env fallback in live.
8. Back up DB, prove additive migration on restored staging copy, then apply reviewed migrations. Deploy compatible API/auth and existing parent scheduler with checkout off. Preserve old fields/code until prior app rollback is proven.
9. Deploy image child/model and private bucket; processing off for public. Warm once, run controlled real fixtures under platform caps, test cleanup and outage. Public ordinary tools remain usable. Deploy new tool UI with safe disabled/retry states until worker ready.
10. Configure the single `/api/dodo-webhook` live endpoint for required event families; confirm signature + durable insertion. Verify scheduler heartbeat, signed object/download rules and no test product live routing. Do not rely on a manual once-a-day Vercel cron for sub-minute recovery.
11. Enable live checkout only for server-allowlisted verified test account. Run real monthly and annual purchases with authorized purchaser/payment method, real HD and portal cancellation; leave intro off. Never use a stored card without authorization. Missing authorized purchaser leaves live verification outstanding and public checkout off.
12. Enable general checkout when all live tests pass and capacity/cost decision is consistent. Static pricing reflects server products and correct tax wording. Monitor first actual renewal cohort when it occurs; do not claim it already happened from sandbox simulation.
13. Remove temporary staging model compute/test objects, verify bills and storage manifests, publish concise handover/runbook. Leave only bounded local test artifacts and safe evidence in repository.

## Flags and deployment configuration

Server flags: `premiumCheckoutEnabled`, `serverImageProcessingEnabled`, `annualIntroOfferEnabled`, plus verified account allowlist for controlled launch. No public/debug query enabling them. One shared server config contains prices, caps, output dimensions and cost reservation bounds; build pricing display uses verified same source.

New checkout disabling never clears existing subscriptions. Processing off denies new admission but existing ready preview/HD can still sign/download when auth/bucket operate. Parent billing maintenance continues if image child is paused/crashed. If provider hard cap stops auth/DB, protected access fails closed and availability is lost; acknowledge this rather than promising unaffected subscribers.

No new deployment on every request. Model baked/pinned, no repeated large external downloads. Build cache/storage/log retention checked. Disable automatic replica scaling and unlimited process restart. Provider resource cap affects memory availability, not a guaranteed CPU-time invoice limit.

## Live acceptance IDs

| ID | Action | Required evidence |
|---|---|---|
| L01 | Live Google-only authentication; email capability disabled | Correct domain/session, real Google success/cancel; email routes denied and controls hidden; no sandbox/test helper |
| L02 | Real free remover/blur job | Real preview output/quality; private original/HD; recorded fixed expiry |
| L03 | Authorized monthly checkout | Correct settled product/amount, one account mapping/allowance, valid HD |
| L04 | Authorized annual checkout | Correct due-today/renewal, 200 monthly not 2400 immediately, matching site text |
| L05 | Fresh-device sign-in and portal cancel | Correct access, scheduled paid-through date agrees with provider |
| L06 | Signed webhook replay/delay and worker restart | No duplicate charge/grant; bounded recovery; no lost durable event |
| L07 | Expired file and cleanup failure recovery | Deleted private output, known key retried, no retention extension |
| L08 | Disable new checkout/processing flags | No new sale/work; existing identity/portal/ready download work where provider remains up |
| L09 | Small test budgets + malicious API load | Caps reject BEFORE URLs/CPU; finite polling/retries; cost of attack still documented |
| L10 | Restore staging DB and prior compatible release | Actual backup/recovery result; reconciliation repairs provider drift |
| L11 | Browser/mobile/Brave smoke | Both tools finish and download; preserved checkout result; no crashes/overflow |
| L12 | Final platform/env/cost inventory | One worker; staging stopped; private storage; no auto-overage or hidden cron/pooler; commercial plan eligibility checked |

For L09 never load-test unbounded real paid endpoints. Use controlled small test caps and local repeated requests; inspect actual platform control settings separately. For L03/L04 use separate authorized test accounts or a supported non-overlapping cadence lifecycle; don't create two concurrent subscriptions for one customer just to pass a test. Refund only if authorized/appropriate; account for retained processing/dispute fees. Annual test does incur actual annual price, so authorization must cover it.

## Bounded operations/runbook

Create `specs/premium/RUNBOOK.md` during implementation with exact commands/URLs for migrations, deployment, secret rotation, flags, worker logs, inbox replay, customer reconciliation, backups and orphan deletion. Use existing platform logs/email notifications first; no third monitoring SDK/hosted dashboard required. No secret values in runbook.

Maintenance runs in one parent process: indexed inbox 15s/max10, image empty poll30s/active5s, cleanup5min/max100, reconciliation staggered over 24h with max50/hour. Lazy monthly allowance creation uses transactions instead of per-user timers. If reconciliation capacity cannot cover active count within 24h, increase only after recorded bounded cost/capacity decision. On outage backoff; no restart storm or bucket scan.

Logs include safe job/event/request IDs and codes; target seven-day retention. No image tensors/filenames, auth links, user emails, full webhook bodies or presigned URLs. Dedupe/operational tables have explicit retention. Track outstanding job count, financial reservations, API/provider call counts and cleanup backlog. Financial estimates settled conservatively if child dies; dashboards may lag and are not authority.

Alerts: inbox oldest>5min, queue oldest>2min, three abnormal image-child exits/hour, cleanup lag>2h, budget80%/100%, and failure rate>5% only with at least20 jobs/10min. Empty traffic cannot trigger division-by-zero/failure noise. At80% pause new free admission/promotions and review paid liability; at100% block expensive admission as configured. Existing sold capacity must have been budgeted, so this is failure containment, not a substitute for provisioning the advertised allowance.

No stored-card overages. Provider retry/dunning/recovery settings and recovered-revenue fees must be inventoried; do not turn on fee-bearing campaigns automatically. Manual support uses audited same reconciliation/allowance adjustment functions; no direct ad-hoc counter edits. A refund/dispute block has its own evidence and cannot disappear on routine active-state refresh.

## Rollback

Keep checkout flags off first when billing safety uncertain. Stop new image admission when cost/reliability unsafe, preserve parent maintenance/ready files where possible, and deploy previous compatible code. Never restore an older DB over live settled purchases just to roll code back; restore only in a controlled recovery with authoritative provider reconciliation. Additive migrations avoid destructive rollbacks. Secret breach rotation includes the correct session/link consequences.

## Completion gate

Required evidence: all L01–L12, safe provider purchase/event IDs, actual settings and cap scopes, cost decision, backup restore outcome, deployed commit/version, known supported protocols/limits and first-renewal follow-up. Run `test:premium:05`, required integrated E2E subset and existing production build; scripts/test accounts only after implemented. No public live checkout while critical verification missing. No claim of 80–85% achieved margin until actual accounting supports it, and no claim that provider lag/abusive traffic makes invoice overshoot impossible.
