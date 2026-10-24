# Pricing examples

These are illustrative images, not customer uploads or guarantees of output quality.

- Portrait source: the site's existing generated `public/blog/sources/portrait-source.png`; see `scripts/seo/build-guide-thumbnails.mjs` and its existing provenance report.
- Portrait cutout: actual output from `background-service/image-processor.mjs` using the repository's U2NetP model, rendered with `remove-background` at original size.
- Scene source: the above actual cutout composited over the site's existing `public/examples/compression/landscape-original.jpg`, resized to 720 × 600. This constructed scene is labelled illustrative on the pricing page.
- Scene blur: the constructed scene processed through the same native AI processor with `blur-background`, rendered at strength 34. The page uses this actual rendered output; no CSS is used to simulate segmentation or selective blur.
- All four presentations are WebP exports made with Sharp. Sources stay within this site's existing image inventory.

Created locally on 20 October 2026. No user photos or external image APIs were used.
