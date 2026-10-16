# SEO-only release plan

Prepared from the committed experiment-official-sdk branch, not by staging the dirty working tree. See manifest.json for the exact base commit and file list. No commit, push or deployment has been made.

## Include

- 13 new question-led guides, their article schema, visible dates, internal links and existing real examples.
- The 17-card guides grid, topic filters, new instructional thumbnails and reproducible thumbnail renderer.
- Homepage heading/subheading centering and divider removal.
- Useful guide links on tool pages, compression comparison slider and compression/upload guidance.
- Guide-to-tool click tracking: only guide_slug and link_source properties plus the existing Mixpanel configuration typing compatibility fix. Other analytics changes stay out.
- One factual privacy sentence required by the committed content verifier; no AI privacy copy.
- Static SEO verification and guide/growth browser tests.

The existing llms.txt and sitemap implementations read the guide registry, so the new guides enter both without bringing in the unrelated AI text changes.

## Exclude

Batch processor, checkout and pass clients, all payment APIs, batch tests and batch documentation. Also exclude package.json, pnpm-lock.yaml, vercel.json, CI changes, converter analytics edits, model assets, AI background tools, their registry/demo/schema/footer edits and AI privacy copy, and unrelated research reports. Keeping the AI functionality out makes this strictly a content/UI SEO release.

## Shared files

Do not stage entire files from the current workspace. ToolPage.astro mixes AI functionality with homepage styling, guide links and the comparison section. tool-seo-content.ts mixes compression guidance with AI content. verify-static-output.mjs mixes guide checks with AI routes. privacy.astro needs only the factual analytics sentence. analytics.ts mixes guide properties with other analytics work. The preparation script extracts only the intended changes into an isolated committed-code copy at /private/tmp/iluvimg-seo-only-2026-10-10.

## Push procedure

1. Fetch origin and compare the manifest base with the intended PR target. Rebase the SEO patch onto the target if needed; do not carry unrelated commits from the experiment branch.
2. Create a clean worktree/branch named seo/guides-and-visual-covers from that target.
3. Apply the prepared SEO-only patch and explicit new-file/asset manifest. Do not use git add . in the original workspace.
4. Run the full production build in that worktree. Run guide grid, guide article, and growth browser tests against its built output. Check sitemap/llms coverage and all 17 cover images.
5. Inspect git diff --cached --name-status and the full staged diff. Verify no batch, payment, API, model, dependency or deployment configuration changes. Compare excluded files to the branch base byte-for-byte.
6. Commit the reviewed changes, push only seo/guides-and-visual-covers, and open a PR describing the content/UI changes and isolated validation. Do not push the dirty experiment branch.
7. Deployment is a separate action after PR review. Check production tracking and indexability after it is live; traffic gains require measurement.

## Reproduce the isolated copy

From the original workspace run python3 reports/seo-only-release-2026-10-10/prepare_seo_release.py. It leaves the original files and git index untouched. The copy uses the existing node_modules only for local verification; a release worktree must install from its unchanged lockfile.

## Validation completed

- Isolated production build: passed, 109 checked files with no diagnostics; 61 built pages and 57 canonical routes verified. This uses the unchanged committed batch implementation, not the pending batch/payment edits.
- Desktop Chromium and mobile WebKit: 6 checks passed for the grid/thumbnails/filters, all 13 question guides without JavaScript, and keyboard-operated compression comparison. Two opt-in asset-capture tests skipped.
- SEO-only binary patch: exported as seo-only.patch with 60 explicitly listed files (release-files.txt); git apply --check passed against the committed versions.
- Build isolation revealed two committed compatibility issues: the Mixpanel configuration typing and a privacy sentence expected by the existing content verifier. The release contains only those small compatibility fixes alongside guide tracking, not the other analytics or AI edits.
- Current local page: http://127.0.0.1:4323/guides. Isolated built preview: http://127.0.0.1:4357/guides.
