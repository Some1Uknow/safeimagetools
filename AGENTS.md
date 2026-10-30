# Agent workflow

Before every new coding task, run `node scripts/git-preflight.mjs --start` in the worktree you intend to edit. Fetch happens inside that command. If it fails, do not edit that checkout.

A failed preflight means the checkout is dirty, detached, stale, diverged, or on `main` or `staging`, or `origin/staging` could not be fetched. Preserve the tree. Do not reset, stash, clean, or force-push it. Create a new worktree from the fetched `origin/staging` on a feature branch and do the task there.

During a task that already passed `--start`, run `node scripts/git-preflight.mjs` again before a commit or pull request. A dirty worktree is expected then and is not a failure. The branch must still contain `origin/staging`, and it must not be `main` or `staging`.

Changes reach staging through a feature branch and a pull request. Read [docs/staging-push-workflow.md](docs/staging-push-workflow.md). Do not push directly to `staging` or `main`, and never force-push either branch.
