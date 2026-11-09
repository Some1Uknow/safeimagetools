# SafeImageTools

SafeImageTools is a static Astro site with registry-driven image-tool pages and a React editor island. Public pages are prerendered for crawlability; image reading, editing, and export stay in the browser.

## Local development

```bash
pnpm install
pnpm dev
```

Open [http://localhost:4321](http://localhost:4321). This Astro server serves the site UI; API-backed image and account flows need the separate local runtime described in [Local API testing](docs/LOCAL_TESTING.md).

## Checks and production build

```bash
pnpm check
pnpm lint
PUBLIC_SITE_URL=https://safeimagetools.com PUBLIC_DEPLOYMENT_ENVIRONMENT=production PUBLIC_RELEASE_VERSION=local pnpm build
pnpm test:logic
pnpm start
```

`pnpm build` writes the static site to `dist/` and then runs the static SEO/output verifier. Production builds require `PUBLIC_SITE_URL=https://safeimagetools.com` and `PUBLIC_DEPLOYMENT_ENVIRONMENT=production`; set `PUBLIC_RELEASE_VERSION` to the candidate SHA when recording a release. Staging builds use `PUBLIC_SITE_URL=https://safeimagetools-staging.raghu250407.workers.dev` and `PUBLIC_DEPLOYMENT_ENVIRONMENT=staging`; they are noindex and use only the staging Worker and staging Railway target configured by the staging workflow. Never pass production credentials or backend targets to a staging build. Local development falls back to `http://localhost:4321` and does not deploy.

`pnpm build:ci` is the environment-specific static artifact build used by CI. `pnpm test:formats`, `pnpm test:utilities`, and `pnpm test:utilities:webkit` are build-independent browser suites and test the existing `dist/`; they do not replace the artifact. Lighthouse convenience builds (`build:fast`, `perf:*`) also write `dist/`, so run them before a release artifact build, not after it.

Product analytics use Mixpanel only when `PUBLIC_MIXPANEL_TOKEN` is set at build time. This is the public project token from Mixpanel Project Settings. The browser client sends explicit tool events without automatic page views, autocapture, recordings, or persistent browser storage. Leave the variable unset to disable analytics.

The site hosts its IndexNow key at `public/9bc736b82c684cb5ad9fbe872c079f07.txt`. Run `pnpm seo:indexnow --dry-run` to validate the live key and sitemap, or `pnpm seo:indexnow` to submit the live canonical sitemap URLs to Bing. Pass one or more full canonical URLs to submit only those pages. The production deployment workflow submits the live sitemap after successful Production checks and the main-branch Cloudflare deployment. The key file must be publicly reachable before a submission can succeed.

## Architecture

- `src/pages/` owns the homepage, registry-driven `[slug]` routes, 404, robots endpoint, and the single static `sitemap.xml` endpoint.
- `src/layouts/SiteLayout.astro` owns document metadata and the static site shell.
- `src/components/` contains static Astro navigation, directory, content, breadcrumb, and structured-data components.
- `components/editor/` remains React because the browser editor owns Canvas state and direct manipulation.
- `lib/tools.ts` remains the typed product registry and source for generated tool routes and sitemap URLs.
- `scripts/verify-static-output.mjs` checks generated routes, structured data, sitemap, robots.txt, metadata, catalogue invariants, and the React island bundle.
- `docs/ADDING_A_NEW_TOOL.md` is the single tool playbook: research, SEO validation, registry/runtime implementation, content, privacy, tests, QA, launch, and Search Console follow-up.
- `docs/SEO.md` indexes current SEO guidance, retained research and historical plans.
- `archive/seo-2026-10/docs/astro-migration-research.md` records the official Astro decisions used during the migration.

## Batch and square tools

Browser batch resize, compress, convert, crop, and watermark include the first five eligible JPG/PNG/WebP images free; each eligible item after that uses one credit from the Premium allowance or purchased balance. Verified accounts with Premium or purchased credits can retain up to 100 files per batch. ZIP creation and image processing stay on-device. See `lib/batch/limits.ts` for resource limits. Square fitting preserves the whole photo; `/square-image-cropper` crops to 1:1. Old square URLs redirect to the appropriate tool.

Image download formats follow [the output format policy](docs/OUTPUT_FORMAT_POLICY.md). Run `pnpm test:formats` after adding or changing a tool; the suite automatically includes catalogue entries.

Before promoting a change to staging, set `TEST_DATABASE_URL` to a loopback PostgreSQL database with `test` in its name and `application_name=premium-test`, then run `PUBLIC_SITE_URL=https://safeimagetools-staging.raghu250407.workers.dev PUBLIC_DEPLOYMENT_ENVIRONMENT=staging PUBLIC_RELEASE_VERSION=<candidate-sha> pnpm verify:prepush`. This runs the full build, database-backed monetization tests, regression, browser format and utility suites, runtime guards, and the staging Wrangler dry run against the same local `dist/` artifact.

## Sponsorship marketplace (staging candidate)

`/advertise` introduces ten rotating desktop guide sponsorship positions at $39.99/month for up to three years. Checkout and delivery default off. Staging uses Dodo test mode; production requires live mode. See [implementation, configuration and qualification notes](docs/sponsorship/IMPLEMENTATION.md) before configuring a runtime. No production migration, checkout activation or real charge is authorized by these changes. Run `pnpm test:sponsorship` with the local test database and `pnpm test:e2e:sponsorship` against the built artifact.
