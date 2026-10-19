# Astro migration research

This note records the official Astro guidance used for the iLoveIMG.fun migration. It is intentionally limited to decisions that affect this repository.

## Findings from official documentation

- Astro’s standard project layout uses `src/pages` for routes, `src/layouts` for shared page structure, `src/components` for reusable components, and `public` for unprocessed files. Astro components are rendered to HTML and are not shipped as their source code. [Project structure](https://docs.astro.build/en/basics/project-structure/)
- Static output is Astro’s default. `output: 'static'` makes the prerendered behavior explicit and does not require an adapter. [Configuration reference](https://docs.astro.build/en/reference/configuration-reference/#output)
- Static dynamic routes must export `getStaticPaths()`. Each returned `params` object becomes a generated route. This maps directly to iLoveIMG.fun’s indexable tool registry. [Routing](https://docs.astro.build/en/guides/routing/#static-ssg)
- Framework components render on the server first and only ship browser JavaScript when a `client:*` directive is used. The available strategies include `client:load`, `client:idle`, `client:visible`, and `client:media`. The editor needs immediate interactivity, so it is the candidate for `client:load`; the static site shell needs no hydration. [Front-end frameworks](https://docs.astro.build/en/guides/framework-components/)
- `@astrojs/react` is the official React renderer and supports rendering and hydrating React components from Astro pages. [React integration](https://docs.astro.build/en/guides/integrations-guide/react/)
- The `site` config is used for canonical and sitemap URLs. It must be supplied from a real deployment setting, not invented production metadata. [Configuration reference](https://docs.astro.build/en/reference/configuration-reference/#site)
- Astro recommends aligning `build.format` and `trailingSlash`: `file` with `trailingSlash: 'never'`, or `directory` with `trailingSlash: 'always'`. iLoveIMG.fun keeps its current slashless canonical URL policy, so the migration uses `file` plus `never`. [Build format](https://docs.astro.build/en/reference/configuration-reference/#build-format)
- `@astrojs/sitemap` crawls statically generated routes, including routes produced by `getStaticPaths()`. It requires `site` and supports a `filter()` hook. iLoveIMG.fun’s generated route set already excludes non-indexable registry entries; the integration is additionally filtered against the same canonical registry. [Sitemap integration](https://docs.astro.build/en/guides/integrations-guide/sitemap/)
- `robots.txt` can be generated as a static endpoint and can reference the sitemap URL derived from Astro’s `site` value. [Sitemap discovery](https://docs.astro.build/en/guides/integrations-guide/sitemap/#sitemap-discovery)
- `astro:assets` provides build-time `<Image />` and `<Picture />` components for local static assets and responsive output. User-uploaded editing images must remain runtime browser data and must not enter this pipeline. [Images](https://docs.astro.build/en/guides/images/)
- Public client environment variables use the `PUBLIC_` prefix. The PostHog browser key and host therefore need Astro-compatible names rather than Next’s `NEXT_PUBLIC_` names. [Environment variables](https://docs.astro.build/en/guides/environment-variables/)
- Astro’s testing guidance treats unit/component testing and browser testing as separate concerns. iLoveIMG.fun keeps browser interaction checks and adds `pnpm test:static` assertions for generated routes, metadata, sitemap, robots, and the editor island bundle. [Testing](https://docs.astro.build/en/guides/testing/)

## Decisions for iLoveIMG.fun

1. Keep the typed registry in `lib/tools.ts`; do not force it into content collections.
2. Move the static website shell to Astro components and `src/pages`.
3. Keep the proven React editor and mount one `ImageEditor` island per tool page with `client:load`.
4. Keep all image reading, Canvas processing, crop, filter, adjustment, and export operations in the browser.
5. Use one registry-driven `[slug].astro` route and `getStaticPaths()` for the public tool pages.
6. Use `PUBLIC_SITE_URL` for production configuration, with a localhost value only for local inspection.
7. Do not enable Astro View Transitions during this migration because the editor owns browser state and has not been tested across transition lifecycles.
