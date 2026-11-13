# Homepage sponsor row and popup

The English homepage now has a separator and ten square boxes immediately above the tool-search field. Empty boxes contain only a plus icon and open a native modal dialog. On narrow screens, the row scrolls horizontally rather than wrapping or overflowing the page.

The popup is about 820px wide on desktop and keeps the offer, traffic summary, availability and CTA in view at 1280×720. On small screens the dialog scrolls, and the CTA remains reachable. It includes the recurring USD $39.99/month price for up to three years, cancellation and placement disclosures, five countries with flags, the Tier 1 share, a compact graph and a small Cloudflare wordmark. The traffic graph shows 30 complete UTC days of Cloudflare HTTP unique-IP estimates. Country requests cover the preceding 24 complete UTC hours; displayed country shares use the full country total, and Tier 1 uses all countries. A separate RUM pageview snapshot remains on `/advertise`. Opening the popup never calls Cloudflare directly. Missing data stays unavailable rather than showing invented numbers. Links lead to measurement notes, placement rules and billing/refund details. The CTA leads to campaign submission and the environment's configured checkout (sandbox in staging; live only after the separately approved production release). Once Dodo confirms payment, Google Web Risk and Cloudflare URL Scanner v2 run on the validated destination. Sharp checks the banner format and dimensions; banner visual content is not moderated. Safe, current URL evidence automatically makes the campaign eligible. Administrators can emergency-reject or suspend but are not required to approve publication.

When delivery is enabled, the row can render up to ten approved, paid, fresh campaigns using the existing slot positions. All banners use the same private-asset, single-use impression/click permits as the rotating guide sidebar. Half-visible, foreground desktop exposure for at least a second is required before counting an impression. Premium users see neither the row nor the guide unit. Paid homepage banners are excluded below desktop width, including after resizing an already loaded desktop page; empty invitations remain available on mobile.

The modal supports native focus trapping, Escape/backdrop/close dismissal, body-scroll restoration and focus return to the clicked box. The Cloudflare asset is self-hosted and unmodified; provenance is recorded in `public/brand/cloudflare/README.md`.

## Verification

Regression coverage includes ten empty boxes above search, popup pricing/chart/five countries/flags/wordmark, Escape/focus return, Premium suppression without an ad request, desktop impression counting and desktop-to-mobile exclusion. At a 1280×720 desktop viewport the dialog must not scroll and the CTA must fit in the viewport; on mobile the dialog scrolls and the CTA remains reachable. Database integration checks that the homepage issues permits only for eligible paid campaigns and obeys the global delivery switch. Existing guide/sidebar tests cover the shared banner component.

Final pre-push verification uses the same staging build and existing format, utility, SEO, localization, runtime and billing suites. Detailed base-feature verification and known external qualification gaps are in `VERIFICATION.md` and `IMPLEMENTATION.md`.

## Initial staging qualification checklist (7 November 2026)

The following list records the initial staging prerequisites, not their current status. Check the latest release qualification report for updated results.

1. Migrations 012 and 013 are applied to isolated staging Neon; production remains untouched. See `STAGING-QUALIFICATION.md`.
2. Configure server-only Cloudflare Analytics Read and URL Scanner credentials plus a Google Web Risk key. Confirm the first complete successful 30-day snapshot and daily refresh.
3. The owner's admin allowlist is configured; verify portal authorization and configure/test the missing email sender.
4. The dedicated Dodo sandbox USD $39.99/month product with a three-year term is configured and validated. Verify a real signed webhook and exercise hosted sandbox checkout, portal, cancellation, failed renewal and expiry.
5. Staging storage read/write and anonymous denial passed for both sponsorship prefixes. Verify real URL/banner moderation outcomes and review the test creative.
6. Deliberately enable staging checkout/delivery flags and admin toggles after qualification.
7. Keep any main merge or live-payment release behind explicit approval and verified production checks.

No live product, real charge, notification or production migration is created by this UI change.

## Final local result — 7 November 2026

The complete `pnpm verify:prepush` command exited zero with the French review build enabled: type/lint checks, 203 existing logic passes (one opt-in real-model golden test unconfigured), 19 SEO passes, all static/content/locale verifiers, 22 monetization tests, 18 sponsorship logic/database tests, 19 sponsorship browser passes (one desktop-only case explicitly excluded from mobile), 446 format contracts, 76 utility workflows, two small-screen layout checks, four WebKit utility checks, 32 runtime guards, 18 staging/analytics regressions and the staging-only Wrangler dry run. The sponsorship logic/database suite also passed under Node 24. Desktop and mobile popup/row screenshots were visually inspected using synthetic analytics fixtures; no fixture traffic is shipped or seeded into staging.

## HTTP dashboard display update

The sponsor popup now uses Cloudflare HTTP Traffic, with period-level unique IP estimates for 30 complete UTC days, daily maximum/minimum and a line chart. Only the top five request countries are displayed for the preceding 24 complete hours; count and percentage use the full country total. Tier 1 is explicitly US/CA/GB/AU/NZ, calculated from every country rather than the displayed five. This is an advertising grouping, not a Cloudflare classification. All HTTP traffic includes bots/assets and is not pageviews or guaranteed ad reach. Exact windows and scope appear in expandable notes. RUM remains a separate browser-pageview snapshot and expandable disclosure on `/advertise`. Neither source substitutes for the other on failure.

Migration 014 adds a single aggregate JSON snapshot and daily maintenance claim. Two bounded GraphQL requests per daily refresh verify dataset access/limits and fetch aggregates. Failures retain the previous snapshot and timestamp. A small self-hosted Cloudflare wordmark, country flags, a responsive two-column chart/country layout and tabular figures refine the popup without external scripts or chart dependencies.

## Popup fit update — 8 November 2026

Shortened the offer copy, kept required billing and placement terms visible, widened the dialog to 820px, and linked the detailed policies and measurement method from the popup. Local build and desktop/mobile browser verification passed: 23 tests passed, with one desktop-only case skipped on mobile. The real staging homepage also rendered all ten empty positions after its staging worker was restarted, with delivery off. At the time of this local verification, the popup changes had not yet been deployed.

After the first staging deployment, a live 1280×720 check found 7px of internal dialog overflow, although the CTA was visible. Tightened the existing popup padding and gaps. A fresh Astro build and `pnpm test:e2e:sponsorship` passed: 23 passed, with one desktop-only case skipped on mobile. The CTA ends within the viewport. This spacing follow-up is awaiting staging deployment.
