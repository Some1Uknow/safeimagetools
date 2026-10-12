# Full site localization in Astro

Date: 12 October 2026. Status: implementation plan; localization is not enabled by this FAQ release.

## Outcome

Translate the entire public product experience: landing pages, tools, interactive controls, errors, guides, FAQ, navigation, metadata, and supporting pages. Keep one implementation of each tool. After the initial migration, adding a language means adding a locale record and reviewed translation files, then passing the release gates.

“Flawless” cannot be guaranteed. The concrete standard is that incomplete or stale translations cannot ship unnoticed, URLs and SEO are generated consistently, and image editing behaves identically across languages.

## First languages and evidence

Keep English at its current URLs. Prepare French first, then German. Consider Korean after more data and a review of its translation costs. Avoid separate UK, Canadian, and Australian copies of substantially identical English pages.

The earlier Mixpanel review of production events from October 7–11 found France with 7 page viewers / 5 image loaders / 3 exporters; Germany 4 / 4 / 2; South Korea 5 / 5 / 5. These are small counts, and countries do not establish preferred languages. They justify a first experiment, not a forecast. Add `locale` to existing events and track export completion, errors, and organic landings by locale. Preserve existing event names and tool IDs.

## Architecture decisions

| Concern | Decision |
| --- | --- |
| Rendering | Retain static Astro output and React islands |
| English URLs | Keep `/`, `/editor`, `/faq`, and all existing routes |
| New URLs | `/fr`, `/fr/editor`, `/fr/faq`; equivalent `/de` routes |
| Slugs | Keep existing slugs in the first release; use stable page IDs so translated slugs can be introduced later |
| Language regions | Use `en`, `fr`, and `de` initially; regional variants require meaningful regional differences |
| Strings | Typed, local JSON dictionaries shared by Astro and React |
| Long content | Validated structured records and localized guide files |
| Delivery | Build translated HTML; load only the active island’s message namespaces |
| Translation operations | Export/import files or connect a translation service later; production does not need a runtime translation API |
| Missing content | Fail the build for enabled locales; draft locales are excluded from routes, sitemap, and switcher |

Astro provides locale routing configuration and URL helpers; the application supplies translations and page generation. Configure `defaultLocale: "en"`, the enabled locale list, and `routing: { prefixDefaultLocale: false }`. [Astro routing documentation](https://docs.astro.build/en/guides/internationalization/)

## Proposed files

```text
lib/i18n/
  locales.ts                # locale codes, names, dir, Intl/OG locale, enabled flag
  routes.ts                 # stable page IDs, canonical paths, equivalents
  messages.ts               # typed t(), interpolation and plural selection
  content.ts                # validated localized tool/page/guide records
  errors.ts                 # domain error code -> message key
  messages/en/{common,editor,resize,compress,convert,batch}.json
  messages/fr/...
  messages/de/...
  content/en/{tools,pages,faq}.json
  content/fr/...
  content/de/...
src/content/guides/{en,fr,de}/...
src/components/LanguageSwitcher.astro
src/components/pages/{HomePage,GuidePage,FaqPage,InformationPage}.astro
src/pages/[locale]/index.astro
src/pages/[locale]/[...path].astro
scripts/i18n/{extract,validate,coverage}.mjs
```

English route files remain thin wrappers around shared page templates. Non-English `getStaticPaths()` emits only approved page records and passes explicit `{ locale, pageId }` props to those templates. Reserve locale prefixes; exclude them from the existing root tool route’s path generator. Verify dynamic routes against Astro 7.2.7, the version installed in production, before the migration ships. A catch-all page renderer must use an exhaustive union of page types, not arbitrary component imports from content.

## 1. Inventory and extraction

Inventory production `main` in an isolated checkout. Record each route, component, user-visible string, metadata field, and embedded link. Start from:

- `src/layouts/SiteLayout.astro`: language, direction, titles, descriptions, social text.
- `SiteNav`, `SiteFooter`, `InfoPage`, `ToolPage`, `ToolContent`, `ToolDemo`, breadcrumbs, trust signals, and tools directory.
- `lib/tools.ts`, `lib/tool-seo-content.ts`, `lib/content.ts`, guides and FAQ data.
- React editor, canvas, toolbar, panels, converter, resize and compression controls; upload/drop zones, progress, previews, download actions and dialogs.
- Errors thrown by image libraries and displayed by islands; native browser failures need a localized application message.
- User-visible script messages and accessibility text: aria labels, alt text, status announcements, validation hints, tooltips, empty states, button titles.

Keep technical definitions, numeric limits, presets, tool IDs and image algorithms language independent. Store display content separately. Extract complete sentences with named parameters; do not concatenate translated fragments. Store links as page IDs alongside text, not English URL strings embedded in paragraphs.

Production features define the first release’s coverage. The original workspace’s uncommitted account, premium, AI and billing work is not part of this migration. When those features become production code, they must adopt the same translation interface and pass the same gates before a locale is considered complete for them.

## 2. Shared message interface

Use `createTranslator(locale, namespace)` in Astro and React. English defines the message-key contract; every enabled locale must have exactly those keys and matching placeholders. Model plurals explicitly using `Intl.PluralRules`; use `Intl.NumberFormat`, `DateTimeFormat` and `ListFormat` for displayed values. Keep pixel dimensions and processing values numeric internally; convert localized input safely at the form boundary.

Example contract:

```ts
type ToolPageContext = {
  locale: Locale;
  pageId: PageId;
};
// Application helpers to implement:
t('download.ready', { format: 'PNG' });
pageUrl('resize-image', locale);
getAlternates(pageId);
```

Pass locale and the required dictionary subset as serializable island props. A React context can distribute them within the editor; separate islands receive explicit props. Server-rendered HTML and hydration must use the same locale. Do not ship every language to every island. Keep the brand, PNG/JPG/WebP identifiers and keyboard key names intentional; translate surrounding explanations.

Translate domain error codes at the display boundary, retaining codes for logs and analytics. Do not compare translated strings to determine behavior. Interpolation is plain escaped text; use structured rich-text nodes for links and emphasis rather than translator-authored raw HTML.

## 3. Content and updates

Use stable IDs for tools, FAQ questions, guide articles and information pages. Content schemas cover headings, descriptions, steps, limitations, FAQs, related links, metadata, alt text and social text. Keep tool behavior in `lib/tools.ts`; localized fields come from the content adapter.

Each translation has `sourceRevision`, review status and reviewer information in internal metadata. English changes create a translation diff; structural or factual changes invalidate affected approvals. Enabled locales must match the source revision or carry an explicit reviewed exception. No fabricated “last updated” dates.

Draft translations can be machine-assisted, followed by native-language review of UI, tool instructions, privacy statements and search terminology. Build-time validation checks completeness and structure; it cannot establish translation quality. Provide screenshots/context and a glossary so terms such as crop, resize, fit, quality and file size stay consistent.

## 4. Routes, links and language switching

Generate one route manifest from enabled locales and approved page records. Use it for static paths, navigation, footer links, related tools, guide links, breadcrumbs, canonical URLs, sitemap URLs and the switcher. `pageUrl(pageId, locale)` must resolve actual records and never blindly prefix unknown URLs. Keep assets, external links, API endpoints and downloads outside locale routing.

The switcher displays language names in their own languages, supports keyboard use, and goes to the equivalent page. Put it in the desktop and mobile navigation. Preserve only documented non-sensitive query parameters; preserve a hash only when its stable anchor exists. Never put an image or object URL into a language link.

URL language wins over stored preference. Remember explicit language selection locally and offer a dismissible suggestion on English entry pages when appropriate. Do not force country/browser-language redirects. Before switching with unsaved work, explain that navigation may reset the edit and allow the user to cancel. A future enhancement can share in-memory state during client navigation, but it must not claim persistence before it exists.

Incomplete locales are drafts. For a missing translation in an enabled locale, fail the build. If deliberately releasing partial content later, omit those URLs and their alternates, and show an explicitly labeled English link. Do not serve English content as an indexable translated page. Keep localized 404 messages separate from generated canonical page records; Vercel’s global 404 should offer locale-aware navigation based on the requested path.

## 5. SEO generated from the manifest

For approved translations, generate self-referencing canonical URLs, reciprocal hreflang including the current page, and an English `x-default` equivalent. Link only existing canonical 200 URLs. Use language codes first; add region codes only for intentional regional variants. Google supports alternate-language declarations through page markup or sitemaps; select page-head markup as the primary implementation and validate the graph. [Google localized-page documentation](https://developers.google.com/search/docs/specialty/international/localized-versions)

Set `<html lang>` and `dir` from the locale record. Localize title, description, Open Graph locale/text, Twitter text, breadcrumbs and schema text; set schema `inLanguage` where appropriate. Organization identity and tool IDs remain stable. Keep factual privacy and capabilities consistent across languages. Use existing supported schema types.

Extend the site’s custom XML and text sitemap inventory (`lib/sitemap.ts`), rather than introducing a second sitemap generator. Include approved translated routes; keep robots and origin validation intact. Do not change English canonical paths. If translated slugs are added later, change them through a reviewed manifest migration with permanent redirects and updated internal links.

## 6. Plug and play workflow

Provide commands during implementation:

1. `pnpm i18n:add es` creates the locale entry, namespaces and content skeletons from English.
2. `pnpm i18n:export es` packages pending strings with source revision, context and glossary.
3. `pnpm i18n:import es <file>` validates keys/placeholders and imports translations as drafts.
4. Review the locale’s complete site on a private review deployment created from the isolated checkout. Existing preview branches stay untouched.
5. `pnpm i18n:validate --locale es` reports missing/stale messages, page coverage, path collisions and invalid internal links.
6. Mark reviewed records approved; enable the locale in `locales.ts`.
7. Build and release. Routes, language options and SEO update from the registry without new page components.

Translation exports must not contain secrets, analytics records or user images. A CMS/translation-service integration can later replace file import/export while retaining the same schemas and release gates.

## 7. Required release gates

These are planned checks for the localization implementation; no localization tests are introduced by this FAQ release.

| Gate | Required outcome |
| --- | --- |
| Dictionary parity | No missing/extra keys, mismatched placeholders, invalid plural forms or unapproved stale strings |
| Content coverage | Every public page and every UI namespace complete for each enabled locale |
| Static routes | No collisions; all manifest URLs generated; invalid locales return 404 |
| HTML and SEO | Correct lang/dir, self canonical, titles, reciprocal alternates and sitemap inclusion |
| Internal navigation | Links stay in the selected locale and point to generated pages |
| Hydration | Correct locale before and after React hydration; no English flash or mismatch |
| Image behavior | Same edit/export results and defaults; translated controls do not change algorithms |
| Edge states | Unsupported format, failed decoding, invalid dimensions, compression failure and missing WebP encoder localized |
| Accessibility/layout | Keyboard switcher and FAQ; visible focus; screen-reader labels; 320px width; French accents and long German labels |
| Payload | Only relevant locale namespaces shipped; no whole-site multi-language bundle |

Add a source-string audit with an allowlist for intentional brand/format/code text. Compare generated route inventory to the manifest, extending existing static-output checks. Use a pseudo-locale before human translations to reveal hard-coded strings and overflow. Exercise representative desktop and mobile editor/export flows with explicit authorization to run the tests at implementation time.

## 8. Implementation sequence and completion criteria

1. **Foundation:** route/content inventory, schemas, locale registry, translator and message extraction. English remains the only enabled locale. Complete when shared components and islands use explicit locale props and English output retains its existing behavior.
2. **Routing and SEO:** shared page templates, generated localized paths, manifest-driven links, switcher, sitemap and head metadata. Complete when a pseudo-locale covers every production route and UI state.
3. **French release:** translate all production strings/content, review in context, run the gates, enable French, deploy from an isolated main checkout. Complete when all French routes and interactive flows meet the gates.
4. **German release:** reuse the same system, supply reviewed German files, run the gates and enable German. Any requirement for copied components means the foundation needs fixing.
5. **Operations:** document the add/export/import workflow, source-change policy and ownership. Evaluate Korean using a larger country-and-language sample.

Separate these changes from the FAQ release and from unrelated premium work. Use small commits on an isolated checkout; preserve the original workspace and existing preview refs. Record the production commit and deployment for rollback. Disabling a locale must include a deliberate URL policy (temporary outage versus permanent retirement), not simply deleting all its indexed pages.

## Monitoring after launch

Inspect representative locale URLs in GSC for crawl, canonical and index status. Track impressions/clicks by locale route, and Mixpanel tool loads, successful exports and errors by explicit `locale`. Compare rates with sample sizes and monitor gradually; indexing and demand are not guaranteed by localization. Check translated content revisions whenever tool behavior or legal/privacy details change.

## Reference

The shared-dictionary approach is compatible with [Astro’s i18n recipe](https://docs.astro.build/en/recipes/i18n/). The module layout, release gates and workflow above are proposed specifically for this repository, not features automatically supplied by Astro.
