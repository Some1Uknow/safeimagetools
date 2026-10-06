# Mobile tool consistency

The user confirmed that the native crop touch handling works on their physical iPhone. This follow-up applies the same compact mobile workspace principles to all 33 tool routes. Changes are built locally and available at http://192.168.1.4:4321; they have not been deployed.

## Behavior

- Crop remains a compact dimensions/ratio row plus one action. Other panels use content height capped at 34dvh / 260px, leaving room for the preview.
- Resize shows dimensions, aspect lock and fit mode; presets, padding and format are under More options. Compression shows the target, with presets and format under More options. Their primary buttons sit outside the scrolling settings.
- Export shows format/scale in one row, optional quality, output dimensions and one action.
- Mobile adjustments show one selected slider with an accessible 44px interaction area. All adjustment choices remain available from a compact select. Filters use a horizontally swipable thumbnail strip rather than a tall grid. Focused adjustment/filter tasks have one bottom result action.
- Shared preview gestures use the phone-validated native touch listener path for crop, selection, resize, compression, adjustments, filters and export. Mobile +/- controls and the redundant floating mode badge are hidden. Drawing/text/shape tools retain their direct pointer interactions.
- Editor toolbar wraps so the export and editing tools remain reachable. Drawing/text/shape panels have bounded scrolling content.
- Conversion/rotate/flip edit and result screens use a full-screen mobile workspace, compact controls and optional settings. Their previews support native pinch/pan without altering output pixels. Compact layout stays active in phone landscape until the desktop breakpoint.
- Shared download actions sit outside the scrolling result preview/details, so download remains visible in short landscapes.

## Additional Safari finding

WebKit cannot encode WebP in this environment. A PNG compression upload previously defaulted to WebP and failed with an unsupported-format error. Browser capability detection now chooses JPEG for compression and PNG for resize when a preferred WebP output is unavailable. Generic conversion uses a supported default. Unsupported WebP options are disabled; dedicated WebP output pages explain the limitation before processing instead of producing an incorrectly labeled file. Native WebP encoding is not added by this UI change.

## Verification

- Full production build passes type checking, lint, logic/SEO tests and generated output verification.
- 51 Chromium mobile workflows pass: all 33 tool routes at 390×844, plus nine representative routes at 320×568 and 667×375. Assertions cover panel height, viewport-visible primary/download actions, no horizontal page overflow, trusted pinch changing the preview, selected slider/filter interactions, valid decoded downloaded images, and exact dimensions on focused resize routes.
- 17 WebKit workflows pass across all supported tool families, including the previously failing compression default. WebKit tests use synthetic touch-event sequences through the actual native listeners because Playwright WebKit exposes taps but not physical multi-touch gestures. They do not replace physical iPhone validation.
- Three crop smoke flows and two WebKit crop integration flows also passed during the changes.
- Existing unrelated plugin edits and public/review content were preserved.

Evidence: diagnostics/mobile-tools-chromium.txt, diagnostics/mobile-tools-webkit.txt and diagnostics/evidence/compact-*-mobile.png.

Physical phone follow-up: test resize-image, compress-image, image-filters, png-to-jpg and rotate-image on the same LAN preview. Debug query parameters are optional; the user's physical crop confirmation remains the only physical-device result so far.
