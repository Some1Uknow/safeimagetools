# iLoveIMG

iLoveIMG is a static Astro site with registry-driven image-tool pages and a React editor island. Public pages are prerendered for crawlability; image reading, editing, and export stay in the browser.

## Local development

```bash
pnpm install
pnpm dev
```

Open [http://localhost:4321](http://localhost:4321).

## Checks and production build

```bash
pnpm check
pnpm lint
PUBLIC_SITE_URL=https://www.iloveimg.fun pnpm build
pnpm test:logic
pnpm start
```

`pnpm build` writes the static site to `dist/` and then runs the static SEO/output verifier, so a production build fails if sitemap, metadata, structured-data, branding, or protected static-output invariants regress. `PUBLIC_SITE_URL` is required for production builds so canonical URLs, sitemap URLs, and robots.txt cannot silently use a local origin. Local development still falls back to `http://localhost:4321` when the variable is absent.

Product analytics use Mixpanel only when `PUBLIC_MIXPANEL_TOKEN` is set at build time. This is the public project token from Mixpanel Project Settings. The browser client sends explicit page and tool events without automatic page-view capture, autocapture, or recordings. Mixpanel uses a first-party cookie for a pseudonymous visitor ID (up to 365 days) and IP-based approximate location enrichment; neither requires user sign-in. Leave the variable unset to disable analytics.

The site hosts its IndexNow key at `public/6eac109f5bc542948fd7b789f361deef.txt`. Run `pnpm seo:indexnow --dry-run` to validate the live key and sitemap, or `pnpm seo:indexnow` to submit the live canonical sitemap URLs to Bing. Pass one or more full canonical URLs to submit only those pages. The production deployment workflow submits the live sitemap after successful Vercel deployments that changed site files.

## Architecture

- `src/pages/` owns the homepage, registry-driven `[slug]` routes, 404, robots endpoint, and the single static `sitemap.xml` endpoint.
- `src/layouts/SiteLayout.astro` owns document metadata and the static site shell.
- `src/components/` contains static Astro navigation, directory, content, breadcrumb, and structured-data components.
- `components/editor/` remains React because the browser editor owns Canvas state and direct manipulation.
- `lib/tools.ts` remains the typed product registry and source for generated tool routes and sitemap URLs.
- `scripts/verify-static-output.mjs` checks generated routes, structured data, sitemap, robots.txt, metadata, catalogue invariants, and the React island bundle.
- `docs/ADDING_A_NEW_TOOL.md` is the single tool playbook: research, SEO validation, registry/runtime implementation, content, privacy, tests, QA, launch, and Search Console follow-up.
- `docs/astro-migration-research.md` records the official Astro decisions used during the migration.
