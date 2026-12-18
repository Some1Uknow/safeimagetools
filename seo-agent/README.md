# SafeImageTools SEO evidence

The Weekly SEO evidence workflow runs Mondays at 05:37 UTC. Open any run in GitHub Actions for the Markdown summary and download its JSON and Markdown snapshot under Artifacts. GitHub retains the snapshots for 90 days. Download older snapshots before expiry if you need a longer history.

Every scheduled run mentions the repository owner in the private [SEO Control Room issue](https://github.com/Some1Uknow/safeimagetools/issues/20), with a direct link to the report or to the failed run. Manual runs leave the issue alone. The issue comment contains the run link and status. Metrics and raw data live in the workflow summary and artifacts.

The workflow reads finalized Google web metrics for paired 28-day and seven-day windows, both 28-day query sets for the watched pages, and Google URL Inspection for six priority URLs. It also checks the live sitemap, HTTP response, canonical, robots signals and server-rendered links from the November 22 release. CrawlSEO contributes recent crawl dates and the latest completed crawl's findings. See [the watchlist](monitor.json) for URLs and release details.

Collection failures produce a partial artifact and a failed run, so a missing source or request error remains visible. CrawlSEO runs its own scheduler. This workflow reads the latest crawl and marks it stale after eight days.

## Credentials and first run

- Configure GitHub Actions secrets `GSC_CLIENT_ID`, `GSC_CLIENT_SECRET`, `GSC_REFRESH_TOKEN` and `GSC_PROPERTY`. The Google grant must include `https://www.googleapis.com/auth/webmasters.readonly`. Use `sc-domain:safeimagetools.com` for the property. Use a dedicated reporting OAuth client. Keep site login credentials separate.
- In CrawlSEO, enable its read-only API and create an access key for the account that owns the site. Save it in GitHub Actions as `CRAWLSEO_API_KEY`.
- Run **Weekly SEO evidence** manually after the workflow is on the default branch. Check that Google inspection returns six results, the live links appear in the report, and the crawl details agree with CrawlSEO.

## Recover a failed Google authorization

1. Inspect the failed evidence artifact for the source status. If Google reports an expired or revoked grant, check the OAuth consent screen for the reporting client. [Google documents a seven-day lifetime for external apps in Testing](https://developers.google.com/identity/protocols/oauth2#expiration) with Search Console access. Confirm the actual client status before attributing the failure to that rule. Reissuing a testing grant can leave the next Monday run broken.
2. Have the property owner authorize offline read-only Search Console access for the matching client. Replace only the repository’s `GSC_REFRESH_TOKEN` when the client is unchanged. If the reporting client changes, update its client ID and secret together with the grant. Use the repository secret settings or protected standard input. Keep credentials and raw responses out of shell history, logs and issues.
3. Trigger a manual run with `gh workflow run seo-evidence.yml --ref main`. Check the new run’s collection status, paired windows, six URL inspections, sitemap and CrawlSEO output. Manual runs skip the scheduled issue reminder.
4. Verify the next scheduled run and the first run more than seven days after authorization. Preserve the failed artifacts as a record of missing evidence.

## Local run

Set the same five environment variables and run `node scripts/seo/collect-evidence.mjs`. The Markdown and JSON go to the ignored `.seo-output/` directory. The previous `SEO_USE_FIXTURES=1 pnpm seo:report` command remains available for a historical fixture report.
