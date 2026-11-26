# French localization rollout

## Outcome

French supports the same SafeImageTools site as English. Every public French page uses the corresponding shared template, components, controls, defaults and processing logic. Translate text, message formatting and accessibility labels. Keep the same navigation, features, layout and download behavior. Allow normal text wrapping at narrow widths. The language switcher opens the equivalent URL, such as `/resize-image` ↔ `/fr/resize-image`.

Finish French first. German and Chinese have separate rollout and review work later.

## Starting point

- Work on `staging` per [AGENTS.md](../AGENTS.md). Refresh remote status and preserve unrelated workspace changes.
- `b0c3c74` added a first round of French strings in the shared resizer. Ten localization browser checks passed locally on desktop and mobile, including byte-identical French and English PNG downloads. Treat that as a verified example of one path through one tool.
- `a09ee1f` reverted the previous French-only templates. Build on the shared routes in `src/pages/[locale]/` and `src/components/LocalizedRoute.astro`.
- English is published. French is a draft on staging through `I18N_REVIEW_LOCALES=fr`. The production build excludes draft locales. Verify current remote and live status at the start of work.
- Relevant files include `lib/i18n/{locales,routes,server,messages,french-editor}.ts`, `src/layouts/SiteLayout.astro`, `src/components/{SiteNav,SiteFooter,ToolPage,LanguageSwitcher}.astro`, `lib/sitemap.ts`, and `tests/e2e/localization.spec.ts`.

## 1. Inventory the translation gaps

Build the French review version and walk the complete generated French route inventory. Record each route, its English equivalent, its owning template and whether its metadata, visible copy, links and interactive labels are ready. Use the generated HTML or agent Markdown to identify common English fallback strings. Review dynamic states in a browser because generated files do not show all runtime text.

Check the home page, tool catalog, tool landing pages, guide hub, guides, FAQ, trust pages, and bulk entry points. Map account, pricing, and other global routes that are outside the current localized inventory. If a shared global destination is still served in English, show that transition explicitly in the French UI and record it as incomplete where it affects a core workflow. Review titles, descriptions, headings, social alt text, structured data language, attribution, tables, image captions and download labels. File formats, file names, brands, and code examples can legitimately remain unchanged.

## 2. Translate shared components and all reachable tool states

- Finish shared navigation, language picker, footer, directory, breadcrumbs, help and upload/result components before working through individual pages. Check locale-only branches that currently change what users see. Preserve feature access and shared visual structure.
- Prioritize resize follow-ups, compression including fixed byte limits, conversion, crop, then the full editor and bulk flows. Continue through remaining tool families. Use the existing locale/message layer and pass an explicit locale through Astro and React where needed. Interpolate sizes, counts and dates into translated messages. Keep IDs, validation rules and numeric limits stable.
- Cover upload prompts, drag-and-drop, settings, tooltips, accessibility names, invalid formats, out-of-range values, progress, errors, cancellations, results, edit again, retry and downloads. Exercise combined flows such as resizing then compressing and 50 KB to exact pixels and JPG.
- Translate guides and trust copy in their shared rendering paths. Keep links and referenced facts aligned with the English source. Preserve distinctions between on-device and server processing, byte and KiB limits, and format-specific behavior. Keep existing route slugs for this release.
- Check that language switching takes you to the equivalent route and preserves meaningful query strings or anchors where applicable. Keep the existing warning for switching away from an unsaved edit. Check browser-language suggestions and the absence of forced redirects.
- Review actual French wording after rendering. Use consistent terms such as *redimensionner*, *recadrer*, *taille du fichier*, *octets* and *Ko*. Keep units and processing claims accurate.

## 3. Verify parity on staging

Run production and staging build checks and the existing English regressions. Extend the localization browser suite where an important path lacks coverage. Open representative French pages yourself and review desktop, mobile, and narrow layouts. Check for clipped controls or overflow. Compare each core French and English task with the same fixture and options. Verify the actual output dimensions, format and byte limits. Require byte equality for deterministic same-browser flows and compare decoded properties where encoded bytes can legitimately vary. Exercise a French error path as well as a successful export. Use staging or test fixtures for uploads and account flows.

```sh
export E2E_SITE_URL=https://safeimagetools-staging.raghu250407.workers.dev
PUBLIC_SITE_URL="$E2E_SITE_URL" PUBLIC_DEPLOYMENT_ENVIRONMENT=staging I18N_REVIEW_LOCALES=fr pnpm build:ci
pnpm exec playwright test tests/e2e/localization.spec.ts --project=desktop-chrome --project=mobile-chrome --project=small-chrome
node --experimental-strip-types --test tests/i18n.test.ts
```

## 4. Enable French SEO and publish

After the catalog review passes, change French to published in the existing locale registry. Update `scripts/verify-i18n-output.mjs` because it currently expects French to be a draft. Update sitemap and output guards that assume every sitemap entry belongs to the English catalog. Keep the English route assertions and add localized checks. Keep staging HTML protected with `noindex` regardless of locale status.

Build against the production origin and verify the entire French sitemap cohort. Each page must return HTTP 200, have French visible copy and metadata, declare `lang="fr"`, carry a self-referencing canonical, and have reciprocal `en`, `fr` and `x-default` links on both equivalents. Confirm both sitemap formats contain the same canonical URLs. Check that drafts and non-indexable pages are excluded from alternates and sitemaps. Verify the translated structured data identifies the localized page. Inspect links for accidental redirects, loops and missing equivalents.

```sh
PUBLIC_SITE_URL=https://safeimagetools.com PUBLIC_DEPLOYMENT_ENVIRONMENT=production pnpm build:ci
```

Push to `staging`, verify the deployed build, then merge `staging` into `main` using the repository’s normal rules. Wait for the Cloudflare production deploy. Recheck the live English/French pairs, language switcher, canonicals, robots directives, sitemap entries and representative downloads. Report exactly what shipped and any remaining limitations. Use Search Console to monitor the `/fr` path for discovery, indexing and early impressions.

## Copy-paste handoff prompt

> Finish French localization for SafeImageTools in the iluvimg repo. Start on staging and read reports/FRENCH-LOCALIZATION-HANDOFF.md. English and French must use the same templates, layout, navigation, tools and interactions. Only language and locale formatting change. Build on b0c3c74 and the shared staging routes. Audit and translate the remaining static and runtime copy, verify core tool flows side by side on desktop and mobile, then publish French with reciprocal hreflang, self canonicals and both sitemaps. Follow AGENTS.md, preserve unrelated files, and verify production after the staging-to-main merge. Leave German and Chinese for later. Report any unfinished coverage explicitly.
