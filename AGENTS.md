# Agent workflow

Before pushing to the `staging` branch, read [docs/staging-push-workflow.md](docs/staging-push-workflow.md) and follow it. The short version is: preserve unrelated dirty work, fetch and compare `origin/staging`, integrate on top of the current remote staging tip, run the required checks, and use a fast-forward-only push. Never force-push staging.
