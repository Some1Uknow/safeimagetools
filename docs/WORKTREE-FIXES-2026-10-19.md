# Worktree fixes and release evidence — 19 October 2026

## Scope

Follow-up to the complete 253-path audit and safe cosmetic release `888719ef1c2a6ad3b89e100bff9a3ae410cd564b`. Source fixes are split from MCP identity-sensitive changes and historical documentation. Research, security inventories, screenshots, logs and the alternate renamed plugin remain local. No production customer data, payments, database schema, rollout flags or MCP endpoint identifiers are changed.

## Implemented fixes

- Navigation: menu/account collision regression tests across signed-in/out widths 320–1440px; compact wordmark; desktop links at 1440px; keyboard close/focus preserved.
- Image editor: compact short-screen toolbar, bounded settings, correct phone navigation offset, visible landscape canvas/actions, and lossless reuse of same-size transparent PNG exports. SVG wordmark now has intrinsic dimensions for Firefox.
- Privacy tools and guides: metadata inspection/removal and opaque PNG redaction, linked navigation, factual content, schema, canonical and sitemap coverage. All 61 prior canonical routes remain; four additions bring the total to 65.
- Static verification: batch routes remain distinct from single-image tools; plugin validation is separate from website builds. Guide dates come from each article. Stable analytics `site_id` retained.
- Runtime: reconcile the authenticated Railway API gateway, resource metrics and trusted proxy source with hashes read from the deployed container. Preserve body limits, direct-origin rejection, existing staging gates and source IP handling. Add gateway and runtime CI regression checks; prepare an explicit minimal worker bundle.
- Security: Astro 7.2.8 and Sharp 0.35.5; compatible dependency lockfile refresh. Root and worker production dependency audits report zero advisories.
- Billing/auth: correct Premium browser navigation, retain public Google-only auth and disabled public checkout. Provider doubles and disposable loopback databases cover regressions without live charges.
- SEO reporting: verified `sc-domain:safeimagetools.com`, updated GitHub property secret, enforce property/origin alignment, distinguish historical fixtures from live reports, Node24 workflow and nonpublishing manual verification.
- MCP: retain `iloveimg-image-transform`, `iloveimg` alias, `iloveimg-chatgpt` package and `https://mcp.iloveimg.fun/mcp`; update visible brand/assets with separate plugin validation.
- Operations: current Cloudflare → Railway topology, deploy/rollback instructions and capabilities documented. Historical documents are archived with chronology preserved; narrow ignores retain local browser/design captures.

## Verification actually executed

Evidence directory: `/tmp/safeimagetools-fixes-20261019/` (local; not production assets).

| Check | Result |
|---|---|
| Production Node24 build / Astro checks | Passed; zero errors, warnings or hints; 138 logic and 13 SEO checks; 73 output pages, 65 canonical URLs |
| Exact staged candidate build and runtime suite | Passed; runtime 21/21; clean bundle gateway/staging 7/7 |
| Cloudflare Wrangler 4.151.1 dry run | Passed; asset and Worker packaging |
| Local auth / billing / native processing | 13, 17 and 16 checks passed |
| Billing browser journey | 3 passed, desktop Chromium and 320px WebKit, fake provider |
| Independent ExifTool output inspection | 9 passed |
| HTTP / sitemap / canonical checks | Passed |
| MCP Node22 input/tool/pixel/plugin and HTTP suites | Passed; 11 tool smoke cases, 38 pixel cases |
| Full nine-project browser run before final fixes | 1,184 passed; 26 failed; 113 planned skips. Failures were retained and investigated |
| Focused final privacy/editor/account/HEIC run | 240 passed; zero failures/skips/retries |
| Platform follow-up before final header adjustment | 115 passed; 2 clipped-action failures; 88 planned skips |
| Final Firefox/landscape platform run | 100 passed; zero failures/retries; 44 planned skips |
| Deployed privacy/navigation browser checks | 66 passed; zero failures/skips/retries; desktop Chromium and 320px Safari |
| Sandbox-only runtime attempt | Local listener denied with EPERM; repeated outside sandbox, 20/20 passed |
| First packaging attempt | No root Wrangler binary; repeated successfully using production-pinned `pnpm dlx wrangler@4.151.1` |
| First intermediate build attempt | Missing required PUBLIC_SITE_URL; configured production builds passed |

A custom live smoke script initially asserted the checkout flag at the wrong JSON level; corrected to the documented `data.checkoutEnabled` envelope and passed.

The full nine-project matrix was not rerun wholesale after every fix. Final focused runs cover each failure family. Browser emulation does not establish physical iOS multi-touch behavior.

## External acceptance still required

1. **SEO OAuth renewal:** the last scheduled GitHub run failed because its Google refresh token expired or was revoked. The connected Search Console integration can read the verified new property, but that does not renew GitHub's separate OAuth token. Renew the credentials in GitHub Actions, then run Weekly SEO Control Room with `publish_issue=false` and inspect its artifact. Do not substitute fixture data for live success.
2. **Plugin publisher workflow:** final portal attestations, actual installed ChatGPT client acceptance and publisher approval cannot be inferred from local MCP tests. Use the stable package; keep the renamed draft unpublished.
3. **Paid rollout / physical devices:** public checkout remains off. Real charge/refund acceptance and physical-device multi-touch remain separate, unexecuted gates.

## Release completion

- Final corrective CI: [39248002788](https://github.com/Some1Uknow/iluvimg/actions/runs/39248002788), successful website, MCP and Cloudflare deployment jobs.
- Live checks: auth capabilities Google=true/emailPassword=false; checkoutEnabled=false; all 61 previous canonicals preserved within 65 total; privacy routes, legacy/www redirects, unknown-route 404, direct-origin 403, worker image readiness and MCP initialization pass. Deployed staging-gate, gateway and package hashes match committed source.
- Website/initial MCP CI: [39247260610](https://github.com/Some1Uknow/iluvimg/actions/runs/39247260610), successful website, MCP and Cloudflare deployment jobs.
- Premium corrected deployment: `03295c75-2125-4952-8db6-bd24eba7437b` — SUCCESS. The initial candidate `645aa76a-fdb0-49bc-8419-2f393ede2d6b` FAILED startup because the shared staging gate imported legacy Vercel middleware. Fixed by extracting `api/_lib/staging-access.ts`, keeping the legacy adapter separately, removing middleware from the worker bundle, and adding a manifest/import regression. Clean worker install, 7 gateway/staging tests, Sharp encoding and ONNX import all passed. Railway needs no Vercel Functions dependency.
- MCP deployment: `1c6441d9-6822-446a-95ff-12e2e6d7fd18` — SUCCESS; stable health identity retained.
- Live SEO verification: [39247306728](https://github.com/Some1Uknow/iluvimg/actions/runs/39247306728) FAILED Google authentication (`Bad Request`); earlier scheduled logs explicitly reported an expired/revoked refresh token. No issue was published by this manual run. Live reporting remains BLOCKED.
- Source release commits: `9593331` website/privacy/security/runtime; `34bc8df` MCP branding; `f82809a` Vercel-free worker correction. Archive and evidence are a separate repository-only batch.

### Final workstream verdicts

| Workstream | Verdict | Acceptance / remaining dependency |
|---|---|---|
| Website privacy tools, guides, navigation, editor | READY | Build, output inspection, browser regression and deployed privacy flows pass |
| Railway gateway / worker security maintenance | READY | Clean dependency install, runtime regression and successful corrected deployment |
| MCP server display brand and stable connector package | READY | Node22 tool/pixel/HTTP/plugin tests, successful service deployment |
| SEO scheduled live reporting | BLOCKED | Source/property fixes shipped; renew separate GitHub OAuth credentials |
| Plugin portal publication / installed-client approval | BLOCKED | Publisher review and attestations remain external |
| Historical documentation and developer utilities | LOCAL ONLY | Committed to repository, excluded from runtime bundles |
| Research, security evidence, captures, renamed plugin draft | LOCAL ONLY | Retained on disk, excluded from commits/deployments |
| Generated PDF, withdrawn draft, old release manifests | OBSOLETE | Existing deletions accepted; originals remain in Git history, retained research archived |

The [complete file accounting](WORKTREE-FILE-ACCOUNTING-2026-10-19.csv) covers all 253 original dirty paths and added follow-up files, with one verdict and disposition per path. Precise local ignores retain captures on disk. The initial full matrix failures, planned skips, sandbox denial, missing local Wrangler binary, unconfigured intermediate build and failed first worker deployment are disclosed above.

## Preserved residual worktree

Immediately after the release/documentation commits, 73 untracked local research, security, screenshot/log and unpublished-plugin files remained. No tracked source modification or deletion remains. Previously inventoried browser/design captures are retained under narrow ignores. The accounting CSV contains 283 rows: all 253 original dirty paths plus follow-up additions, with no unclassified residual path. It assigns operational SEO files BLOCKED until OAuth renewal.

### Subsequent cleanup — 19 October 2026

At the owner’s request, 64 obsolete untracked files and 55 ignored generated capture/report files were removed (16,695,006 bytes total). Nine useful research, brand and security evidence files were retained in the [archive index](../archive/README.md). Historical security concerns remain documented rather than silently discarded. This supersedes the earlier local-artifact retention status above; production source and the active MCP bundle were unchanged. The accounting CSV records each removed or archived path.
