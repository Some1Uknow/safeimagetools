# Full site localization in Astro

Date: 12 October 2026. Revision: 2, finalized after self-critique and review of official Google, Astro and FormatJS documentation. Foundation status: implemented on 29 October 2026; English remains the only production locale. French and German are draft review locales only and are not emitted, indexed, listed in the production sitemap, or included in production hreflang. Full translation, native review, and release approval are still required before enabling either locale.

## Outcome

Translate the entire public product experience: landing pages, tools, interactive controls, errors, guides, FAQ, navigation, metadata, and supporting pages. Keep one implementation of each tool. After the initial migration, adding a language means adding a locale record and reviewed translation files, then passing the release gates.

“Flawless” cannot be guaranteed. The concrete standard is that incomplete or stale translations cannot ship unnoticed, URLs and SEO are generated consistently, and image editing behaves identically across languages.

## Self-critique of revision 1

| Weakness | Why it could fail | Final decision |
| --- | --- | --- |
| Region selection was vague | Country does not reliably identify language; VPNs, travel and multilingual countries break assumptions | Automatically resolve a suggestion using the policy below; keep URL content deterministic and user choice available |
| A custom plural/interpolation engine was implied | Nested plurals, escaping, grammatical choices and translator tooling are easy to get wrong | Use FormatJS ICU MessageFormat behind a small typed application adapter |
| Completeness was confused with correctness | A file can contain every key and still mistranslate instructions, privacy or search intent | Require native review plus functional review; automated checks establish structure, not linguistic perfection |
| A catch-all route was assumed to work | Astro routing precedence, root tool paths and Vercel clean URLs need actual integration evidence | Make a small routing spike the first engineering gate before migrating the whole site |
| Plug and play was only a future command list | Commands alone do not ensure new languages need no component changes | Prove the workflow with a third draft locale and publish its coverage report |
| Traffic signals were weak | A few users in a country cannot establish demand, preferred language or conversion effects | French then German remain provisional; verify GSC country/query evidence and explicit language preferences before commissioning full translations |
| All-locale revision gating lacked operational detail | One English change could unexpectedly block every language or leave factual drift | Hash individual source records; invalidate only affected approvals; sequence new features and their translations together |

The plan remains a rollout specification, while the routing spike and initial localization acceptance checks are now implemented. Native review, complete content coverage, and production approval have not been completed. Production rollout is conditional on the evidence specified below. SEO annotations cannot guarantee indexing or rankings.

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
| Strings | Typed JSON dictionaries with ICU MessageFormat, shared by Astro and React |
| Long content | Validated structured records and localized guide files |
| Delivery | Build translated HTML; load only the active island’s message namespaces |
| Translation operations | Export/import files or connect a translation service later; production does not need a runtime translation API |
| Missing content | Fail the build for enabled locales; draft locales are excluded from routes, sitemap, and switcher |

## Implemented foundation

The initial implementation uses the architecture above without changing existing English URLs or publishing an incomplete translation:

- `lib/i18n/locales.ts`, `routes.ts`, `messages.ts`, `selection.ts`, and `server.ts` provide the locale registry, page manifest, ICU-backed translator, browser-language suggestion, and server helpers.
- `src/pages/[locale]/index.astro` and `src/pages/[locale]/[...path].astro` render the current public route inventory for explicitly requested draft locales. `src/components/LocalizedRoute.astro` reuses the existing page renderers.
- `src/components/LanguageSwitcher.astro` provides accessible equivalent-page links and a non-blocking browser-language suggestion. It never redirects or replaces an English URL based on country or browser language.
- Shared layout, navigation, footer, breadcrumbs, tool content, structured data, internal links, and sitemap generation use the manifest and active locale. Analytics adds only the locale code to existing events.
- `scripts/verify-i18n-output.mjs` is part of `build:ci`. It verifies that production excludes draft locale HTML and sitemap entries, while review builds verify `lang`, `noindex`, localized canonicals, review labeling, and route generation.
- `tests/i18n.test.ts` covers canonical locale paths and language-selection precedence. The complete logic suite and production/review builds remain required release checks.

To inspect the current French draft without publishing it:

```sh
I18N_REVIEW_LOCALES=fr \
PUBLIC_SITE_URL=https://safeimagetools.com \
PUBLIC_MIXPANEL_TOKEN=test-token \
pnpm build
```

Do not set `I18N_REVIEW_LOCALES` for a production build. The current French dictionary is intentionally a draft subset; untranslated content falls back to the English source text and must not be treated as publication-ready. German remains a route-generation draft with no approved copy.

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

Use `intl-messageformat` with ICU messages behind `createTranslator(locale, namespace)` in Astro and React. This library supports server/browser formatting, plurals, selects and named values; pin a compatible version during the implementation spike. [FormatJS documentation](https://formatjs.github.io/docs/intl-messageformat/)

English defines the message-key and argument-type contract; enabled locales must match keys and named argument types. Parse messages during validation and cache formatter instances or use pre-parsed message ASTs. Require ICU `other` branches and validate each locale’s plural categories; do not demand that French and German use English’s exact branches. Render plain messages as escaped text and structured rich text through approved components. Format displayed numbers, dates and lists with explicit locale and deterministic options. Do not format server output with one timezone and hydrate it with another.

Keep image dimensions, quality and file-size limits numeric internally. Integer pixel fields must accept only valid integers without interpreting grouping separators ambiguously. Define and test decimal entry separately for controls that need it; using `Intl` to format a number is not a parser. Keep contractual byte/KB conventions identical across languages and explain them accurately.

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

Each translation has a stable record ID, normalized source-content hash, source revision, review status and reviewer information in internal metadata. Changing code formatting does not stale translations; changing user-facing source text or facts invalidates affected records. English changes produce a per-record translation diff. Release requires current approvals for enabled locales. An exception must identify the exact record, owner, reason and expiry; factual/legal changes cannot use an untranslated exception. No fabricated “last updated” dates.

Review rubric: correct meaning and feature limits; clear native wording; consistent glossary; correct variables, units and plurals; usable controls in context; accurate privacy/legal claims; locally appropriate search terms. A competent native reviewer signs off each page and UI namespace; the maintainer separately verifies factual claims. Back-translation and a second automated review can flag problems but do not replace that sign-off. If a qualified reviewer is unavailable, the locale remains draft. Translation work and review are the continuing human cost of plug and play.

Draft translations can be machine-assisted, followed by native-language review of UI, tool instructions, privacy statements and search terminology. Build-time validation checks completeness and structure; it cannot establish translation quality. Provide screenshots/context and a glossary so terms such as crop, resize, fit, quality and file size stay consistent.

## 4. Routes, links and language switching

Generate one route manifest from enabled locales and approved page records. Use it for static paths, navigation, footer links, related tools, guide links, breadcrumbs, canonical URLs, sitemap URLs and the switcher. `pageUrl(pageId, locale)` must resolve actual records and never blindly prefix unknown URLs. Keep assets, external links, API endpoints and downloads outside locale routing.

The switcher displays language names in their own languages, supports keyboard use, and goes to the equivalent page. Put it in the desktop and mobile navigation. Preserve only documented non-sensitive query parameters; preserve a hash only when its stable anchor exists. Never put an image or object URL into a language link.

### Automatic selection: exact policy

Separate the language of the requested document from a suggested alternative. `/fr/editor` always renders French and `/editor` always renders English, with the same content for visitors and crawlers regardless of country, cookies or headers. The URL is authoritative for the document. Google recommends separate language URLs and avoiding automatic redirects based on an assumed language. [Google multilingual guidance](https://developers.google.com/search/docs/specialty/international/managing-multi-regional-sites)

For a first visit to an English entry page, automatically **preselect the suggested language** using:

1. An explicit saved user preference, if it is still an enabled locale.
2. The first enabled language matching the ordered `navigator.languages` list. Canonicalize tags and match `fr-CA` to `fr`, `de-AT` to `de`; do not collapse different scripts such as Simplified/Traditional Chinese into one locale later.
3. Optional country hint, only if no supported browser language was found and that country has a reviewed, unambiguous mapping in the locale registry.
4. English when there is no reliable enabled match.

Show a small dismissible suggestion with an ordinary link to the equivalent page, labeled in the current and suggested languages. Keep the language selector accessible on every page. Clicking the suggestion or switcher saves the explicit choice. Dismissing suppresses repeat prompts for a defined 30-day period; version stored values and catch storage errors. Never overwrite a saved choice merely because the user travelled.

The first release works with saved preference and browser language alone. Country-based preselection is an optional enhancement after the routing and caching spike: use the platform’s trusted country signal through a minimal same-origin endpoint; return only an allowlisted country code, without recording or exposing the visitor’s IP. Do not trust an arbitrary request header supplied by a client. Document provider support before implementation. Treat missing data, VPNs and timeouts as no country hint; do not fetch a third-party geolocation service from the browser. Personalized hint responses must not enter shared caches, and hints must never change the cached HTML, canonical or hreflang.

Do not infer French from Canada or German from Switzerland. Do not request precise device geolocation for language selection. Region remains a low-confidence tie-breaker, not proof of language. This gives automatic assistance without making an incorrect region assumption permanent.

| Situation | Required behavior |
| --- | --- |
| `/fr/editor`, browser English, country US | French document; selector allows English; no automatic navigation |
| `/editor`, browser `de-DE`, no saved choice | English document with German suggestion |
| `/editor`, country Germany, browser English | English; browser language takes priority over country |
| `/editor`, unsupported browser language, optional country France | French suggestion if `fr` is enabled |
| `/editor`, country Canada, unsupported browser language | English default; explicit choice offered |
| Preference German, direct French URL | French document; saved preference does not override direct navigation |
| JavaScript/storage/country endpoint unavailable | Requested page stays usable; ordinary language links still work |
| Crawler, no language headers | Same static document with all crawlable alternate links |

Before switching with unsaved work, explain that navigation may reset the edit and allow cancellation. Keep the selector’s link usable without JavaScript; enhancement handles the warning. State persistence across navigation is a separate feature and must be proved before claiming it.

Incomplete locales are drafts. For a missing translation in an enabled locale, fail the build. If deliberately releasing partial content later, omit those URLs and their alternates, and show an explicitly labeled English link. Do not serve English content as an indexable translated page. Keep localized 404 messages separate from generated canonical page records; Vercel’s global 404 should offer locale-aware navigation based on the requested path.

## 5. SEO generated from the manifest

For approved translations, generate self-referencing canonical URLs, reciprocal hreflang including the current page, and an English `x-default` equivalent. `x-default` is an optional signal we choose to include, not a prerequisite for hreflang validity. Link only existing canonical 200 URLs. Use language codes first; add region codes only for intentional regional variants. Google supports alternate-language declarations through page markup or sitemaps; select page-head markup as the primary implementation and validate the graph. [Google localized-page documentation](https://developers.google.com/search/docs/specialty/international/localized-versions)

Set `<html lang>` and `dir` from the locale record. Localize title, description, Open Graph locale/text, Twitter text, breadcrumbs and schema text; set schema `inLanguage` where appropriate. Organization identity and tool IDs remain stable. Keep factual privacy and capabilities consistent across languages. Use existing supported schema types.

Extend the site’s custom XML and text sitemap inventory (`lib/sitemap.ts`), rather than introducing a second sitemap generator. Include approved translated routes; keep robots and origin validation intact. Do not change English canonical paths. If translated slugs are added later, change them through a reviewed manifest migration with permanent redirects and updated internal links.

### SEO acceptance details

- Every language page contains its complete primary content in the initial HTML, including tool explanations and FAQs. JavaScript enhances editing; it is not required to reveal translations to crawlers.
- Translated pages are indexable only after approval. Draft review deployments use platform protection and `noindex`; they are absent from production sitemap and hreflang. Production pages never require authentication.
- Validate absolute canonical URLs on the production `www` origin, clean URL conventions, HTTP 200 responses, and equivalent-page alternate clusters. Never canonicalize genuine French/German translations to English. Never point alternates to redirects, 404s or draft pages.
- Native keyword review chooses titles/headings from actual local search intent; literal translation of an English keyword is not sufficient. Research a representative tool set in French and German before deciding final metadata. Preserve accurate product scope and avoid unnatural repetition.
- English slugs are an intentional first-release tradeoff to reduce URL complexity, not a claim that they are ideal native keywords. Review native slugs before first locale launch and freeze the selected paths in the manifest; any later change requires a redirect migration.
- Update existing HTTP/static checks so they validate nested locale routes, production origin and alternate equivalence. Verify Vercel `/fr`, `/fr/editor`, `.html` aliases, slash normalization and localized error behavior using real deployment responses.
- Keep the URL-only static cache key for document HTML. Preferences must never serve French HTML at an English canonical URL or leak one visitor’s selection to another.
- Add GSC URL-prefix reporting segments for locale directories where useful. Hreflang helps language selection; it does not create authority, fix English indexation issues or guarantee visibility.

## 6. Plug and play workflow

Provide these commands during implementation. They do not exist yet:

1. `pnpm i18n:add es` creates the locale entry, namespaces and content skeletons from English.
2. `pnpm i18n:export es` packages pending strings with source revision, context and glossary.
3. `pnpm i18n:import es <file>` validates keys/placeholders and imports translations as drafts.
4. Review the locale’s complete site on a private review deployment created from the isolated checkout. Existing preview branches stay untouched.
5. `pnpm i18n:validate --locale es` reports missing/stale messages, page coverage, path collisions and invalid internal links.
6. Mark reviewed records approved; enable the locale in `locales.ts`.
7. Build and release. Routes, language options and SEO update from the registry without new page components.

**Definition of plug and play:** after foundation work, a supported language requires locale configuration, translated records and review approvals only. Prove this by generating a third draft locale in a clean checkout and producing every public route and island namespace without editing Astro/React components. New scripts, right-to-left behavior or region-specific product requirements may need additional engineering; the workflow must report that rather than silently claim support.

Translation exports must not contain secrets, analytics records or user images. A CMS/translation-service integration can later replace file import/export while retaining the same schemas and release gates.

## 7. Required release gates

Initial path, route-output, and build-safety checks now exist. The remaining checks below are still required before a locale can be published; these checks do not establish translation quality or replace native review.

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
| Selection/caching | All cases in the policy table pass; different hints cannot change cached page HTML |
| Native approval | Named reviewer sign-off for all published content; no unresolved factual/legal errors |
| Plug and play proof | A third draft language generates complete routes without component changes |
| Deployment HTTP | Nested clean URLs, slash/HTML aliases, redirects and 404 status behave correctly |

Add a source-string audit with an allowlist for intentional brand/format/code text. Compare generated route inventory to the manifest, extending existing static-output checks. Use a pseudo-locale before human translations to reveal hard-coded strings and overflow. Exercise representative desktop and mobile editor/export flows with explicit authorization to run the tests at implementation time.

## 8. Implementation sequence and completion criteria

0. **Proof spike:** in an isolated production checkout, build English and one draft translated tool route plus its homepage, guide, FAQ and error flow. Prove Astro 7 route generation/precedence, ICU formatting in Astro and a hydrated React island, Vercel clean URLs and alternate graph, and payload isolation. Keep draft output protected from indexing. Record results; fix the design before broad extraction if any assumption fails.
1. **Foundation:** route/content inventory, schemas, locale registry, translator and message extraction. English remains the only enabled locale. Complete when shared components and islands use explicit locale props and English output retains its existing behavior.
2. **Routing and SEO:** shared page templates, generated localized paths, manifest-driven links, switcher, sitemap and head metadata. Complete when a pseudo-locale covers every production route and UI state.
3. **French release:** translate all production strings/content, review in context, run the gates, enable French, deploy from an isolated main checkout. Complete when all French routes and interactive flows meet the gates.
4. **German release:** reuse the same system, supply reviewed German files, run the gates and enable German. Any requirement for copied components means the foundation needs fixing.
5. **Operations:** document the add/export/import workflow, source-change policy and ownership. Evaluate Korean using a larger country-and-language sample.

Separate these changes from the FAQ release and from unrelated premium work. Use small commits on an isolated checkout; preserve the original workspace and existing preview refs. Record the production commit and deployment for rollback. Disabling a locale must include a deliberate URL policy (temporary outage versus permanent retirement), not simply deleting all its indexed pages.

## Ownership, rollout and stop conditions

The maintainer owns routing, feature parity and production release. A designated native reviewer owns wording and glossary approval; a factual reviewer owns tool/privacy accuracy. Do not enable a locale without assigning these roles.

Release English-only extraction first, then one complete French locale, then German. Before enabling French, recheck GSC country/query data and collect browser-language/explicit-choice evidence without storing identifying data; use it to prioritize rather than delaying the architecture indefinitely. Benchmark asset payloads and editing performance against English on the same device; investigate a material regression instead of assuming translation is free.

Stop a locale launch for wrong canonicals/alternates, missing primary content, unreviewed legal claims, broken export controls, leaked personalized cache responses or inaccessible navigation. Preserve the last working production deployment. For urgent defects, roll back the release; do not silently rewrite translated URLs to English. If permanently retiring a locale, publish a deliberate redirect/removal policy and update the manifest, internal links and alternates together.

Engineering completion requires the recorded spike, coverage report, automatic checks and browser acceptance results. Linguistic completion requires review sign-off. SEO completion means correct crawlable implementation and subsequent monitoring; it cannot mean guaranteed rankings.

## Monitoring after launch

Inspect representative locale URLs in GSC for crawl, canonical and index status. Track impressions/clicks by locale route, and Mixpanel tool loads, successful exports and errors by explicit `locale`. Compare rates with sample sizes and monitor gradually; indexing and demand are not guaranteed by localization. Check translated content revisions whenever tool behavior or legal/privacy details change.

## Reference

The shared-dictionary approach is compatible with [Astro’s i18n recipe](https://docs.astro.build/en/recipes/i18n/). The module layout, release gates and workflow above are proposed specifically for this repository, not features automatically supplied by Astro.
