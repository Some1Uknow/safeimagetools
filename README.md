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

## Architecture

- `src/pages/` owns the homepage, registry-driven `[slug]` routes, 404, robots endpoint, and the single static `sitemap.xml` endpoint.
- `src/layouts/SiteLayout.astro` owns document metadata and the static site shell.
- `src/components/` contains static Astro navigation, directory, content, breadcrumb, and structured-data components.
- `components/editor/` remains React because the browser editor owns Canvas state and direct manipulation.
- `lib/tools.ts` remains the typed product registry and source for generated tool routes and sitemap URLs.
- `scripts/verify-static-output.mjs` checks generated routes, structured data, sitemap, robots.txt, metadata, catalogue invariants, and the React island bundle.
- `docs/WHICH_TOOL_TO_ADD.md` (Which Tool to Add) is the ranked product backlog and architecture guide for choosing the next tool.
- `docs/RAGHAV_GUIDE.md` (₹0 Raghav Guide) is the data-driven validation process for the selected candidate — discover → cluster → volume → KD → SERP → pain → score → build → GSC → repeat.
- `docs/ADDING_A_NEW_TOOL.md` is the mandatory end-to-end production checklist for launching a public tool after it passes the backlog and validation guides, including runtime configuration, SEO/GEO content, schema, sitemap, `llms.txt`, internal linking, privacy, regression tests, QA, and indexing.
- `docs/astro-migration-research.md` records the official Astro decisions used during the migration.
