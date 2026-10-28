# Download format contract

## Editing tools

Ordinary editing preserves the accepted source format in actual encoded bytes, the Blob MIME type, the filename extension, and ZIP entries. JPG, PNG, and WebP are supported by source-preserving tools. Detect the format from file signatures and decode the content; never trust the extension or browser-reported MIME type alone.

An internal PNG canvas does not justify a PNG download. Use `lib/output-format.ts` through `lib/utilities/canvas.ts` for exact format encoding. If the browser cannot encode the requested format, fail with a clear explanation. Never rename fallback PNG bytes as JPG or WebP. Preserve alpha for PNG and WebP. JPG canvases use an explicitly described solid background because JPG cannot encode transparency.

Source-preserving tools must reject AVIF with an actionable conversion suggestion unless the tool correctly supports AVIF input and output. This includes bulk crop, bulk watermark, physical-size resize, pixel-and-file-size resize, and signature resize.

Size-target tools must keep the requested dimensions and source format. Adjust lossy quality only where the encoder supports it. Report an unattainable minimum or maximum honestly. Do not shrink dimensions silently, flatten transparency, pad files to fake a size, or convert formats.

Physical-size resize calculates pixels from the selected units and DPI. Embed matching JFIF density for JPG and pHYs resolution for PNG. WebP keeps its format, but the UI and result must disclose that receiving apps may ignore the selected print DPI because this export does not embed equivalent resolution metadata.

## Explicit output exceptions

- Image to AVIF emits AVIF only after validating the encoder's returned MIME; unsupported encoders fail.
- Image to PDF emits PDF. EXIF-rotated images must use their displayed orientation.
- PDF to image emits the selected JPG or PNG format.
- Favicon and app icon generation emits a ZIP containing the declared PNG, ICO, manifest, and snippet files.
- Open Graph generation emits its advertised 1200 × 630 PNG.
- GIF creation and video to GIF emit GIF.
- Base64 describes the actual source bytes using their detected MIME type; it does not convert the image.
- Circle crop preserves PNG and WebP. JPG becomes PNG because the rounded corners need transparency; disclose this in controls and output.
- Photo collage and two-image combination use the same composition rule: matching JPG, PNG, or WebP inputs default to that source format, while mixed inputs require a visible output-format choice. JPG uses the selected solid background for transparent areas; PNG and WebP can preserve transparency when selected.

## Batch behavior

Each successful batch output preserves the corresponding JPG, PNG, or WebP input format, MIME type, dimensions where the operation retains dimensions, and extension. A failed file must not discard completed successes. Individual downloads remain available, and ZIP archives contain successful outputs only with unique member names. Preserve the existing first-five and credit reservation/settlement/release lifecycle; charge only validated successful eligible outputs.

## Verification

The format-contract suite must have explicit runners for every utility operation and fail on an unknown operation. Verify file signatures, MIME, filename extensions, dimensions, alpha, actual format-specific metadata where applicable, and ZIP contents. Cover JPG, PNG, and WebP for source-preserving paths, plus mixed composition inputs, unsupported encoders, malformed signatures, partial batch failures, cancellation, retries, and resource bounds.

Run `pnpm test:logic`, build the selected environment, then run `pnpm test:formats` and `pnpm test:utilities` against that same artifact. These browser tests must not invoke a convenience command that rebuilds over the artifact being checked.
