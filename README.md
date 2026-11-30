# SafeImageTools

**Privacy-first image tools that run entirely in your browser.** Resize,
compress, convert, crop and edit images without uploading them anywhere.

Live site: **[safeimagetools.com](https://safeimagetools.com)** (English and
French).

[![Homepage](screenshots/homepage.webp)](https://safeimagetools.com)

*The homepage tool catalogue. Every free tool runs 100% client-side.*

[![Resize tool](screenshots/resize-tool.webp)](https://safeimagetools.com/resize-image)

*The image resize workflow: local file, canvas editing, on-device export.*

## Why SafeImageTools

Almost every "free online image tool" uploads your photos to a server. With
rare exceptions like a passport photo or an important family album, an image
you hand to a website can end up stored, processed by third parties, or used
for training. SafeImageTools takes the opposite position:

- **Your images never leave your device.** Reading, editing and exporting all
  happen in your browser with Canvas and WebAssembly. Nothing is uploaded.
- **No accounts, ads or trackers required.** Free tools need no sign-in.
  Analytics are opt-in-by-build, event-only, and can be compiled out entirely.
- **Works offline** once the page has loaded.
- **Open source (AGPL-3.0-only)** — audit it, fork it, self-host it.

## Tools

~48 tools across one shared client-side engine (`lib/tools.ts` is the typed
registry that generates the routes, sitemap and catalogue):

- **Resize:** free resize, exact-pixel resize, square fit, passport-size
  photo, common presets (1080×1080, 1920×1080, 512×512, …)
- **Compress:** general compressor plus exact-size compressors
  (50 KB / 100 KB JPG targets)
- **Convert:** JPG/PNG/WebP/AVIF cross-conversion, HEIC→JPG, image→PDF,
  PDF→image, image→Base64, video→GIF, GIF maker
- **Crop & edit:** free crop, aspect-ratio crops (1:1, 4:3, 16:9, 9:16,
  4:5, 3:4), full editor (adjust, filters, brighten/darken, grayscale,
  sepia, invert, rotate, flip)
- **Privacy:** redact image (blur faces/regions), remove metadata/EXIF,
  EXIF viewer
- **AI:** background remover (local U²-Net model), AI image detector
  (local ONNX classifier), Gemini watermark remover
- **Batch:** batch resize/compress/convert/crop/watermark with ZIP export

Paid (Premium) features lift batch limits and add server-backed heavy jobs
— see *Self-hosting* below.

## Technology stack

| Layer | Choice |
|---|---|
| Site | [Astro](https://astro.build) (static, registry-driven pages) + React islands for the editor |
| Styling | Tailwind CSS v4 |
| Image engine | Browser Canvas, WebAssembly, `sharp` (build-time only) |
| AI models | ONNX Runtime Web, U²-Netp background removal |
| Optional API | Node + Better Auth + PostgreSQL, Dodo Payments billing |
| Premium jobs | Node background service (Railway) + S3-compatible storage |
| Tests | `node --test` unit suites + Playwright browser suites |
| CI/CD | GitHub Actions → Cloudflare (site), Railway (services) |

## Local development

```bash
git clone https://github.com/Some1Uknow/safeimagetools
cd safeimagetools
pnpm install
pnpm dev        # http://localhost:4321 — every free tool works, no backend
```

Optional configuration lives in `.env.example` (copy to `.env.local`).
Analytics, sign-in, payments and premium jobs are all disabled when their
variables are unset.

### Checks and tests

```bash
pnpm check              # types (astro check)
pnpm lint               # eslint
pnpm test:logic         # unit tests for the image pipeline
pnpm test:seo           # sitemap/SEO verifier tests
pnpm build:ci           # production build + full verification suite
pnpm test:formats       # browser format-contract suite (against built dist/)
pnpm test:utilities     # browser tool-workflow suite
```

CI runs the same commands on every pull request. See
[CONTRIBUTING.md](CONTRIBUTING.md) for the full workflow.

## Architecture (in brief)

- `src/pages/` — homepage, registry-driven `[slug]` tool routes, guides, 404,
  robots and sitemap endpoints (prerendered).
- `components/editor/` — the React island that owns Canvas state and direct
  manipulation.
- `lib/` — the typed tool registry and the shared client-side image engine
  (crop, compress, convert, batch, filters, detectors).
- `api/` — optional server routes (auth, billing, premium jobs).
- `background-service/` — premium image worker (Docker, Railway).
- `lib/i18n/` — English/French localization.
- `scripts/verify-*.mjs` — the build-time verification suite that guards
  sitemaps, structured data and output formats.

More detail: `docs/DEVELOPMENT.md`, `docs/ADDING_A_NEW_TOOL.md` (the tool
playbook), `docs/LOCAL_TESTING.md` (running the optional API locally).

## Self-hosting

The static site — every free tool — builds and deploys like any Astro site:
`pnpm build` produces `dist/`, deployable to any static host (a Cloudflare
Wrangler config is included).

What a self-hosted instance does *not* include:

- **Premium jobs, accounts and billing** require you to run `api/` and
  `background-service/` with your own PostgreSQL, Google OAuth, Dodo Payments
  and S3-compatible storage (documented in `docs/LOCAL_TESTING.md`).
  Everything degrades gracefully when unset.
- **No production credentials or infrastructure access ship with this
  repository.** A self-hosted instance never connects to SafeImageTools
  production services or databases.
- The hosted safeimagetools.com service is operated by the author and may
  include paid plans; this repository contains no customer data.

## Contributing

Contributions are welcome — bug fixes, new tools, localization, tests and
docs. See [CONTRIBUTING.md](CONTRIBUTING.md); security reports follow
[SECURITY.md](SECURITY.md). Good first issues are labeled
[`good first issue`](https://github.com/Some1Uknow/safeimagetools/labels).

## License

Copyright 2026 Raghav Sharma. Released under the
[GNU AGPL-3.0-only](LICENSE) license. Third-party components and bundled
assets (models, fonts, fixtures, wasm) are listed in
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

The hosted service at safeimagetools.com is operated by the project author;
the software itself is fully AGPL and self-hostable. Contributions are
accepted under AGPL-3.0-only.
