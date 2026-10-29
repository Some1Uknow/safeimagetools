# SafeImageTools staging release scope

## Starting point

- Original working branch: `fix/lighthouse-performance-20261027`, at `da57807c75de03640dbeed64727db76aa551c476` when the release review began. Its mixed worktree remains intact.
- Isolated release worktree: branch `release/safeimagetools-stage-2026-10-28`, based on `origin/staging` at `25ba6eeefa2e382bbbee707418d820294cb44071`. The candidate has local edits only and has not yet been committed or pushed. Local pre-push checks pass; the user authorized creating the staging release.
- Starting remote refs: `origin/staging` at `25ba6eeefa2e382bbbee707418d820294cb44071`; `origin/main` at `800c44f5270bcbbde1c673c22a92537db5435225`.
- The working tree had 82 tracked-file changes and untracked implementation, test, documentation, and report files. The initial exact file inventory is in `starting-status.txt` and the starting refs are in `starting-refs.json`.
- No changes have been reset, cleaned, or discarded. The isolated release worktree keeps the original mixed branch and unrelated changes out of the release candidate. The user has authorized the full staging-based release after reviewing the visible-change list. Remote operations remain gated on passing PR checks, a staging backup and migration, and remote sign-off.

## Intended release groups

1. **Browser utility tools and output contract:** utility processors, workspace and batch UI, operation registry and FAQs, image signature detection, cancellation/resource cleanup, format policy, and explicit format/utility/batch tests.
2. **Batch safety and credit lifecycle:** per-file partial results, existing first-five/credit behavior, cancellation and reservation settlement/release, API validation, corresponding integration tests, and additive migration 011 to permit crop/watermark task reservations while preserving existing rows and prior migration checksums.
3. **PDF/GIF correctness:** source animation semantics, output limits, PDF orientation and page rendering, and tests which decode the resulting media.
4. **Search and release infrastructure required by these pages:** accurate public copy and metadata, generated Markdown/worker negotiation if still required by current main, staging-only build settings, noindex/static-output guards, and workflow coverage against the uploaded artifact.
5. **Analytics and privacy corrections:** only changes that pass the analytics and rendered-output regression checks. AdSense remains disabled in output, matching the prior user request.

The future Instagram/TikTok-specific and passport-photo country categories are explicitly outside this release; they remain future product work.

## Lighthouse and asset evidence

The pre-release Lighthouse log has runs for the homepage, resize tool, and background remover, but every run identifies `da57807` with `workingTreeDirty=true`. It therefore does not provide a clean before/after comparison of this candidate. Scores range from 92 to 100; mobile LCP entries are approximately 2.71–3.01 seconds and desktop homepage LCP is approximately 0.65 seconds. These observations are diagnostic only and do not establish a Lighthouse score improvement.

The 12 changed WebP thumbnails were measured against both the original `HEAD` and current `origin/staging` before release inclusion. They are 651,754 bytes at the original `HEAD`, but current staging already contains the smaller 277,138-byte set. The dirty candidate assets are byte-identical to staging, so they contribute no additional asset change to this release. The 374,616-byte / 57.5% reduction is already in staging and is not credited to this release.

Responsive-image/loading, stylesheet inlining, and hydration changes from the prior Lighthouse work are already part of the current staging baseline. They are not release changes. This release will not claim a new Lighthouse improvement; its own contribution will be checked for visual and runtime regressions on the staging-based candidate.

## Excluded working-tree items

- The modified `reports/new-pages-2026-10-19/browser/gemini.png` and untracked screenshot collections under `reports/phase2.5-*` are pre-existing review artifacts, not release source.
- `docs/growth/`, `docs/seo-growth-implementation-plan-2026-10-27.md`, `reports/seo-growth-2026-10-27/`, and `reports/tool-expansion-2026-10-28/PLAN.md` remain review/planning material unless a test or implementation change requires a user-facing policy document.
- Lighthouse run logs are local/ignored evidence, not deployed assets.

This file records the intended scope before release files are committed. The current staging ref also contains Markdown negotiation, performance scripts, the optimized logo and thumbnail assets, and the empty API-404 normalization. The stale worker diff from the older working branch is therefore excluded; importing it would remove the staging worker's 404 normalization. The isolated candidate retains the current staging versions and adds the reviewed release changes. This file will be updated with final included/excluded paths, test evidence, SHAs, and any scope changes before staging sign-off.
