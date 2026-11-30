# Contributing to SafeImageTools

Thanks for your interest. Contributions are accepted under AGPL-3.0-only.

## Setup

```bash
git clone https://github.com/Some1Uknow/safeimagetools
cd safeimagetools
pnpm install
pnpm dev          # http://localhost:4321 — every free tool works, no backend
```

Node 24 and pnpm 10 are what CI uses (`.nvmrc`-equivalent versions are
pinned in the workflows). Optional configuration: copy `.env.example` to
`.env.local`. Nothing is required — analytics, sign-in, payments and premium
jobs are all disabled when their variables are unset. Running the optional
API/billing stack locally is described in `docs/LOCAL_TESTING.md`.

## Project layout

| Path | What lives there |
|---|---|
| `src/pages/` | Prerendered routes: homepage, tool `[slug]` pages, guides |
| `components/` | Astro site components; `components/editor/` is the React island |
| `lib/` | Tool registry (`tools.ts`) and the client-side image engine |
| `lib/i18n/` | English/French localization |
| `api/` | Optional server routes: auth, billing, premium jobs |
| `background-service/` | Premium image worker (Docker) |
| `scripts/` | Build, verification and ops scripts |
| `tests/` | `node --test` unit suites + Playwright browser suites |
| `docs/` | Developer and tool-authoring documentation |

## Development workflow

1. **Branch from `staging`** — it is the default working branch and the tip
   of active development.
2. **Make a focused change.** Keep pull requests small; one concern per PR.
   No new runtime dependencies unless essential — justify them in the PR.
3. **Run the checks** (below). CI runs the same set on every PR, so run them
   locally first to save a round-trip.
4. **Open a pull request against `staging`.** Describe what changed and why;
   for tool changes, note how you verified output formats.
5. After review, changes merge to `staging`, run the full staging
   deployment checks, and are promoted `staging` → `main` by the maintainer
   through the existing guarded promotion PR. **Never push to `main`
   directly** — a guard workflow rejects anything that is not a same-repo
   `staging` PR.

### Checks and tests

```bash
pnpm check              # types (astro check)
pnpm lint               # eslint
pnpm test:logic         # unit tests for the image pipeline
pnpm test:seo           # sitemap/SEO verifier tests
pnpm build:ci           # production build + full verification suite
pnpm test:formats       # browser format-contract suite (needs dist/)
pnpm test:utilities     # browser tool-workflow suite (needs dist/)
```

The Playwright suites run against a built `dist/` — run `pnpm build:ci`
before them. `pnpm build` runs check + lint + tests + the full build, the
same gate CI uses.

### Adding or changing a tool

Follow `docs/ADDING_A_NEW_TOOL.md` — the single playbook covering research,
registry/runtime implementation, content, privacy copy, tests and QA.
Output-format behavior is contract-tested: run `pnpm test:formats` after any
tool change. Localization: user-facing copy goes through
`lib/i18n/` — see `lib/i18n/locales.ts` and the `fr` message files.

### Commit messages

Plain, descriptive, lowercase-summary style, e.g.
`feat: add exact-pixel resize`, `fix: heic rotation on safari`. No strict
convention enforced — match the existing `git log`.

## What makes a good contribution

- **Bug fixes** with a reproducing test.
- **New tools** that fit the privacy-first, client-side model (no server
  uploads).
- **Localization** improvements and new locales.
- **Browser compatibility** fixes and reports (the
  `test:utilities:webkit` suite covers Safari).
- **Performance** work on the client-side engine.

Not accepted: tools that require uploading user images to a third-party
service, new analytics/trackers, or advertising.

## Reporting bugs and security issues

- Bugs: open a GitHub issue with steps to reproduce, browser, OS and — for
  tool bugs — a sample input image.
- Security: do **not** open a public issue — see `SECURITY.md`
  (private vulnerability reporting or safeimagetools@proton.me).

## License

By contributing you agree your contribution is licensed under the project
license, AGPL-3.0-only (see `LICENSE`).
