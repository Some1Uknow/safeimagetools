# Platform validation — October 6, 2026

Final release check passed: **336 browser cases passed, 0 failed, 0 flaky**, and 96 duplicate viewport cases intentionally skipped. All 53 logic tests and 12 SEO tests passed; type checks, lint, production build and static-output verifiers passed. The final browser matrix took 132.4 seconds.

| Project | Passed | Intentionally skipped |
|---|---:|---:|
| desktop-chrome | 48 | 0 |
| desktop-firefox | 48 | 0 |
| desktop-webkit | 48 | 0 |
| mobile-chrome | 48 | 0 |
| mobile-webkit | 48 | 0 |
| small-chrome | 24 | 24 |
| small-webkit | 24 | 24 |
| landscape-chrome | 24 | 24 |
| landscape-webkit | 24 | 24 |

[Machine-readable summary](diagnostics/platform-review/results-summary.json).

## Reproducible checks

Run `PUBLIC_SITE_URL=https://www.iloveimg.fun pnpm test:e2e`.

The pinned Playwright runner builds production output and starts an isolated static server on port 4345. It leaves the phone's LAN preview on port 4321 running. Every case uses an isolated browser context. External analytics requests are blocked, and automatic retries are disabled. Failures retain screenshots, videos and traces. HTML and JSON results are generated in `playwright-report/` and `test-results/`.

All 33 tool routes run in desktop Chromium, Firefox and WebKit, plus standard mobile Chromium and WebKit. At 320×568 and 667×375, nine representative routes cover every tool family; the 24 duplicate routes are explicitly skipped in each constrained viewport project. Every focused regression runs in all nine projects.

Checks include actual upload/settings/process/download/edit-again flows; all 19 filter presets and Original reset; filter thumbnail/preview/export agreement; MIME and filename correctness; compression byte limits; exact resize and passport dimensions; crop ratios; alpha preservation; rotate/flip pixel mapping; crop movement, resizing and pinch invariance; narrow panoramas; 12-megapixel camera uploads; text, drawing, shapes, undo/redo; corrupt uploads and recovery; invalid dimensions and correction; encoder failure and retry; runtime errors and missing assets; action visibility, horizontal overflow, filter label clipping, and fitted-image toolbar overlap.

Unsupported WebP output in WebKit must show a visible explanation and disable processing. Those cases verify the supported behavior rather than claiming a WebP export succeeded.

Preview and downloaded PNGs are decoded through the same path and must contain equal pixels. This avoids Firefox's observed one-value rounding of translucent RGB during PNG encoding. The invert reference permits at most one 8-bit value of native filter rounding per channel; a missing or incorrect filter still fails.

## Bugs found and fixed

- Export accepted a PNG fallback while requesting JPEG, creating incorrectly labeled files. The encoder now checks nonempty blobs and their actual MIME type. The editor's export panel now displays the failure and permits retry.
- WebKit reported different vertical text metrics for attached preview and detached export canvases, shifting exported text. Both paths now render text through an identical detached text layer; text, drawing and shapes must match exported pixels. Rendering and selection use a shared font stack.
- At 667×375, the filter strip clipped names behind its action area. Short landscape screens now use 44px filter tiles and reduced vertical spacing. A regression checks the label bounds against the actual strip.
- The task toolbar covered the top 12px of the fitted landscape preview. The toolbar now reserves space in the layout. A regression requires the fitted image to stay below it.

## Visual review

Reviewed filter and result screenshots on desktop, mobile portrait and mobile landscape:

- [Desktop filters](diagnostics/platform-review/desktop-filters.png), [desktop result](diagnostics/platform-review/desktop-result.png)
- [Mobile filters](diagnostics/platform-review/mobile-filters.png), [mobile result](diagnostics/platform-review/mobile-result.png)
- [Landscape filters](diagnostics/platform-review/landscape-filters.png), [landscape result](diagnostics/platform-review/landscape-result.png)

## Physical device limits

Chromium mobile crop/drawing gestures use trusted CDP touch input. WebKit automation exposes taps but not multi-touch drags: native touch-event fixtures exercise crop/pinch listeners, while mouse pointers exercise drawing/shapes in mobile layouts. This does not establish physical iPhone gesture behavior. The user's earlier physical confirmation covers crop movement/resizing; the latest filter/export and broader workflow changes still need a phone pass.

On the existing LAN preview, test crop move/resize/pinch; apply a filter and inspect the downloaded image; resize/compress; text/drawing; edit again; portrait/landscape; and a large camera image. Record iOS/Safari version and results. Changes are local and have not been deployed.
