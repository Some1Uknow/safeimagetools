# Staging pull request workflow

Use this checklist when a reviewed change is ready for staging. A push to `staging` is what starts the staging deployment. That push comes from merging a pull request, not from a direct push. Do not run a production or staging deploy command as a substitute.

## 1. Start from a fresh feature branch

Before editing, run:

```sh
node scripts/git-preflight.mjs --start
```

The command fetches `origin/staging` and exits non-zero when the checkout is dirty, detached, stale, diverged, or already on `main` or `staging`, and when the fetch fails. Do not start the task in a failed checkout.

Preserve a dirty or divergent tree. Create a new worktree from the fetched staging tip and a feature branch:

```sh
git fetch origin staging
git worktree add -b feat/<short-name> /private/tmp/iluvimg-<short-name> origin/staging
```

Do not reset, stash, clean, or delete the original checkout. Do not commit on `main` or `staging`.

## 2. Keep the branch current

Before committing, run:

```sh
node scripts/git-preflight.mjs
```

A dirty tree is allowed at this point. The command still fails if `origin/staging` is no longer an ancestor of `HEAD`, if the branch is `main` or `staging`, or if the fetch fails. If staging moved, leave this branch as it is and port the reviewed changes onto a new worktree from the updated `origin/staging`. Do not force-push.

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

## 4. Commit and open a pull request

Review the staged file list and commit only the intended files on the feature branch. Push that branch and open a pull request into `staging`.

```sh
git add <reviewed-files>
git commit -m "<reviewed change message>"
git push -u origin HEAD
gh pr create --base staging --head <feature-branch>
```

Do not run `git push origin HEAD:staging`. Do not use `--force` or `--force-with-lease`. If the pull request is behind `staging`, update the feature branch from the current `origin/staging` in a clean worktree and push the feature branch again.

After the pull request merges, confirm the staging workflow. Do not claim deployment success until that workflow reports it. Report the merge commit, the checks that ran, and any unrelated test failures. Confirm the original worktree was left untouched.

## 5. Privacy and analytics guardrails

- Keep Mixpanel autocapture and session replay disabled.
- Use only the test token for local browser verification.
- Never send emails, filenames, image contents, pixels, blobs, or other sensitive identifiers to Mixpanel.
- Preserve consent, internal-traffic filtering, and anonymous visitor tracking.
- Authenticated Mixpanel identity may use only a stable opaque internal account ID; logout must call `reset()`.
