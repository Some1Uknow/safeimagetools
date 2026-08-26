# FastEdit

FastEdit is a static Astro site with registry-driven image-tool pages and a React editor island. Public pages are prerendered for crawlability; image reading, editing, and export stay in the browser.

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
pnpm build
pnpm test:static
pnpm start
```

`pnpm build` writes the static site to `dist/`. Set `PUBLIC_SITE_URL` to the real deployed origin for production canonical URLs, sitemap URLs, and robots.txt. When it is not set, local builds use `http://localhost:4321`.

## Architecture

- `src/pages/` owns the homepage, registry-driven `[slug]` routes, 404, and robots endpoint.
- `src/layouts/SiteLayout.astro` owns document metadata and the static site shell.
- `src/components/` contains static Astro navigation, directory, content, breadcrumb, and structured-data components.
- `components/editor/` remains React because the browser editor owns Canvas state and direct manipulation.
- `lib/tools.ts` remains the typed product registry and source for generated tool routes and sitemap filtering.
- `scripts/verify-static-output.mjs` checks generated routes, static SEO sections, sitemap, robots.txt, and the React island bundle.
- `docs/astro-migration-research.md` records the official Astro decisions used during the migration.
