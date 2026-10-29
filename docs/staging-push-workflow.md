# Staging push workflow

Use this checklist every time a reviewed change is ready for staging. The repository's staging deployment is triggered by a push to `staging`; do not run a direct production or staging deploy command as a substitute.

## 1. Preserve the starting state

Run these read-only checks before changing branches or creating commits:

```sh
git status --short
git branch --show-current
git log -1 --oneline
```

Record the existing dirty files. They belong to the user unless explicitly included in the release. Do not reset, checkout, stash, clean, or delete them as part of a staging push.

## 2. Check the remote before integrating

```sh
git fetch origin staging
git rev-list --left-right --count HEAD...origin/staging
git log --oneline --decorate -8 origin/staging
```

Interpret the counts before pushing:

- `0 0`: the local tip and staging are equal.
- `N 0`: the local branch is ahead; a fast-forward push may be possible after checks.
- `0 N`: staging moved; do not push the local branch directly. Rebase or port only the reviewed release changes onto `origin/staging` in an isolated worktree.
- `N M`: the histories diverged; use an isolated integration worktree based on `origin/staging`, resolve only the reviewed release changes, and review the resulting diff.

When the current worktree is dirty or contains unrelated reports, use a temporary worktree based on the remote staging tip. This keeps branch switching from carrying unrelated files into the release:

```sh
git worktree add --detach /private/tmp/iluvimg-staging-release origin/staging
```

Apply or cherry-pick only the intended changes there. Do not overwrite the original worktree.

## 3. Required validation

At minimum, run:

```sh
pnpm check
pnpm lint
pnpm test:logic
PUBLIC_MIXPANEL_TOKEN=test-token \
PUBLIC_SITE_URL=https://safeimagetools-staging.raghu250407.workers.dev \
PUBLIC_DEPLOYMENT_ENVIRONMENT=staging \
PUBLIC_RELEASE_VERSION=local-prepush \
pnpm build:ci
```

For analytics changes, also run the focused browser suite with a test token and verify event order, failure/retry behavior, navigation, and privacy properties. Do not use a production Mixpanel token in local tests or commit any token.

For release-risk changes, run the relevant focused E2E and runtime checks from `pnpm verify:prepush`. Treat an unrelated pre-existing test failure as a release note; do not change product behavior merely to make an unrelated assertion pass.

Before committing:

```sh
git diff --check
git status --short
```

## 4. Commit and push safely

Review the staged file list and commit only the intended release files. Then push the integration tip explicitly:

```sh
git add <reviewed-files>
git commit -m "<reviewed release message>"
git push origin HEAD:staging
```

The push must be a normal fast-forward push. Never use `--force`, `--force-with-lease`, `git reset --hard`, or broad cleanup commands for staging. If the push is rejected because staging moved again, fetch again, create a fresh integration worktree, and repeat the review.

After a successful push:

```sh
git fetch origin staging
git log -1 --oneline origin/staging
git status --short
```

Report the pushed commit, checks run, any known unrelated test failures, and confirm that the original worktree's unrelated files were left untouched. Do not claim deployment success until the repository's staging workflow reports it.

## 5. Privacy and analytics guardrails

- Keep Mixpanel autocapture and session replay disabled.
- Use only the test token for local browser verification.
- Never send emails, filenames, image contents, pixels, blobs, or other sensitive identifiers to Mixpanel.
- Preserve consent, internal-traffic filtering, and anonymous visitor tracking.
- Authenticated Mixpanel identity may use only a stable opaque internal account ID; logout must call `reset()`.
