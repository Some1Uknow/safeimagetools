# Production release — 11 October 2026

PASS: approved SEO/content and existing-tool UI released to https://www.iloveimg.fun.

- Main commit: ecd9fa21ac7e6ef984a9552292e733c479f87d7f, fast-forward from 948efa1.
- Vercel production deployment: dpl_XCS44vUmYLcoPMgZJosmDc98ZRE3; READY; metadata matches main and the exact commit.
- Existing project: prj_8GnXMCp6KyFA2lvEbFmGYDNUKLYw; no replacement project created.
- Previous production rollback candidate: dpl_EtChCPshDNZdbxBQet5kdsmdiyLw.

## Included

72px navbar (from 80px), left-aligned popular tools and grouped icon menu without Premium account controls; top editor toolbar, large labelled icons, zoom/settings layout and resize preserving composed edits; existing mobile/browser rendering and export fixes already present on the prior production branch; centered homepage; existing-tool wording/format emphasis; 13 question guides, 17-card guide grid and instructional thumbnails; compression comparison slider; guide links/tracking and SEO checks. Existing live anonymous analytics configuration is preserved. The production-readiness plan is committed as docs/PREMIUM-PRODUCTION-READINESS.md.

## Excluded

Premium API/auth/billing/worker/database implementation, new AI remover/blur pages, subscription/paywall/account UI, new batch processing/pass changes, MCP changes, browser models, local credentials/stores/debug artifacts. No live charge, new infrastructure, resource purchase or staging worker restart.

## Verification

- Frozen-lockfile clean install passed, independent from the dirty workspace dependencies.
- Full isolated production build passed: 93 checked files, zero diagnostics, lint, 53 logic tests, 12 SEO tests, 58 built pages/57 canonical routes and content/depth/resize validations.
- Local desktop Chromium/mobile WebKit: 106 passed, two optional capture tests skipped.
- Live canonical-domain desktop Chromium/mobile WebKit: 22 passed, two optional capture tests skipped; downloads, editor pixel parity, resize/edit preservation, guide assets/links, comparison and compact navigation verified. Test requests to external analytics services blocked to avoid contaminating metrics.
- Homepage/guide/robots/sitemap/llms live HTTP checks passed; homepage indexable and robots not globally blocked.
- Staged diff whitespace check passed. Exact 104-file manifest is release-files.txt.

## Isolation and remaining work

Original experiment-official-sdk working tree and index were not committed or rebased. Its shipped hunks can still appear uncommitted because that branch has a different baseline and mixes unreleased features. Do not commit the original tree wholesale or merge it onto main: port remaining Premium/batch/MCP work selectively onto the released commit. The actual live deployment metadata now records main; future Git production-branch settings must be inspected before assuming every main push auto-promotes.

Remaining production gates are in specs/premium/PRODUCTION-READINESS.md locally and docs/PREMIUM-PRODUCTION-READINESS.md on main. Premium stays off until those gates pass. Pricing remains $6.99/$49. Staging worker remains stopped. Production budget and live charges require separate authorization.
