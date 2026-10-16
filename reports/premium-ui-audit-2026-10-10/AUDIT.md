# Premium UI and release audit — 2026-10-10

## Implementation integrity verdict

The Premium flows express a real product and have substantial local evidence. The first inspected version has avoidable copy, mobile hierarchy, and pricing communication issues. Local test completion is not release completion or image quality acceptance. No conversion uplift is established by this audit.

Scope: built Background Remover and Pricing inspected in visible Brave; existing 320px WebKit result screenshots inspected; source reviewed for blur, downloads, paywall, auth, account and pricing. Current local test runtime uses disposable PostgreSQL and deterministic storage/payment configuration. This is not a complete independent security audit, usability study, or WCAG certification.

Impeccable context and audit workflow were read and executed. The source detector ran once and returned [] for the accessible named targets, with a warning for a nonexistent AccountExperience.tsx (the actual account UI is AuthForm/BillingSummary). This source result is not a rendered accessibility/performance score. No Puppeteer dependency was added. The prior URL detector failure does not mean the UI is issue-free.

## Initial scoped health assessment

These are reviewer judgments using Impeccable's rubric, not automated benchmark scores.

| Dimension | Initial score /4 | Evidence |
|---|---:|---|
| Accessibility | 2 | Native dialog, labelled controls, live statuses; small tax text has measured 4.02:1 contrast against its surface, below 4.5:1 |
| Performance | 3 | Bounded polling, local blur, no remote inference per slider change; CPU fallback still needs physical-phone responsiveness validation |
| Responsive | 2 | Cross-browser evidence exists; at 320px two 250px result panels precede the controls and the HD action has a crowded non-shrinking label |
| Theming | 1 | Sparse shared tokens; repeated literal colors across Premium components; no claim that dark mode is required |
| Implementation integrity | 3 | Real limits/prices/actions, but pricing omits ordinary batch benefits and technical terms burden the main task |
| Total | 11/20 | Acceptable foundations; focused improvements needed |

## Verified findings and fixes

### P1: Small tax text contrast

Location: components/PremiumDialog.tsx. Color #777d74 on #f8faf6 computes to 4.02:1 for normal small text (WCAG 1.4.3). Changed to #626760, which exceeds the required ratio. Kept tax disclosure. Suggested command: impeccable polish.

### P1: Pricing does not show the complete offer clearly

Location: components/PricingExperience.tsx and PremiumDialog.tsx. The original screen foregrounds recurring billing paragraphs; the 100-image ordinary batch benefit is absent. Revised pricing now leads with original-size downloads, 200 background-tool images/month, and batches up to 100. Yearly and monthly have distinct emphasis with clear totals, cadence, renewal and cancellation. Prices remain $6.99/month and $49/year; savings remains exactly 41.6%. No popularity, urgency, reviews or quality superiority claims added. Both plans disabled until the real server catalog enables them, including during initial loading. Suggested command: impeccable clarify/distill.

### P2: Download controls appear too late on a narrow screen

Location: components/PortraitAIImageTool.tsx; prior evidence/04-320-webkit-background-remover.png. Original and result stacked into two tall panels. Changed to a compact two-column comparison with 210px mobile panels and unchanged larger desktop sizing. HD label now wraps inside the left text column rather than competing with dimensions in a non-shrinking right column. Must confirm image legibility and no overflow on 320px WebKit. Suggested command: impeccable adapt.

### P2: Too much technical copy for the primary task

Location: PortraitAIImageTool, PremiumDialog, PricingExperience. Removed “locally”, “decoded image dimensions”, “supported original dimensions” from primary action explanations. User choices say free Preview and original-size HD. Kept upload limits, actual billing conditions and source-size limitations. Formats JPG/PNG/WebP and decision-critical words use restrained semibold; intro paragraphs now use the existing FormatText component. No blanket paragraph bolding. Suggested command: impeccable clarify/distill.

### P2: Expiry time falsely labelled UTC

Location: PortraitAIImageTool.tsx. DateTimeFormat previously used local timezone and appended “UTC”. Now explicitly uses UTC. Suggested command: impeccable harden.

## Important unresolved product issue — P1 quality release gate

The old browser quality path uses studioludens/birefnet-lite-512. The new server path uses a ~4.57MB U2Net model with 320px input, documented in Spec 3. These are different models. The Spec 3 report explicitly records mixed quality and only 1.08% visible pixels on a busy scene. Smaller input masks are resized to original dimensions for HD; full-size output does not create finer segmentation detail.

Do not sell this as improved model quality or infer quality from a valid PNG. Compare the 10 public fixtures side by side against the prior quality model, inspect hair/transparent objects/multiple subjects at original size, and choose/restore the appropriate production model within measured memory/cost limits. Any model change requires rerunning worker timeout/memory/cost and image quality checks. This pass changes UI only, not inference.

## Remaining issues and deliberately bounded follow-up

- P2: Shared semantic color tokens are sparse. Consolidate touched Premium colors later without redesigning unrelated tools. No required dark-mode feature is implied.
- P2: Blur fallback can perform work for every slider movement. Sequence IDs discard old output but do not cancel CPU work. Profile physical phones before adding complexity; if necessary coalesce to latest value and render once per frame/idle slot.
- P2: Main navigation exposes Open editor while Sign in is in the footer. Confirm a short Account entry on tool pages so returning subscribers can find account management; do not add an expansive navigation menu.
- P2: The 8MP limit rejects some common unresized phone photos. Validate real phone-file UX and provide clear instructions; no silent limit increase or unbounded downscaling is authorized.
- P2: Some FAQ action wording says “Remove background” while the actual control says “Create free preview”. Align help and controls in a content pass.

## What is done

Specs 1–5 have local PASS reports: Google-only production capability gating and locally tested email/password; recurring billing ownership/inbox/reconciliation; private signed image job interfaces and bounded worker; preview/HD/ordinary batch UI; release flags, maintenance and runbook. Existing reports record 49 Premium checks, 91 logic checks, 146 passing legacy browser checks with 16 skips, the Premium browser matrix, 70 routes, and real local Google success/cancel. Those historic counts were not all independently rerun for this UI pass.

## What remains before launch

1. Review and split the entire uncommitted diff so unrelated SEO/batch work is intentional; this UI audit is not that complete code review.
2. Verify real Dodo sandbox monthly/yearly checkout and webhook lifecycle: renewal, cancellation through paid term, refund/dispute, replay, outage/reconciliation, portal and fresh-device restore. Batch Pass has never launched and has no buyers, per the owner; no legacy-sales audit is needed. Batch remains a separate pre-release scope decision.
3. Configure staging/production Google callbacks and verify HTTPS Secure/HttpOnly/SameSite/no-store behavior. Keep public email/password disabled.
4. Provision the approved private bucket, production database and one Premium worker; verify TLS, connection limits, readiness, signed permissions/CORS, timeout recovery, cleanup and backup restore. No billable provisioning performed here.
5. Measure deployed RAM/CPU/storage/egress and launch demand, and reconcile real rates/cap scopes against all sold allowances. Cost estimates and app budgets are not invoice ceilings or 80–85% margin evidence.
6. Confirm the commercial hosting plan and complete staging L01–L12. Keep release flags off until accepted; a live test charge requires separate authorization.

## Focused usability and release test plan

- Ask 3–5 first-time users to upload, find the free download, explain Preview vs HD, change blur and find cancellation without coaching. Record completion and hesitation, not guessed conversion.
- At 320/375/390px and desktop, verify photo selection, compact comparison, blur slider, free PNG download, HD sign-in return, paywall keyboard/Escape/focus return, both billing cadences and a long filename.
- Verify screen-reader labels, 200% zoom, tax contrast, visible focus, capability loading/unavailable, image expiry, failed upload and disabled checkout.
- Decode actual downloaded PNGs; inspect visual edges and blur subject retention. Run the existing Premium browser matrix after UI changes.
- Profile blur on a real low-end phone and Safari; keep processing/polling bounded. No invented progress percentage.

Priorities: quality decision and provider release checks first; finish responsive/clarity with impeccable adapt/clarify/distill, then impeccable polish. Further design adjustments should follow the observed result and one final confirmation pass, not an endless screenshot loop.

## Verification after the focused UI changes

- Full build passed: 170 checked files, 91 logic tests, SEO tests, 70 generated routes and static/content/tool validations.
- Existing Spec 4 browser suite passed: desktop Chromium/Firefox/WebKit, mobile Chromium/WebKit and 320px coverage; decoded free PNG/HD PNG, 50 blur slider moves, one HD server render, and 100-image ordinary batch journey. No page or worker errors.
- Source detector run on the six edited UI targets returned [] (no mechanical source findings). This is not a browser audit score.
- Focused new pricing/paywall test uses an explicitly fake local catalog to exercise both cadences without buying anything, and the real disabled local catalog to verify purchase buttons remain disabled. Initial test exposed WebKit focus restoration failure: pointer click did not focus the opener before showModal. Pricing and HD openers now explicitly focus their native buttons. Confirmation test evidence is recorded in this report's accompanying screenshots.
- After final caption cleanup, Astro check and the 70-route build passed again. Figure captions omit redundant dimensions; download buttons retain dimensions for the actual size decision.
- No model, price, billing allowance, production flag, deployment, paid resource or live charge was changed. The complete backend diff still needs a separate review.

Final focused test: PASS on Chromium desktop and WebKit 320px. Both billing cadences, dialog fit, Escape/focus return, and disabled checkout verified. Screenshots: pricing-desktop.png, pricing-mobile.png, paywall-desktop.png, paywall-mobile.png. git diff --check clean. Local test preview restarted on http://127.0.0.1:4345 for review.

## Requested split-layout redesign

Replaced the auth and Premium visual treatment with the user-supplied 50/50 desktop structure. Login, pricing and the modal share a deep plum benefits panel with peach headlines, mint/lavender checks and coral purchase actions. Auth routes omit the unrelated site navigation/footer. Account management keeps its compact layout. Narrow screens stack the page panels; the modal omits its duplicate benefits panel on mobile.

Pricing distinguishes anonymous and signed-in visitors, retains sign-in before checkout and preserves the selected plan across the sign-in redirect through optional session storage. Plan totals, auto-renewal, cancellation, monthly allowance and original-size versus preview distinction remain explicit. No certification badges, unlimited claims, refunds promise or local payment card form were added. Google-only launch capability remains controlled by the backend; email/password in screenshots belongs to the local test configuration.

Verification: Astro check 171 files, zero diagnostics; production Astro build 70 routes; Impeccable source detector returned no findings; git diff whitespace check clean. Focused Chromium desktop and WebKit 320px tests cover login, anonymous and signed-in pricing, modal cadence, overflow, Escape/focus return and real disabled checkout. Screenshots: login-{desktop,mobile}.png, pricing-signed-in-{desktop,mobile}.png, pricing-{desktop,mobile}.png, paywall-{desktop,mobile}.png. Test-enabled purchase display uses a mocked catalog only; no checkout session or charge is created.
