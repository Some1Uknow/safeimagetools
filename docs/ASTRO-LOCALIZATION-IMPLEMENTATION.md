# Localization implementation

12 October 2026. **Foundation implemented; translated languages are not ready to publish.**

## Delivered

- One locale registry and shared inventory of 58 canonical pages. English URLs stay unchanged; French and German use `/fr` and `/de` prefixes.
- Shared Astro renderers for home, tools, guides, FAQ and information pages; translated static HTML and separately hydrated React tools.
- Typed message IDs, FormatJS ICU interpolation, source hashes and translation review records. React receives the current tool namespace and common messages, rather than all languages and site articles.
- Native language selector linking to the equivalent page. Saved choice wins over ordered browser language preferences. Suggestions never redirect or rewrite the document. Storage failure is tolerated. Switching away from an image session asks before navigating.
- Localized titles, descriptions, breadcrumbs, schema labels, `lang`, `dir` and OG locale. Each published page has its own canonical; published equivalents receive reciprocal hreflang and an English `x-default`. XML and TXT sitemaps use the same published inventory.
- Draft pages exist only when explicitly requested for review, are `noindex,nofollow`, have a review banner and do not appear in production sitemap or hreflang. Vercel production builds reject review locales.
- Locale added to existing analytics events; image processing values and user text are preserved.
- CLI for adding, extracting, exporting, importing, approving, enabling, validating and reporting coverage. Imports clear approval on changed translations. Publication requires current hashes, valid ICU arguments and recorded human approval.

## Translation status

English: 2,264 catalog messages. French: 501 draft translations, including editor controls, errors, shared navigation and all 36 FAQ questions and answers. French still has 1,763 missing catalog entries and no native approvals. German is an empty draft scaffold.

The FAQ is already a standalone English page. Its French draft is reviewable at `/fr/faq` in a review build. This does not mean the whole French site is translated.

Catalog coverage proves presence and syntax, not accurate translations or search intent. The source scanner is heuristic: use the generated page review as well. Several existing guide paragraphs contain inline links with separate text fragments; those need a native sentence-level review and may need structured rich-text messages before release. Global 404, robots, llms and manifest remain global English resources. RTL metadata is supported; RTL layout is not certified.

## Workflow

```sh
pnpm i18n:coverage
pnpm i18n:export fr /tmp/iloveimg-fr-review.json
# Fill translation fields; preserve IDs, ICU variables and sourceHash.
pnpm i18n:import fr /tmp/iloveimg-fr-review.json
PUBLIC_SITE_URL=https://www.iloveimg.fun I18N_REVIEW_LOCALES=fr pnpm exec astro build
pnpm exec astro preview
```

Use an isolated checkout and a review deployment. Do not configure `I18N_REVIEW_LOCALES` on production. English fallbacks are intentionally visible in drafts and must be eliminated before publication.

After a native reviewer has inspected the actual pages, tools, errors, privacy claims and metadata, record the IDs they approved in a JSON array:

```sh
pnpm i18n:approve fr /tmp/reviewed-ids.json --reviewer 'Reviewer name'
pnpm i18n:validate fr
pnpm i18n:enable fr
```

`approve` records a review that already happened; it does not perform or certify it. `enable` refuses missing, stale, invalid or unsigned records. Do not bulk approve machine drafts just to unblock a build. Run the release checks from the plan before merging a publication change.

Add another language without changing Astro page components:

```sh
pnpm i18n:add es --name Español --og-locale es_ES
pnpm i18n:export es /tmp/iloveimg-es-review.json
```

For new English copy, use explicit `t(id, values)` for complete dynamic messages, or `tx(source)` at a controlled data rendering boundary. `pnpm i18n:extract` registers new candidates. Then translate and review changed records in every published locale. Do not use `tx` for filenames, image text, CSS values or algorithm configuration. Retired source keys currently need deliberate cleanup; extraction does not automatically delete them.

## Evidence and remaining work

Type checking and lint passed. English and draft route builds compiled. The source audit and published catalog validation passed. A temporary Spanish registry entry also exercises the locale-add workflow without component changes. These checks do not establish native quality, functional equivalence or indexing.

No test suites were run for this implementation. Before publication: finish French copy; obtain native and factual review; complete functional, accessibility, mobile and SEO acceptance checks from the plan; then enable French and monitor GSC language-query landings and exports. Prepare German after the French release evidence.
