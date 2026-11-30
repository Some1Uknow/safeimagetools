# SafeImageTools

**Privacy-first image tools that run entirely in your browser.** Resize,
compress, convert, crop and edit images without uploading them anywhere.

Live site: **[safeimagetools.com](https://safeimagetools.com)** (English and
French).

## Why SafeImageTools

Every core tool — resizing, compression, format conversion, cropping, batch
processing, watermarking, AI image detection and more — runs client-side with
WebAssembly and Canvas. Your images never leave your device: no uploads, no
server-side copies, no retention.

- 20+ image tools, available offline once the page loads
- Batch processing with ZIP export (first files free; paid plans lift limits)
- AI image detector (runs a local ONNX model in your browser)
- No accounts, ads or trackers required to use the free tools
- Works on mobile and desktop browsers

## Quick start

```bash
pnpm install
pnpm dev        # http://localhost:4321
```

All image tools work locally with zero configuration and no credentials.
Optional configuration is documented in `.env.example`.

```bash
pnpm check          # types
pnpm lint           # eslint
pnpm test:logic     # unit tests
pnpm build          # production build + verification
```

## Self-hosting

The static site (all free tools) builds and deploys like any Astro site:
`pnpm build` produces `dist/`, deployable to any static host. Configuration
and limitations:

- **Site only** — core tools need nothing beyond a static host.
- **Accounts, premium processing and billing** are optional and need the API
  runtime, a PostgreSQL database, Google OAuth, Dodo Payments and
  S3-compatible storage. See `docs/LOCAL_TESTING.md`. Everything degrades
  gracefully when unset — nothing connects to the safeimagetools.com
  production services or databases.
- Production deployments of this repository are *yours*; this project ships
  no production credentials or infrastructure access.

## Architecture (in brief)

Astro static site (registry-driven tool pages, prerendered) + React editor
island (Canvas state, client-side processing) + optional Node API for
auth/billing + a background service for premium jobs. See
`docs/DEVELOPMENT.md`, `docs/ADDING_A_NEW_TOOL.md` and
`docs/LOCAL_TESTING.md`.

## Contributing

Contributions are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md) for setup,
the staging-first workflow and how to add a new tool. Security reports follow
[SECURITY.md](SECURITY.md).

## License

Copyright 2026 Raghav Sharma. Released under the
[GNU AGPL-3.0-only](LICENSE) license. Third-party components and bundled
assets are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

The hosted service at safeimagetools.com is operated by the project author
and may include paid plans; the software itself is fully AGPL and
self-hostable. Contributions are accepted under AGPL-3.0-only.
