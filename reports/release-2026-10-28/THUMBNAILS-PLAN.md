# New tool thumbnail plan

## Reference pattern

The existing catalogue renders tool-specific images from `public/tools/thumbnails/` through the `toolThumbnails` map in `src/components/ToolDemo.astro`. These are real, simple photo illustrations, exported as 720 × 405 WebP files. The `<img>` element reserves those dimensions, uses `decoding="async"`, and loads lazily except for the first catalogue card. The new utility tools currently fall through to one generic “Local tool / Choose → Adjust → Save” tile.

## Scope and production approach

- Create one distinct thumbnail for each of the 19 new utility tools. Social-platform presets and country-specific passport pages are not in this release scope.
- Match the existing warm, softly lit, uncluttered photographic illustration style. Use a pale neutral setting and one obvious editing cue. Avoid UI screenshots, accidental copy, real platform/brand marks, and fine details that disappear at card size. The two watermark examples use a small abstract rosette as the visual mark. Tool names and labels already sit below each thumbnail.
- Give each thumbnail a different visual subject/action so related tools remain distinguishable. Use one generation prompt per distinct thumbnail.
- Save each final asset as `public/tools/thumbnails/<tool-slug>.webp`, at exactly 720 × 405. Resize/crop with the subject kept in the center-safe area and encode as WebP with metadata stripped.
- Target the same 12–40 KB range as current thumbnails, aim for a set average at or below 25 KB, and reject any individual file over 40 KB. Reduce WebP quality only as needed, then inspect the optimized files at actual catalogue size.
- Add only slug-to-file entries to `toolThumbnails`. Keep the established `<img>` dimensions, lazy loading, async decode, and first-card eager-loading behavior. Do not add runtime image processing, JavaScript, CSS backgrounds, or new image components.

## Per-tool visual direction

| Tool | Thumbnail subject and clear cue |
| --- | --- |
| Bulk Crop | Three different printed photos with the same simple crop frame visible on each. |
| Image to AVIF | One landscape image with two clean image-file cards and a conversion arrow motif. |
| Blur Face | A matching portrait pair, with a coarse pixelated selection and blue edge on the after side. |
| Resize Pixels and KB | A landscape photo beside a visibly smaller copy and simple dimension brackets. |
| Signature Resizer | A black ink signature on a white sheet beside a smaller crisp copy. |
| Combine Images | Two distinct prints meeting edge-to-edge as one clean side-by-side composition. |
| Resize cm or mm | A photo print with a physical ruler along two edges and a neat border. |
| Circle Crop | A portrait framed by a circular crop with transparent-looking corners outside the circle. |
| Photo Collage | Four varied photos arranged in a clear, even grid with small consistent gutters. |
| Add Watermark to Image | One photo print with a visible, subtle abstract translucent mark in one corner. |
| Bulk Watermark | Three photo prints carrying the same subtle abstract mark in the same corner. |
| Image to PDF | A short stack of photo pages arranged into one tidy document. |
| PDF to Image | One document page with a photo being separated into a standalone image card. |
| Favicon Generator | One small source image surrounded by a few progressively smaller square icon tiles. |
| Open Graph Image Generator | A wide share-card image with a photo background and simple nonverbal title bars. |
| Image to Base64 | A small image card flowing into a compact row of abstract data blocks. |
| GIF Maker | Three sequential photo frames with small position changes to suggest animation. |
| Video to GIF | A short filmstrip with a clear play marker and repeated sampled frames. |
| Compress GIF | A larger animation frame beside a smaller, reduced-color frame. |

## Prompt set used

For the 17 thumbnails other than Bulk Crop and Blur Face, each scene description in the table above was appended to this shared prompt:

> Use case: photorealistic-natural. Asset type: 720x405 catalogue thumbnail for a practical online image tool. Style: simple, clear photographic illustration matching calm warm-neutral utility thumbnails, softly lit, pale cream or light gray background, restrained blue accent, crisp main subject, uncluttered. Compose wide horizontal with the important cue centered safely for a 16:9 crop and legible at 230x130 pixels. No readable words, letters, numbers, logos, UI screenshots, watermarks, or extraneous props. Subject and visual cue: [the matching per-tool row above].

Bulk Crop used this tool-specific prompt:

> Use case: photorealistic-natural. Asset type: SafeImageTools catalogue thumbnail for the bulk crop tool. Create a simple, clear 16:9 editorial still-life illustration on a warm pale cream editing desk: three small landscape photo prints showing the same sunlit coastal scene, each with a thin blue crop rectangle visibly framing the same central area. Make the crop cue easy to read at small card size. Match the existing site thumbnail mood: softly lit, warm neutral background, restrained blue accent, uncluttered, realistic photo prints, natural detail. Composition: wide horizontal, centered, strong contrast between the blue crop frames and photographs. No words, letters, numbers, logos, interface controls, hands, watermark, or extra props.

The final Blur Face version replaced a first pass whose blur was too subtle. Its prompt was:

> Use case: photorealistic-natural. Asset type: SafeImageTools catalogue thumbnail for a manual face blur tool. Make a very clear before-and-after pair of the same adult woman's natural portrait against a pale warm gray background. On the left, the face is fully sharp. On the right, keep the photo identical but show a clearly visible coarse mosaic pixelation rectangle covering the central face area from eyebrows to chin, with a thin restrained blue outline around that rectangle. The pixel blocks must be obvious even when the image is viewed as a small card. Warm soft light, realistic photographic illustration, clean split down the middle, simple composition. No text, letters, numbers, logos, interface, or other props.

## Verification gates

1. Inspect generated sources for the right subject, legibility, consistent lighting, and no accidental lettering or malformed editing cues.
2. Validate every final file's dimensions, WebP signature, byte size, and basename-to-slug mapping.
3. Check the rendered catalogue at narrow mobile and desktop widths for stable 16:9 boxes and no missing images. Confirm lazy-loading attributes remain intact and no thumbnail scripts or CSS backgrounds were introduced.
4. Run the static build, static output checks, type check, lint, and a focused browser pass over the new catalogue cards. Keep all changes in the local release candidate pending user approval.

## Completed result

- Used the built-in image generation tool, with one prompt per thumbnail. Generated a second Blur Face candidate and kept the clearer version with the visible pixelated selection.
- Final files are the 19 `public/tools/thumbnails/<slug>.webp` assets named in the table above. Each is 720 × 405 WebP. The set is 421,664 bytes total (22,193 bytes average); the largest is 39,582 bytes.
- Resized and encoded each image with Sharp, stripping source metadata. The three largest images were reduced further to remain under the 40 KiB per-image limit.
- Mapped the files through the existing `toolThumbnails` branch in `ToolDemo.astro`. Existing fixed dimensions, `loading="lazy"`, `decoding="async"`, and first-card priority behavior stay in use; no runtime image work or extra client code was added.
- `pnpm build:ci`: passed, including static checks for each thumbnail's file, WebP format, 720 × 405 dimensions, lazy loading, 40 KiB per-image limit, and 512 KB combined budget.
- `pnpm check`: passed, 270 files, no errors, warnings, or hints. `pnpm lint`: passed. `git diff --check`: passed.
- Desktop and mobile Chrome browser pass: 2/2 cases loaded and decoded all 19 thumbnails and confirmed their intrinsic dimensions and lazy/async loading attributes.
- A labeled visual review sheet is saved at `reports/release-2026-10-28/screenshots/new-tools-thumbnails-contact-sheet.png`.
