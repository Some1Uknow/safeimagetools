# SEO Action Plan — iLoveIMG

## Week 1: trust and schema cleanup

1. Identify the real operator on About and add a private support route.
2. Add a connected `Organization` entity to the homepage schema.
3. Remove `FAQPage` JSON-LD while keeping visible questions.
4. Expand Privacy with effective date, operator/provider facts, retention, and contact process after legal review.
5. Align the audited repository branch with the production commit so source, sitemap, and deployed routes match.
6. Redirect trailing-slash duplicates such as `/editor/` to the canonical slashless URL.

Expected outcome: stronger trust, cleaner structured data, and fewer release surprises.

## Weeks 2–3: prove the product

1. Publish “How local processing works.”
2. Add a simple data-flow diagram and reproducible network test.
3. Add first-party compression and output-quality test tables.
4. Add original before/after examples to the five highest-value tool pages.
5. Add real reviewed/tested dates to changing technical claims.

Expected outcome: more unique value, better linkworthiness, stronger E-E-A-T, and more quotable AI-search passages.

## Weeks 3–4: deepen pages and links

1. Extend the content model to support safe inline internal links.
2. Build tool-family hubs for Crop, Resize, Adjust, Filters, and Compress.
3. Give each page a unique section based on its actual user job and edge cases.
4. Replace redundant editor headings with task-focused labels.
5. Improve weak meta descriptions with truthful differentiators.

Expected outcome: clearer topical architecture and lower template/doorway-page risk.

## Performance measurement

1. Connect Search Console and monitor indexed pages, queries, CTR, and CWV.
2. Run mobile Lighthouse in CI for homepage plus representative editor pages.
3. Measure bundle composition and test deferred/conditional editor hydration.
4. Set budgets for LCP <2.5s, INP <200ms, CLS <0.1, and JavaScript growth.
5. Increase primary mobile controls to 44–48 px touch targets and retest on narrow screens.

Do not claim a CWV pass until field data at the 75th percentile confirms it.

## Sitemap and technical housekeeping

1. Remove sitemap `changefreq`.
2. Add honest `lastmod` only when backed by real content modification data.
3. Keep the current self-canonical, clean-URL, 404, robots, HTTPS, and security-header behavior.
4. Decide explicitly whether AI training crawlers should be allowed; general crawling is currently allowed.

## Ongoing publishing gate

Before indexing a new tool page, require:

- a distinct working tool or distinct preset with real user value;
- unique explanation and edge cases;
- an original example or test result;
- contextual links into the relevant tool family;
- unique title, description, H1, and self-canonical;
- inclusion in navigation and sitemap;
- a post-build SEO regression check.

## Success metrics for the next 90 days

- Search Console: indexed canonical pages equal intended indexable pages.
- Zero sitemap URLs that redirect, 404, or carry noindex.
- Valid connected Organization/WebSite/WebApplication schema.
- Original proof/examples on the top five organic landing pages.
- Growth in non-brand impressions and clicks by tool family.
- Improved CTR on pages whose snippets were rewritten.
- Measured mobile CWV pass rate, not an estimated score.
- First quality referring domains and third-party brand mentions earned by the proof/benchmark content.
