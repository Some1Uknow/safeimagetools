# Gemini visible-watermark engine

`gemini-engine.js` is a bundled, minified copy of the image-data entry point from
[GargantuaX/gemini-watermark-remover](https://github.com/GargantuaX/gemini-watermark-remover),
commit `dcf688f34f4d05cc1c33236d104b4624314748ed` (package version 1.0.46).

License: MIT. Copyright (c) 2025 Jad and (c) 2024 AllenK (Kwyshell).
The full notice is shipped in `public/licenses/gemini-watermark-remover.txt`.
No model weights, ONNX runtime, video tools, upstream UI, analytics, or remote
services are included. Embedded alpha templates are included by the SDK entry.

To reproduce, check out that commit, create an entry which exports only
`removeWatermarkFromImageDataSync` from `src/sdk/image-data.js`, then run the
project's esbuild with `--bundle --format=esm --platform=browser --minify
--legal-comments=inline`. Preserve the attribution banner in the checked-in bundle.
Review upstream diffs and rerun the recorded sample/control benchmark before updates.
