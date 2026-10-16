# Premium production rollout — 16 October 2026

Production deployment is authorized by the owner. Public checkout remains disabled during verification; no live charge has been made.

## Verified complete

- Dodo Live dashboard: product, personal and bank verification approved; Live payments active. Supplied dedicated production key authenticated.
- Live products: monthly pdt_0NpoLbvINZxc7lS4PrBvN ($1.99), yearly pdt_0NpoLbx5OfAvS12SNPj1g ($19.99). USD, tax-exclusive, no trial/PPP/discount, monthly/yearly frequency, ten-year total term. Application live-product validator passed.
- Signed Dodo webhook ep_3Kk9Clmi9j7M3vTm67o0xZ0VJm7 registered for https://www.iloveimg.fun/api/dodo-webhook. Endpoint delivery verification follows website deployment.
- Railway workspace $10 hard cap explicitly approved and applied; current cycle started October 13. Shared MCP and other projects can stop at the cap. No plan upgrade.
- Separate production database iluvimg_premium_prod, restricted runtime role (no create-role/create-database/superuser, connection limit 20), verified TLS. Existing Neon Free compute/project is shared with staging; database, credentials and rows are separate. Server reports max_connections 112.
- Migrations 001–007 applied. Private PostgreSQL 18 dump 78,502 bytes restored to premium_restore_test_20261016; 29 public tables and all seven migration names/checksums match. No production users yet at verification. Scratch restore DB retained for inspection. Backup is ignored and local, not an automatic ongoing backup guarantee.
- Private production Railway bucket ee74fa0e-562b-438d-b894-af737c61624b, Singapore. CORS only https://www.iloveimg.fun. Signed read 200, anonymous read 403, smoke object deleted. Separate from staging/MCP storage.
- Dedicated production worker 1077bf9c-9ed4-417f-b635-a355e0ad8616 in project de0f4398-baa6-4d1a-8d8c-9a36b41fafff / production environment f96d7dbe-6b7f-49ae-8249-fe747561357f. Deployment 2b3b1de4-6652-4bc6-9b87-66a55590a773 SUCCESS. One replica, one CPU, 2,000,000,000-byte memory limit, Singapore, three failure restarts, continuous normal command. Database heartbeat fresh and model ready. MCP untouched.
- Production-only auth/database/storage/live-Dodo runtime settings installed in Vercel and worker; email/password disabled. Checkout and image admission disabled pending canary.
- Candidate rebuilt on current main 22422753cb9a5366b37ea4bcfb10b27892f574b2, preserving localization and shipped compression correction. Legacy Batch Pass runtime/receiver excluded; no MCP/batch feature paths in staged release. Credential comparison scan found no saved credentials in release files. Root checkout/index preserved.
- Complete candidate build passed. Fresh database Premium checks: 50 passed. Shared cache checks passed Chromium desktop, Firefox 390px and WebKit 320px. Billing recovery UX passed Chromium/WebKit. Image preview regression passed all 27 cases, including 8 MP and zero stored paid previews.

## Remaining launch steps

1. Separate production Google OAuth client created by owner; JSON saved privately, exact canonical callback verified and credentials installed. Confirm project consent audience/publishing status.
2. Install Google client values; deploy reviewed website with checkout off; verify canonical HTTPS Google success/cancel/logout and cookies.
3. Verify live signed webhook delivery and continuous inbox consumption. Enable checkout only for owned verified tester IDs; run owner-authorized live purchase, automatic entitlement, HD downloads in both tools, portal/cancellation/refund policy. Owner performs final live payment action.
4. Verify outage/queue/cleanup behavior on the hosted runtime, then open general sales after critical smoke tests pass. Record actual live results without substituting local grants.

Backend optimization, ads and extended margin studies remain deferred until the first settled paying customer by owner decision. The $10 platform hard cap is emergency containment, not a funded promise of all customer allowances or an 80–85% margin.

## Website release submitted

Commit 390866b852dd80f51df11c1d0b1f3c5dc114f510 pushed to main. Separate production Google client created by owner and installed; exact canonical callback verified. Final local suite: 50 Premium checks, complete build, shared cache across three engines, billing UX across Chromium/WebKit and 27 image preview/HD cases passed. Public checkout remains off pending actual production sign-in and controlled live canary.

## Latest hosted verification

- Production deployment dpl_HGUfKBmMerxwLGuJkMT2n9UiwYV9 is READY on the canonical domain, commit 390866b852dd80f51df11c1d0b1f3c5dc114f510.
- Actual production Google sign-in with the owned ReelPrepAI account completed and returned to the account page with a verified email and no subscription. Separate production Google client is installed.
- Google branding saved: existing app icon, canonical homepage, privacy and terms URLs. Owner explicitly confirmed public publishing; Google Audience now reports **In production**. Logo branding verification remains required, not yet submitted/approved.
- Checkout is enabled only for the owned verified canary account; general sales remain closed. Anonymous plans returning checkoutEnabled:false is expected. Image admission is enabled and worker heartbeat/model readiness verified.
- HTTP auth/plans/pages smoke passed. Unsigned webhook POST returns 401; GET returns 405; harmless valid signed ignored event returns 200. This does not replace actual Dodo payment-event delivery acceptance.
- No live purchase has been made. Actual Dodo entitlement and Premium HD hosted acceptance remain outstanding.

- Actual hosted anonymous browser smoke passed both background-remover and blur-background: 1200×800 source, 780×520 free PNG download, original aspect preserved, zero page errors. Evidence: /private/tmp/premium-live-image-smoke-20261016.json. Tests used real production worker processing, no mocked responses or Premium grants.
- Google Verification Center confirms no sensitive/restricted scopes: data-access verification is not required. Branding is not yet shown to users until branding review is completed.

- Google branding is now approved and published. Verified exact UI text: “Your branding has been verified and is being shown to users.” Google sign-in publication and branding gates are complete.

- Owned-account production pricing loads with monthly/yearly slider and correct $1.99 / $19.99 pricing; monthly checkout initiation reached “Opening secure checkout…”. No payment submitted by the agent.

## Owner 100% discount experiment

Created live coupon dsc_0NpqSrn8HFWki5X3Qh8F8 via dashboard: 100%, monthly product only, ReelPrepAI customer only, one total redemption. No subscription cycle limit, so redemption expiry/exhaustion does not introduce a later undiscounted renewal for that subscription. Production API key retained its existing scopes; discounts:write request failed 403 and no key permissions were expanded.

Actual Dodo live checkout preview returned total_price=0 and payment_method_required=true. No checkout confirmation/payment/subscription was submitted. Current product has not enabled zero-amount card-optional mode. Current application also disables coupon entry and requires the exact standard recurring amount in billing-events.ts; discounted access is not implemented or verified. Do not count this preview as end-to-end production billing acceptance. Do not weaken signature, owner mapping or settled-payment checks to force acceptance.

## Owner coupon implementation — deployed

Commit 68718a91e3b678cfa46008822b75ac2cd6c511c4 adds a server-only owner coupon configuration. Only the configured account's monthly checkout receives the code. Standard prices remain unchanged. Zero-price reconciliation requires the configured owner and exact approved discount ID, with existing business/product/customer validation and succeeded-payment evidence preserved. No general coupon field or client-supplied discount was added.

All five Premium suites plus coupon guards: 54 passed, 0 failed. Full build passed. Dedicated coupon/settlement tests reject wrong owner, wrong coupon and missing succeeded payment. API deployment dpl_AgAZxpagnZQvjMNwHiC83V875tKS READY on canonical domain. Premium worker deployment d7d3b81d-a29e-42cb-a534-3efe21ff09b1 SUCCESS; MCP untouched.

Monthly product keeps base price 199 cents; zero_amount_payment_method_optional=true. Actual owner live preview now total_price=0, payment_method_required=false. A discounted hosted session was prepared against the existing mapped owner/attempt for this administrative acceptance test; original full-price session was checked unpaid (no payment ID/status). No local entitlement override or subscription confirmation performed. Old provider session is not remotely revoked; do not use it. Application-level creation continues to prevent duplicate open checkout attempts. No actual bank payment has been tested.

## Actual zero-charge acceptance and confirmation UX

Owner completed live checkout cks_0NpqWKBIi8AhaqCu4dB7d. Dodo payment pay_0NpqX2Ezw8TOSHyCK2gYC succeeded for 0; subscription sub_0NpqX2FdDm1CL9T0xN6xs active, approved exact discount, no payment method. Actual subscription.active / subscription.updated / payment.succeeded inbox events all done, no errors. Automatically confirmed access through November 16. Browser return page displayed “You’re all set. Premium is ready.” No manual entitlement grant.

Premium remove-background actual Brave HD download is PNG 1200×800 with alpha. Production job ready, free_budget=false, all three stored-preview keys null, HD render ready. No server-stored Premium preview.

Confirmation delay investigation found the frontend inherited the provider's 30-second recheck cooldown, hiding earlier webhook confirmation. Commit 3a39259ba6ed1d40df14c8a638642a2259b6a8b5 polls locally confirmed status every 2 seconds for first 30 seconds, then 5 seconds; provider verification cooldown and retry maximum unchanged. Hidden-tab polling backs off. Stable session user ID avoids effect restarts; pending fetch aborts on cleanup. Big 64px spinner, reduced-motion support, “Confirming your payment” text replaces pulse bar. Build and Chromium1365/WebKit320 recovery and timing regression passed; screenshots inspected. Impeccable detector returned no findings. This bounds additional client polling and does not increase Dodo verification rate.

- Actual Premium blur-background Brave HD download also verified PNG 1200×800. Both production jobs/renders ready, no errors, no server-stored Premium previews. Allowance correctly displays 198 of 200 after two jobs.
- Confirmation UX deployment dpl_HSKt5miK1D7Bg1uQWvf5Lpv7CnnB READY. General checkout rollout requested after acceptance: PREMIUM_CHECKOUT_ACCOUNT_ALLOWLIST changed to `*` for verified accounts only; owner coupon remains individually scoped. Same code redeployment pending verification. Ordinary bank settlement and real paid renewal remain untested; zero-charge live acceptance does not establish these.

The special administrative discounted session reused the old app attempt metadata, but that attempt still referenced the original unpaid provider session. Its initial direct status check therefore could not confirm the new discounted session; the actual signed webhook correctly confirmed the attempt. This is a limitation of the one-off administrative acceptance setup, not proof that normal checkout references mismatch. The general checkout path stores its own matching provider session. The UI polling correction addresses a separate general issue: waiting the provider cooldown even after the webhook has confirmed locally.

Final rollout deployment dpl_8KEAyY8QMHNbKA6EtYaziwtM7pQT READY, canonical aliases verified, same SHA 3a39259. General checkout enabled for verified accounts; owner coupon remains specific and exhausted after one use. Google email/password remains disabled. Both real Premium HD tools passed. Real bank charge/renewal still untested.
