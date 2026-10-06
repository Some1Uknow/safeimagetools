# Filters: two independently reproduced causes

User reported that filters did not apply on the physical iPhone, then requested that phone versus desktop scope be established first.

## Evidence before fixes

The same controlled source pixel [200,40,60,255] and Mono selection were tested on both layouts in both engines:

- Chromium mobile and desktop: pixel changed to [70,70,70,255], and exported pixels were grayscale.
- WebKit mobile and desktop: pixel remained [200,40,60,255]. `filter` was absent from a fresh CanvasRenderingContext2D. Assigning `ctx.filter` silently created a property without changing rendered pixels.

This establishes a browser rendering capability issue rather than a phone-only layout issue. It does not establish the behavior of every Safari release; the fallback uses a rendered-pixel capability probe instead of browser/version detection.

After the rendering fallback, dedicated grayscale-image still reproduced an unchanged preview in both Chromium and WebKit. `getTaskInitialState` loaded defaultState.filterId into activeFilter but did not merge the preset's adjustments into initial adjustments. The same initialization pattern affected invert-image and sepia-filter.

## Fixes

- lib/canvas-filters.ts probes a rendered invert pixel to determine native support. Unsupported engines use a software color matrix pipeline matching the existing filter-operation order, plus a separable premultiplied Gaussian blur. Alpha is preserved by color-only adjustments.
- lib/render.ts invokes this fallback before shared vignette/sharpness effects and before drawing overlays. Existing native support remains in use when the pixel probe succeeds.
- FiltersPanel downsamples each source once to an 80px thumbnail, then runs the shared renderer for each visible preset. Thumbnail, main preview and downloaded image therefore use the same filter implementation, including vignette and sharpness.
- getTaskInitialState merges the selected preset's adjustments before explicit task adjustments. Dedicated routes apply their intended default immediately after upload.

## Verification after fixes

`tests/browser/filter-pixels.mjs` runs real UI selections and downloads, reads preview and decoded output pixels, and asserts grayscale/invert semantics. It also checks the Mono thumbnail, all 19 non-original presets, Original reset, grayscale/invert/sepia defaults, and brighten/darken defaults.

All four combinations pass: Chromium mobile, Chromium desktop, WebKit mobile, WebKit desktop. Mono now renders [70,70,70,255] in all four cases. Dedicated invert renders [55,215,195,255]. Full production build checks also pass and git diff --check is clean.

Changes are local and rebuilt at http://192.168.1.4:4321/image-filters?v=3, not deployed. Physical iPhone confirmation of the new filter fix is still pending; only the earlier crop touch fix has device confirmation.
