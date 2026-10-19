# SEO Control Room

This folder contains the stable brief and append-only experiment history used by the weekly Search Console report.

## What the weekly workflow does

1. Pulls Search Console performance with a reporting lag.
2. Checks the live robots and XML/TXT sitemaps.
3. Reads Search Console's sitemap state.
4. Inspects sitemap URLs with the URL Inspection API.
5. Applies conservative, explainable candidate heuristics.
6. Posts a deterministic Markdown report to one open GitHub issue named `SEO Control Room`.

It does **not** edit pages, submit sitemaps, request indexing, call an AI model, open SEO PRs, merge, or deploy.

## Required GitHub Actions secrets

Configure these before enabling the scheduled workflow:

- `GSC_CLIENT_ID`
- `GSC_CLIENT_SECRET`
- `GSC_REFRESH_TOKEN`
- `GSC_PROPERTY`

`GSC_PROPERTY` must exactly match the Search Console property, for example `sc-domain:safeimagetools.com` or `https://safeimagetools.com/`.

Use a Google OAuth refresh token authorized only for the read-only Search Console scope:

`https://www.googleapis.com/auth/webmasters.readonly`

Never commit OAuth credentials.

## Local fixture run

```bash
SEO_USE_FIXTURES=1 pnpm seo:report
```

Fixture mode uses saved `iloveimg.fun` Search Console and sitemap snapshots. It is a deterministic historical example, not current performance data for `safeimagetools.com`.

Generated files go to `.seo-output/`:

- `seo-report.md`
- `seo-report.json`

Fixture mode makes no Google API calls.

## Live local run

Set the four GSC environment variables above and run:

```bash
pnpm seo:report
```

## Experiment log

`experiments.jsonl` is append-only. Add a `started` event when an SEO PR is merged, including the page, hypothesis, merge date, and actual baseline if available. Do not invent missing historical baseline values.

The weekly report uses the latest started event per page to enforce the configured cooldown.
