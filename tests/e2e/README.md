# Product browser checks

Install the pinned tools once:

```sh
pnpm install
pnpm exec playwright install chromium firefox webkit
```

Run the complete release check:

```sh
PUBLIC_SITE_URL=https://safeimagetools.com pnpm build
pnpm test:e2e:built
```

This builds production output, runs type/lint/logic/SEO checks, and starts a dedicated static server on 127.0.0.1:4345 for browser testing. It does not reuse or stop the phone's LAN preview. Browser tests block external requests so test activity is not sent to analytics.

For a targeted regression after an existing build:

```sh
pnpm test:e2e:built --project=mobile-webkit --grep 'filter|crop'
pnpm test:e2e:report
```

No automatic retries: a failure remains a failure. Every test has an isolated browser context. Assertions poll for actual rendered state, instead of depending on fixed sleeps. The HTML report, machine-readable results, screenshots, videos and traces are generated under ignored playwright-report/ and test-results/ folders.

## Coverage

All 33 tool routes on desktop Chromium, Firefox and WebKit, and normal mobile Chromium/WebKit. Representative routes for every tool family also run at 320×568 and 667×375 in Chromium/WebKit. Explicit skip annotations identify route duplicates omitted from these two constrained viewport projects; functional regressions run in every project.

The suite checks output pixels, every filter preset, thumbnail/preview/export agreement, reset, file MIME/extension agreement, compression byte limits, exact resize/passport dimensions, crop ratios, alpha preservation, rotation/flip coordinate mapping, crop movement/pinch invariance, filter label clipping and toolbar overlap, narrow panorama handling, 12-megapixel camera uploads, text, draw, shapes, undo/redo, edit-again, start-over, corrupt uploads, invalid settings, encoder failure and retry. Preview/export comparisons decode both PNGs through the same path and require equal pixels; native filter rounding permits at most one 8-bit value in the known invert reference. Runtime errors and failed local asset requests fail the test. Unsupported WebP output must show a visible explanation and disable processing; it is never counted as a successful export.

## Physical device limits

Chromium mobile gesture checks use trusted touch input through CDP. WebKit's public automation API exposes taps, not multi-touch drags: touch-event fixtures exercise its real native listeners for crop/pinch, and native mouse pointers exercise drawing/shapes in mobile layouts. These checks establish engine and layout behavior, not physical iPhone gesture compatibility. Complete the phone check before release: crop move/resize/pinch, filter + download, resize, compress, drawing, text, edit-again, landscape, and a large camera photo. Record iOS/browser version and results.
