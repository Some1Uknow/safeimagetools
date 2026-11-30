# Contributing to SafeImageTools

Thanks for your interest. Contributions are accepted under AGPL-3.0-only.

## Setup

```bash
git clone https://github.com/Some1Uknow/safeimagetools
cd safeimagetools
pnpm install
pnpm dev          # http://localhost:4321 — all image tools run fully in-browser
```

Optional configuration: copy `.env.example` to `.env.local`. Everything works
without it; see `docs/LOCAL_TESTING.md` for running the optional API/billing
runtime locally.

## Workflow

- `staging` is the working branch. Branch from it and open pull requests
  against `staging`. Releases are merged `staging` → `main`.
- CI must pass: `pnpm check`, `pnpm lint`, `pnpm test:logic`, `pnpm test:seo`.
- New tools follow `docs/ADDING_A_NEW_TOOL.md`. Output-format behavior is
  covered by `pnpm test:formats`.
- Keep changes minimal and focused. No new runtime dependencies unless
  essential.

## Reporting bugs and security issues

- Bugs: open a GitHub issue with steps to reproduce and your browser/OS.
- Security: do **not** open a public issue — see `SECURITY.md`.

## License

By contributing you agree your contribution is licensed under the project
license, AGPL-3.0-only (see `LICENSE`).
