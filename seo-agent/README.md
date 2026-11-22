# SafeImageTools SEO evidence

The Weekly SEO evidence workflow runs Mondays at 05:37 UTC. Open any run in GitHub Actions for the Markdown summary and download its JSON and Markdown snapshot under Artifacts. GitHub retains the snapshots for 90 days. Download older snapshots before expiry if you need a longer history.

Every scheduled run mentions the repository owner in the private [SEO Control Room issue](https://github.com/Some1Uknow/iluvimg/issues/20), with a direct link to the report or to the failed run. Manual runs leave the issue alone. The issue comment contains the run link and status. Metrics and raw data live in the workflow summary and artifacts.

The workflow reads finalized Google web metrics for paired 28-day and seven-day windows, both 28-day query sets for the watched pages, and Google URL Inspection for six priority URLs. It also checks the live sitemap, HTTP response, canonical, robots signals and server-rendered links from the November 22 release. CrawlSEO contributes recent crawl dates and the latest completed crawl's findings. See [the watchlist](monitor.json) for URLs and release details.

Collection failures produce a partial artifact and a failed run, so a missing source or request error remains visible. CrawlSEO runs its own scheduler. This workflow reads the latest crawl and marks it stale after eight days.

## Credentials and first run

- Configure GitHub Actions secrets `GSC_CLIENT_ID`, `GSC_CLIENT_SECRET`, `GSC_REFRESH_TOKEN` and `GSC_PROPERTY`. The Google grant must include `https://www.googleapis.com/auth/webmasters.readonly`. Use `sc-domain:safeimagetools.com` for the property. The old workflow's Google refresh failed and needs a working grant before the first complete run.
- In CrawlSEO, enable its read-only API and create an access key for the account that owns the site. Save it in GitHub Actions as `CRAWLSEO_API_KEY`.
- Run **Weekly SEO evidence** manually after the workflow is on the default branch. Check that Google inspection returns six results, the live links appear in the report, and the crawl details agree with CrawlSEO.

## Local run

Set the same five environment variables and run `node scripts/seo/collect-evidence.mjs`. The Markdown and JSON go to the ignored `.seo-output/` directory. The previous `SEO_USE_FIXTURES=1 pnpm seo:report` command remains available for a historical fixture report.
