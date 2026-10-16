# Mobile crop diagnosis and fix

Implemented locally and verified against the production build. Not deployed to the public site.

## Reproduced causes

1. A 2400 × 200 image produced a square only 24 CSS pixels wide. The old resize hit areas overlapped its center and selected the first matching handle. A touch drag at the center left the square stationary instead of moving it. The regression now asserts that the center moves without changing the frame size and that the nearest corner resizes it.
2. Cancel cleared the frame, while aspect-ratio controls only updated the ratio. Tapping 1:1 did not create a new frame or enable Apply. Cancel has been removed, crop pages start with a selection, choosing a ratio creates a usable frame, and entering Crop in the full editor restores a frame when necessary.
3. Mobile settings panels had unrestricted content height inside a fixed, clipped editor. Resize could collapse the canvas to zero height and put its action below the screen. Normal wheel and touch swipes could not expose it. The same layout affected square-fit and landscape compression. Panels now have a bounded height and an internal scrolling area; the preview keeps its space.
4. The canvas accepted only one active pointer. It had no pinch-zoom interaction. It now tracks two touch pointers and preserves the crop when switching from a single touch to pinch zoom and pan.

## Resulting interaction

- Drag inside the frame to move the crop.
- Drag the larger blue bottom-right dot to resize it.
- Pinch with two fingers to zoom, or move both fingers to pan the image. Mouse wheel/trackpad zoom is supported over the crop canvas.
- Crop pages use one **Crop image** action, with no Cancel or plus/minus zoom buttons.
- Square cropping opens the result/download screen directly, rather than requiring an additional resize step. The separate fit-without-cropping mode still produces padded square output.
- The result preview cannot overlap its dimensions or download action on short screens.
- Crop export errors are visible and allow retry.

I used iloveimg.com with the same public PNG fixture and inspected its upload, crop, and download screens. The implementation follows the requested interaction while retaining this project's appearance and local processing.

## Evidence and verification

- Before-fix touch regression: center drag on the panorama did not move the crop; choosing 1:1 did not enable Apply.
- 30 Chromium touch-emulated journeys passed: three crop routes × five viewport sizes × two image fixtures. Each covers actual file selection, frame movement, corner resizing, pinch zoom, preserved crop, visible Crop action, result, browser download, and Edit again.
- Three additional production-build crop journeys passed. The first also simulates encoder failure, checks the visible alert, restores encoding, and retries successfully.
- 12 resize/square-fit/compression layout checks passed using wheel and touch swipes, without scrollIntoView to expose their primary action.
- Full production build passed: type checks, lint, 53 image-logic tests, SEO tests, static output and content verifiers.
- Physical-device Safari validation has not been performed. Normal-photo touch emulation originally worked; the reproduced small-frame failure explains a concrete failure path rather than proving every phone-specific cause.

Screenshots:

- [Updated crop screen](diagnostics/evidence/fixed-crop-mobile.png)
- [Download screen](diagnostics/evidence/fixed-crop-result-mobile.png)
- [Landscape download screen](diagnostics/evidence/fixed-crop-result-landscape.png)
- [Resize preview and reachable action](diagnostics/evidence/fixed-resize-mobile.png)

## Repeatable browser regression

`tests/browser/mobile-crop.mjs` uses an installed Playwright package. Set `PLAYWRIGHT_MODULE` to its module path if Playwright is not installed in this repository. Set `BASE_URL` to the local development or production-preview origin; default is `http://127.0.0.1:4333`. Set `CROP_SMOKE=1` for three normal-photo workflows rather than the full matrix.

For this workspace:

```sh
PLAYWRIGHT_MODULE=/Users/raghavsharma/.npm/_npx/0cf6ff1fad43f633/node_modules/playwright/index.mjs node tests/browser/mobile-crop.mjs
```

## Next steps

Release the fixes, then check drag, resize, pinch and download on a physical phone. Add task/export identifiers and reliable acquisition context before evaluating the next week's mobile conversion change. Use the existing Mixpanel growth report for the tracking specification and page priorities.
