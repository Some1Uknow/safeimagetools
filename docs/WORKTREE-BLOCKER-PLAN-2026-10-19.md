# Remaining worktree blockers — 19 October 2026

Baseline audited: `9fbadc274ee65876f0bccf3bf3908b278c856865`.
The audit classified all 253 dirty paths. This plan accompanies the selective release of 24 READY files. Unfinished source, local evidence, historical deletions, the MCP rebrand and the obsolete CI rollback remain outside that release.

## Resolution update — 19 October 2026

The fixes are implemented and verified; see [release evidence and residual gates](WORKTREE-FIXES-2026-10-19.md). NAV, STATIC, CI, GUIDE, COPY, ANALYTICS, BILLING-TEST and DOCS have source fixes and passing focused checks. Privacy output checks, disposable-database auth/billing tests and native image processing pass. Root and worker production dependency scans report zero advisories after Astro 7.2.8 and Sharp 0.35.5 updates.

The Railway source now includes the authenticated API gateway, trusted-proxy handling and metrics that were already deployed but missing from this repository. Deployed source hashes were read back before reconciliation. No new database migration, secret or admission-flag change is required.

MCP keeps `mcp.iloveimg.fun`, `iloveimg-image-transform`, the `iloveimg` connector alias and `iloveimg-chatgpt` package identity. Only visible branding/listing assets change. The alternate renamed package was removed in the subsequent 19 October cleanup.

Remaining external acceptance: GitHub's Search Console refresh token was expired/revoked in the last scheduled run. The verified property is now `sc-domain:safeimagetools.com`; the OAuth credentials need renewal before live scheduled reporting can pass. Plugin publisher attestations/review and physical-device multi-touch acceptance remain separate checks. Public checkout remains disabled.

## Release order

1. Ship the reviewed cosmetic/internal-name subset through the existing production pipeline.
2. Fix the release gates and navigation, then release the privacy tools and supporting guides together.
3. Validate and release SEO reporting configuration independently when Search Console access is confirmed.
4. Update MCP branding/listing separately after installed-client and publisher continuity is established.
5. Handle archive moves and local artifacts in a repository-only cleanup batch.

Native decoder security updates are a separate high-priority maintenance batch. They do not belong in the cosmetic commit.

## Blocker register

| Priority | ID | Action | Files | Dependency and acceptance |
|---|---|---|---|---|
| P1 | NAV | Repair menu/account overlap in the pending navbar layout. Reserve space for both controls and adjust breakpoints/shrink behavior. | `src/components/SiteNav.astro`; `tests/e2e/navigation.spec.ts`; `tests/e2e/account-dashboard.spec.ts` | Both menu and Login must accept ordinary clicks at 320, 360, 390, 768, 1280 and 1365px, signed in/out. Escape closes menu and restores focus. No horizontal overflow or forced-click workaround. Decide intended mobile height before updating its assertion. |
| P1 | STATIC | Restore separate classification for batch routes in the pending static verifier. | `scripts/verify-static-output.mjs` | Restore exclusions from single-tool footer/catalogue/heading/schema loops while retaining explicit batch sitemap checks. Keep new privacy assertions. Normal configured build must pass without suppressing assertions. The audit recorded 39 downstream assertion failures from this classification change. |
| P1 | CI | Exclude the obsolete local workflow rollback from future commits. Preserve HEAD's Node/pnpm setup, Wrangler 4.151.1 pin and SEO/IndexNow path triggers. | `.github/workflows/production-checks.yml` | Review the intended delta against HEAD before resolving it. Do not delete the workflow or redeploy from the dirty working directory. |
| P2 | GUIDE | Replace the existing fixed October 10 date expectation with each guide's actual date. | `tests/e2e/guides.spec.ts`; pending `lib/guide-articles.json`; `src/pages/guides/[slug].astro` | Add optional `updated` fixture typing; derive expected visible date. Preserve Article schema and all-guide coverage. October 17 privacy guides retain their factual dates. |
| P2 | COPY | Correct accidental rebrand grammar in pending copy. | `lib/tools.ts`; `lib/tool-seo-content.ts`; `lib/faq.json`; `src/pages/sign-up.astro`; `src/pages/terms.astro` | Replace “an SafeImageTools” with “a SafeImageTools”; rewrite the terms description naturally. Review rendered titles/descriptions/FAQ text without unrelated copy changes. |
| P2 | ANALYTICS | Keep the historical `site_id`, or explicitly migrate dependent dashboards and comparisons. | `lib/analytics.ts` | The pending change replaces `iloveimg.fun` with `SafeImageTools`. Hostname classification already supports both domains. Acceptance requires either stable ID preservation or documented filters/cohort migration and a sanitized event check. No new analytics token is required. |
| P2 | BILLING-TEST | Repair the pre-existing browser test's account-section navigation. | `tests/premium/02.e2e.mjs:164` | Visit `/account#premium` or activate Premium before waiting for its heading. Complete mocked checkout/status/portal assertions against a disposable local database. No live charge. The Node billing integration suite already passes. |
| P2 | DOCS | Reconcile operations docs with the deployed Cloudflare-to-Railway API topology and actual capability flags. Correct the browser-test command. | `docs/PREMIUM-PRODUCTION-READINESS.md`; `specs/premium/{01-accounts-and-runtime,09-production-completion-plan,CONTRACTS,FOLLOW-UP-PROMPT,MANUAL-LAUNCH-CHECKLIST,PRODUCTION-READINESS,RUNBOOK}.md`; `tests/e2e/README.md` | Remove contradictory Vercel-only/not-deployed assumptions where inaccurate, retaining historical evidence as dated records. Use configured build followed by `pnpm test:e2e:built`; `test:e2e` is absent. Do not change provider resources based solely on old checklists. |
| External | GSC | Verify new-domain Search Console property and read-only OAuth access before changing scheduled reporting. | `seo-agent/{config.json,README.md,brief.md}`; `scripts/seo/check-site-health.mjs`; `tests/seo/seo-agent.test.mjs` | Confirm exact `GSC_PROPERTY` domain or URL-prefix property. Run read-only reporting, check origin consistency and distinguish old fixture snapshots from current data. No indexing submissions are needed to validate reporting. |
| External | MCP | Establish branding-update continuity for the existing OpenAI submission and installed clients. | Pending `mcp-app/**`, deleted `plugins/iloveimg-chatgpt/**`, new `plugins/safeimagetools-chatgpt/**`, `docs/openai-plugin-submission.md` | Keep `https://mcp.iloveimg.fun/mcp` working. Review plugin slug, connection alias and server identity changes. Confirm publisher update semantics and installed-client transformation/download flow before changing the live service/listing. Local Node22 protocol/tool/pixel/HTTP tests alone cannot establish publisher compatibility. |
| P1 maintenance | DECODERS | Patch vulnerable native image dependencies in an independent reviewed change. | `background-service/package.json` and lock; root `package.json`/lock and affected transitive dependencies | Audit found Sharp 0.34.5 advisories and Astro 7.2.7 AVIF advisory. Select compatible patched versions; test native decoding, model processing, dimensions, alpha, colors and malformed-input behavior. Re-run dependency scans. Assess exposed paths; advisory severity is not proof every finding is exploitable in static hosting. Do not roll out the image worker for a package-name-only change. |

## Privacy-tool release bundle

Core engines and output validation passed the audit. Release packaging still depends on STATIC, GUIDE and COPY; include NAV only after its fix passes.

Keep these dependencies together:

- `components/MetadataRemover.tsx`, `lib/image-metadata.ts`, `lib/image-metadata.worker.ts`, `lib/metadata-details.ts`, and the `exifr` dependency/lockfile entries.
- `components/ImageRedactor.tsx` and `lib/redaction.ts`. Redactor also imports the shared metadata/container parser.
- Metadata/redaction registry and validation changes in `lib/tools.ts`, branches/imports in `src/components/ToolPage.astro`, demos, structured data and relevant tool SEO content.
- Both new tools cross-link through `lib/related-tools.ts` and supporting content. Ship together, or remove only the unreleased cross-links in a deliberately smaller candidate.
- Two guide entries, guide covers/topic filter, individual update dates, command/source rendering, guide browser tests and factual copy.
- New unit tests, synthetic metadata fixture, browser tests and optional independent ExifTool verifier. Split `package.json` feature tests/dependencies from its local `dev:ux-review` script.

No new backend endpoint, schema migration, billing setting, secret or Cloudflare binding is required by these browser tools. Retain ICC/profile and anonymity caveats. Automated mobile tests are emulation; physical iOS/Android finger dragging remains an additional manual check.

## Mixed-file staging rules

- `src/components/ToolPage.astro`: cosmetic spacing is separate from new component imports/render branches.
- `lib/tools.ts` and `lib/tool-seo-content.ts`: new tool definitions are separate from erroneous substitutions in existing pages.
- `package.json`: package name, privacy dependency/test commands and local review command are separate changes.
- `scripts/verify-static-output.mjs`: keep privacy/brand assertions; fix batch classification; avoid forcing the website release to publish the renamed plugin bundle.
- `src/components/SiteNav.astro`: privacy menu entries are separate from the currently broken sizing/layout changes.
- Archive original deletions must be paired with destination files and link updates. Never use `git add .` for these release batches.

## Local evidence and cleanup

Retain screenshots, logs, browser snapshots, security inventories and research privately. Do not copy them into `public/` or `dist/`. Useful repository docs may be committed separately after review.

- Pair 17 historical document moves with 18 archive destinations/index and README/docs/PDF-generator references. Twelve pairs are identical; five only change relative links.
- Three humanizer JSON evidence targets were already missing; the archive README discloses this. Do not invent replacement evidence.
- The generated action-plan PDF, withdrawn upload-checker draft and three superseded SEO release instructions/manifests are candidates for eventual removal. Review their rationale before accepting existing deletions.
- The old metadata finish review predates the readable-values request; the earlier “no new dependencies” statement predates `exifr`. Keep chronology clear.
- Consider precise ignores for `.impeccable/review/` and `.playwright-mcp/`. Avoid blanket report/JSON ignores.
- Retain `scripts/dev-ux-review.mjs` only as local tooling; it requires an explicitly isolated test database and model runtime.

## Acceptance gates for the next website candidate

Run on an isolated candidate assembled from committed HEAD plus the intended changes:

1. Production Node24: `PUBLIC_SITE_URL=https://safeimagetools.com pnpm build` with all validators passing normally.
2. Relevant full Chrome/mobile Safari regression tests; new privacy/guide tests in Firefox and 320px Safari. Report skips and first-attempt failures.
3. Metadata output inspection with independent ExifTool plus decoded-pixel/orientation comparisons; redaction download pixel/alpha/metadata checks.
4. Auth/billing/image integration against a disposable loopback test database and provider doubles. Repair and pass the billing browser journey.
5. HTTP routes, XML/TXT sitemap equality, canonical/schema content, redirects and unknown-route 404; preserve all 61 existing canonical URLs. The four pending privacy/tool-guide URLs must be additive.
6. Wrangler dry run using committed configuration. Preserve existing Worker name/routes/proxy bindings and the pinned CI toolchain.
7. Publish only the checked commit. Observe CI/deployment success and verify public UI, routes and read-only auth/billing capabilities. No real payment or production test mutation is needed for this release.

## Audit evidence and limits

The full worktree audit is retained locally under `/tmp/safeimagetools-audit-20261019/` with all-file CSV/JSON accounting and raw checks. This path is a local evidence location, not a portable dependency of this document.

Audit results: 138 logic passes, 12 SEO passes; full Chrome/mobile Safari 281 passes, five failures and four explicit skips; focused browser matrix 120 passes/six failures; privacy Firefox 30 passes; ExifTool nine passes; Node24 auth/billing/native-image integration passes; Node22 MCP tests pass. The entire dirty worktree build failed STATIC while clean HEAD passed. Those historical totals do not substitute for checks on the next selected candidate.

Live read-only observations on 19 October: Google-only capabilities, public checkout disabled, existing USD 1.99/month and USD 19.99/year plans, 61 sitemap canonicals, old/www domain path-preserving redirects, and healthy existing MCP service identity. Provider dashboard state and real-payment/IdP acceptance were not re-certified.
