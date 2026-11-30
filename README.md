<p align="center">
  <a href="https://safeimagetools.com">
    <img src="public/screenshots/homepage.webp" alt="SafeImageTools — privacy-first, in-browser image tools" width="100%">
  </a>
</p>

<h1 align="center">SafeImageTools</h1>

<p align="center">
  <b>Privacy-first image tools that run entirely in your browser.</b><br/>
  Resize, compress, convert, crop, batch and edit images without uploading them anywhere.
</p>

<p align="center">
  <a href="https://safeimagetools.com"><b>Website</b></a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#self-hosting">Self-hosting</a> ·
  <a href="CONTRIBUTING.md">Contributing</a> ·
  <a href="SECURITY.md">Security</a>
</p>

<p align="center">
  <a href="LICENSE"><img alt="License: AGPL-3.0-only" src="https://img.shields.io/badge/license-AGPL--3.0--only-blue.svg"></a>
  <a href="https://github.com/Some1Uknow/safeimagetools/graphs/contributors"><img alt="PRs welcome" src="https://img.shields.io/badge/PRs-welcome-brightgreen.svg?style=flat"></a>
  <a href="https://safeimagetools.com"><img alt="Website" src="https://img.shields.io/website?url=https%3A%2F%2Fsafeimagetools.com"></a>
</p>

Almost every "free online image tool" uploads your photos to a server, where
they can be stored, read by third parties or used for training. SafeImageTools
takes the opposite position: **your images never leave your device.** Reading,
editing and exporting all happen locally with Canvas and WebAssembly — the
server only ships static pages. English and French interfaces, ~48 tools,
mobile and desktop, no account or ads required.

## Features

- 🔒 **Private by architecture, not by promise** — free tools are 100%
  client-side; there is no upload endpoint for them to leak through.
- 🛠 **~48 image tools** on one shared client-side engine, generated from a
  typed registry: resize, compress, convert, crop, adjust, filters, redact,
  EXIF, AI detection, batch — [full list below](#tools).
- 🎚 **An actual editor** — a React island with Canvas state, direct
  manipulation, live previews and multi-format export (JPG, PNG, WebP, AVIF,
  PDF).
- 📦 **Batch processing** — resize/compress/convert/crop/watermark many files
  at once with ZIP export, all on-device.
- 🤖 **Local AI models** — background removal (U²-Net) and AI image
  detection run as ONNX models *in your browser*; nothing is sent anywhere.
- 🌐 **Localization** — English and French, community-translatable.
- 📄 **Privacy tooling** — blur-based redaction, EXIF stripping and an
  EXIF viewer so you can check before you share.
- ⚡ **Fast and crawlable** — a static Astro site: prerendered pages, tiny
  islands, works offline once loaded.
- 🧪 **Seriously tested** — 200+ unit tests plus Playwright browser suites
  that contract-test output formats across Chrome and WebKit.
- 🆓 **Open source (AGPL-3.0-only)** — audit it, fork it, self-host it.

## Privacy

Like [Squoosh](https://github.com/GoogleChromeLabs/squoosh), SafeImageTools
never sends your image to a server. All image processing happens locally in
your browser.

| What | Where it happens |
|---|---|
| Free tool processing (all ~48 tools) | Your browser — Canvas/WASM/ONNX. No upload, no copy, no retention. |
| Batch ZIP creation | Your device. |
| AI detection & background removal | Your browser, with locally-bundled models. |
| Account sign-in, premium heavy jobs, payments | The optional API backend — only if *you* choose those features on the hosted site. |

Analytics on the hosted site are opt-in-by-build, event-only (no page views,
autocapture, recordings or persistent storage) and can be compiled out
entirely. A self-hosted instance has no analytics by default.

## Tools

All tools are available at `https://safeimagetools.com/<slug>`, are generated
from `lib/tools.ts`, and work without an account.

| Category | Tools (live links) |
|---|---|
| **Resize** | [Free resize](https://safeimagetools.com/resize-image) · exact-pixel resize · [square fit](https://safeimagetools.com/square-image) · [passport photo 600×600](https://safeimagetools.com/passport-size-photo) · [print sheets](https://safeimagetools.com/passport-photo-maker) · presets: [1080×1080](https://safeimagetools.com/resize-image-1080x1080), [1080×1920](https://safeimagetools.com/resize-image-1080x1920), [1920×1080](https://safeimagetools.com/resize-image-1920x1080), [512×512](https://safeimagetools.com/resize-image-512x512) |
| **Compress** | [General compressor](https://safeimagetools.com/compress-image) · [compress to 50KB](https://safeimagetools.com/compress-image-to-50kb) · [compress to 100KB](https://safeimagetools.com/compress-image-to-100kb) |
| **Convert** | [All formats](https://safeimagetools.com/convert-image) · [HEIC→JPG](https://safeimagetools.com/heic-to-jpg) · JPG↔PNG↔WebP · image→PDF · PDF→image · image→Base64 · video→GIF · GIF maker |
| **Crop & edit** | [Free crop](https://safeimagetools.com/crop-image) · [square cropper](https://safeimagetools.com/square-image-cropper) · ratios: 4:3, 3:4, 16:9, 9:16, 4:5 · [full editor](https://safeimagetools.com/editor) · [adjust](https://safeimagetools.com/adjust-image) · [filters](https://safeimagetools.com/image-filters) · brighten · darken · [grayscale](https://safeimagetools.com/grayscale-image) · [sepia](https://safeimagetools.com/sepia-filter) · [invert](https://safeimagetools.com/invert-image) · [rotate](https://safeimagetools.com/rotate-image) · [flip](https://safeimagetools.com/flip-image) · [enhancer](https://safeimagetools.com/image-enhancer) |
| **Backgrounds** | [Background remover](https://safeimagetools.com/background-remover) · [transparent maker](https://safeimagetools.com/transparent-background-maker) · [white background](https://safeimagetools.com/white-background-maker) · [change color](https://safeimagetools.com/change-image-background-color) · [add background](https://safeimagetools.com/add-background-to-photo) · [blur background](https://safeimagetools.com/blur-background) |
| **Privacy** | [Redact images](https://safeimagetools.com/redact-image) · [remove EXIF](https://safeimagetools.com/remove-image-metadata) · [EXIF viewer](https://safeimagetools.com/exif-viewer) |
| **AI** | [AI image detector](https://safeimagetools.com/ai-image-detector) · [Gemini watermark remover](https://safeimagetools.com/gemini-watermark-remover) |
| **Batch** | [batch resize](https://safeimagetools.com/batch-resize) · [batch compress](https://safeimagetools.com/batch-compress) · [batch convert](https://safeimagetools.com/batch-convert) · [bulk crop](https://safeimagetools.com/bulk-crop) · [bulk watermark](https://safeimagetools.com/bulk-watermark) · [background remover](https://safeimagetools.com/bulk-background-remover) |

Batch tools include the first five eligible JPG/PNG/WebP images free; larger
batches use the Premium allowance or purchased credits on the hosted service.
ZIP creation and image processing always stay on-device.

## Quick start

```bash
git clone https://github.com/Some1Uknow/safeimagetools
cd safeimagetools
pnpm install
pnpm dev          # http://localhost:4321 — every free tool works, no backend
```

Node 24 and pnpm 10 (what CI uses). Optional configuration lives in
`.env.example` (copy to `.env.local`) — analytics, sign-in, payments and
premium jobs are all disabled when their variables are unset.

### Checks and tests

```bash
pnpm check              # types (astro check)
pnpm lint               # eslint
pnpm test:logic         # unit tests for the image pipeline
pnpm test:seo           # sitemap/SEO verifier tests
pnpm build:ci           # production build + full verification suite
pnpm test:formats       # browser format-contract suite (against dist/)
pnpm test:utilities     # browser tool-workflow suite (against dist/)
```

CI runs the same commands on every pull request — see
[CONTRIBUTING.md](CONTRIBUTING.md) for the full development workflow.

## Self-hosting

The static site — every free tool — builds and deploys like any Astro site:
`pnpm build` produces `dist/`, deployable to any static host (a Cloudflare
Wrangler config is included). What a self-hosted instance includes and what it
doesn't:

| Feature | Self-hosted |
|---|---|
| All ~48 free tools, editor, batch, local AI models | ✅ fully — static files only |
| Analytics | ❌ disabled by default (opt-in token) |
| Accounts / sign-in | Requires running `api/` with your own PostgreSQL + Google OAuth |
| Premium heavy jobs | Requires `api/` + `background-service/` + your own S3-compatible storage |
| Billing / credits | Requires your own Dodo Payments account |
| Connection to safeimagetools.com production | **Never** — no production credentials or endpoints ship with this repository |

Documentation for the optional API runtime: `docs/LOCAL_TESTING.md`.

## The hosted service

[safeimagetools.com](https://safeimagetools.com) is the operated instance of
this exact codebase, run by the project author. Using it supports the project.
On top of the open-source features it adds the operated infrastructure:
accounts, Premium subscriptions (larger batches, server-backed heavy jobs),
purchased credits and support. The software itself is fully AGPL-3.0-only and
self-hostable — there is no artificial limitation in this repository.

## Technology stack

| Layer | Choice |
|---|---|
| Site | [Astro](https://astro.build) — static, registry-driven pages |
| Editor | React islands owning Canvas state |
| Styling | Tailwind CSS v4 |
| Image engine | Browser Canvas + WebAssembly (`sharp` at build time only) |
| AI | ONNX Runtime Web, U²-Netp background removal |
| Optional API | Node, Better Auth, PostgreSQL |
| Premium jobs | Node background service, S3-compatible storage |
| Billing | Dodo Payments |
| Tests | `node --test` + Playwright (Chrome & WebKit) |
| CI/CD | GitHub Actions → Cloudflare / Railway |

## Project structure

```
src/pages/            prerendered routes: homepage, tool [slug] pages, guides
components/           Astro site components
components/editor/    the React editor island (Canvas state, direct manipulation)
lib/                  typed tool registry (tools.ts) + client-side image engine
lib/i18n/             English/French localization
api/                  optional server routes: auth, billing, premium jobs
background-service/   premium image worker (Docker)
database/migrations/  schema for the optional API
scripts/              build, verification and ops scripts (verify-*.mjs)
tests/                unit suites + Playwright browser suites
public/               static assets, fonts (OFL), tool thumbnails, screenshots
docs/                 developer and tool-authoring documentation
```

## Documentation

- `docs/DEVELOPMENT.md` — detailed local setup and build
- `docs/ADDING_A_NEW_TOOL.md` — the end-to-end playbook for new tools
- `docs/LOCAL_TESTING.md` — running the optional API/billing stack locally
- `docs/OUTPUT_FORMAT_POLICY.md` — export-format rules the tests enforce
- `lib/tools.ts` — the typed registry every tool route is generated from

## FAQ

**Do my images really never leave my browser?** For every free tool, yes —
you can verify it yourself in your browser's network tab, or by reading the
code: there is no upload call in the free-tool path.

**Does it work offline?** Yes, once a tool page has loaded, everything runs
locally.

**What's the catch with the AI tools?** None — the ONNX models are bundled
and run in your browser via WebAssembly.

**Can I use it commercially?** Yes, under AGPL-3.0-only: if you distribute or
serve a modified version as a network service, you must offer its source
under AGPL. See `LICENSE`.

**How do I report a security issue?** Privately — see
[SECURITY.md](SECURITY.md).

## Contributing

Bug fixes, new tools, localization, tests and docs are all welcome. Start
with [CONTRIBUTING.md](CONTRIBUTING.md) and issues labeled
[`good first issue`](https://github.com/Some1Uknow/safeimagetools/labels).
Security reports follow [SECURITY.md](SECURITY.md).

## Support the project

Use the [hosted service](https://safeimagetools.com) (Premium supports
development), or [sponsor a guide position](https://safeimagetools.com/advertise).

## License

Copyright 2026 Raghav Sharma. Released under the
[GNU AGPL-3.0-only](LICENSE) license. Third-party components and bundled
assets (models, fonts, fixtures, wasm) are listed in
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
