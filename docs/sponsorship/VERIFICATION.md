# Sponsorship staging verification — 7 November 2026

Base: staging `6e269ab1548df6b55204a439cdaf83fb2f3f3f6a`. Main observed at `10f8916b9f7b560690c97e55e2dba9e50fae6a5a`; no main mutation or merge is part of this work.

Local isolated checkout, loopback PostgreSQL 16, macOS arm64, Node 26 tooling; final sponsorship suite additionally executed with an ephemeral Node 24 binary matching Railway/CI. All billing/storage/email integrations in regression tests use test adapters and synthetic accounts. No real notification, charge, product creation, production database migration or release occurred.

| Check | Result |
| --- | --- |
| `pnpm check`, `pnpm lint` | Pass; zero errors/warnings (existing SDK deprecation/editor hints remain) |
| Existing logic suite | 203 passed; one existing golden-model test explicitly skipped because model/labelled-manifest configuration is absent |
| Existing SEO suite | 19 passed |
| Full staging build with `I18N_REVIEW_LOCALES=fr` | Pass; 266 generated pages, 128 canonical sitemap routes, 256 Markdown assets; ONNX WASM optimized below the existing asset limit |
| Static SEO, sitemap, content-depth, resize and locale output verifiers | Pass; French review noindex and German exclusion preserved; sponsorship portal/admin excluded from sitemap and Markdown |
| Existing monetization and migration suite | 22 passed; upgrade fixture includes migrations 012/013 and still verifies existing financial rows survive unchanged |
| Sponsorship PostgreSQL + logic tests, final Node 24 run | 18 passed, zero skipped |
| Sponsorship desktop/mobile browser suite | 13 passed; desktop-only placement case explicitly skipped on the mobile project (mobile exclusion has its own passing test) |
| Existing format contracts, desktop and mobile | 446 passed |
| Existing utility workflows | 76 passed |
| Existing small-screen utility layout | 2 passed |
| Existing WebKit utility checks | 4 passed |
| Existing runtime guards | 32 passed |
| Existing staging/analytics output regressions | 18 passed |
| Additional compression/circle-crop/AI-detector browser checks | 9 passed; one existing touch-input case skipped on desktop because a touch device is required |
| Existing localization browser suite with staging canonical origin | 4 passed |
| Staging Worker configuration + Wrangler 4.151.1 dry run | Pass; no upload/deployment from the dry run |
| DNS-pinned HTTPS destination HEAD check against SafeImageTools | Pass, one validated hop; no response body read |
| Connected production RUM availability/schema/query | Pass, read-only; details in IMPLEMENTATION.md |

Execution note: the earlier full pre-push run caught the older migration fixture's expected-list assertion. That fixture was extended for the additive migrations while retaining its financial-row assertions. The complete build and output checks were then rerun for the final portal changes, followed by the remaining pre-push command chain against that same artifact. The final sponsorship suite also ran under Node 24 in a fresh local test database. Type/lint checks are part of the final build.

The reference layouts informed the lightweight flow; they do not establish safety, traffic or billing behavior for this implementation. Browser traffic charts are synthetic fixtures, not advertised real traffic.

## Still required before enabling staging sales

- Apply migrations 012/013 to staging Neon, configure the server-only analytics/scanner/Web Risk credentials, and confirm the durable daily refresh in the deployed process.
- Add the owner's verified account ID to `SPONSOR_ADMIN_USER_IDS`; configure and test existing email sign-in/delivery.
- Configure a dedicated Dodo **sandbox** USD $39.99 monthly product with a three-year subscription term and a test webhook secret. Run hosted sandbox checkout, payment pending/active/failure, renewal, cancellation/expiry and billing portal flows.
- Qualify Cloudflare Scanner and Google Web Risk responses, including unsafe URLs/redirects; confirm private originals and reviewed optimized assets on staging storage.
- Confirm authenticated advertiser/admin behavior against deployed auth, then enable database checkout/delivery toggles deliberately.

Missing-credential failures remain closed. This is a staging implementation candidate, not a live-payment or production release qualification. No live-mode support is enabled by this candidate.
