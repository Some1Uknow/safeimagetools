# Preview and single-image policy — 2026-10-11

Local implementation; uncommitted. No staging/production deployment, paid resource creation, or live charge in this update. Existing staging worker remains stopped.

## Implemented

- Remove Background and Blur Background share a picker/drop handler. Multiple selected files show “Choose one image at a time.” and are rejected before upload; an existing selected image is retained.
- Free previews use `min(0.65, 900 / longestEdge)` with dimensions floored and minimum 1 pixel. 1200×800 → 780×520; 1200×1800 → 600×900. Original-size HD and segmentation model are unchanged.
- New paid jobs skip server preview creation and store only canonical photo + full subject mask, alongside the temporary upload. No preview/source-preview/mask-preview objects are written. Existing stored previews keep working until expiry.
- Initial paid preview reuses the uploaded photo and fetches only the full mask. On reload, signed canonical source and mask restore the browser preview. Full-size input signing requires current verified Premium ownership; revoked access is rejected. Canvas inputs are reduced before interactive blur to keep mobile memory bounded. HD uses the existing authorized, deduplicated server render on download.
- Vercel lazy API packaging explicitly includes the new shared preview settings module; a deployment-contract test guards the handler and shared files.
- Migration `006-browser-premium-previews.sql` permits completed paid jobs without preview objects while retaining the invariant for free/legacy jobs. Apply it before updated API/worker deployment.
- Contracts, processing spec, runbook, and cost decision record backend optimization + free-user ads beginning after the first settled **live** subscriber. Ads are not implemented now; sandbox payments do not trigger the milestone. Premium stays ad-free, admission/spend caps stay enforced, and projected ad revenue does not count as savings. Existing prices/allowances remain unchanged.

## Verification

- Full build: 177 Astro files checked, zero diagnostics; lint; 91 logic tests; 12 SEO tests; 70 built routes and output checks passed.
- Premium/API regression: 56 checks passed, including paid preview storage absence, full-size input dimensions, revoked entitlement rejection, original-size HD, ownership, expiry, budgets, quota, billing and auth regression.
- Packaging regression: both deployment-contract tests passed, including the new shared preview settings module. The new check was run after the full regression suite.
- Upgrade from the previous five-migration local test database preserved all five completed jobs and their preview keys; the new `client_preview` flag defaults false for existing jobs.
- Browser matrix: all 27 cases passed across Chromium, Firefox and WebKit at desktop/mobile widths, both tools and free/Premium access, plus EXIF rotation and mobile 8-megapixel inputs. Verified multi-pick/drop rejection, preview dimensions, original-size HD, paid artifact absence, browser reuse/reload, and no page errors, crashes or overflow. See `results.json` and `browser.log`. Uses built pages, native CPU model, local PostgreSQL and signed in-memory storage. This does not replace a new deployed private-bucket/staging acceptance run.

Run with a loopback test-named database and `application_name=premium-test`:

```sh
PREMIUM_TEST_PORT=4347 TEST_DATABASE_URL='<local test database URL>' pnpm test:e2e:premium:preview
```

No measured speed-up or production cost saving is claimed. Initial preview removes a photo fetch and three server preview writes; restore/download still transfer required assets.

## Repeated-run diagnosis

The extended matrix initially exhausted Better Auth's 60 `/get-session` requests per IP window because independent browsers, reloads and fixtures shared one loopback IP. The UI then showed “Sign in for HD”, and the test waited for a download button that was no longer present. The database counter was exactly 60. An isolated six-case WebKit replay passed. Fixture setup now clears local auth/image rate counters between independent cases, and fails on unexpected HTTP 429 responses. Production rate limits are unchanged; the integration suite covers admission/rate enforcement. `browser-retry.log` preserves the original failed run.
