# Catalogue thumbnail audit — 7 November 2026

Reviewed the current local catalogue HTML, ToolDemo.astro mappings and all 52 WebP thumbnail files at approximately card size. There are 73 distinct catalogue entries: 50 use dedicated thumbnails and 23 use fallback demos. Four fallbacks have no photographic image at all; the other 19 use the shared editor photograph. No image generation or replacements performed in this audit.

## Priority 1 — missing or misleading

| Tool | Current issue | Recommended visual |
| --- | --- | --- |
| Image to PDF | Stack of loose photographs; no recognizable PDF identity or conversion direction. | Photo → red-accented PDF document icon containing the SAME photo, with a large PDF label. |
| JPG to PDF | Generic Local tool placeholder; no photo. | JPG photo card → red PDF document containing that photo. |
| PNG to PDF | Same generic placeholder; indistinguishable from JPG to PDF. | PNG photo card → red PDF document containing that photo. |
| PDF to Image | Paper/photo pair has an arrow but no PDF label or red PDF icon. | Red PDF document containing a photo → that same standalone photo. |
| PDF to JPG | Generic Local tool placeholder; no photo. | Red PDF document containing a photo → JPG photo card. |
| PDF to PNG | Generic Local tool placeholder; no photo. | Red PDF document containing a photo → PNG photo card. |
| Passport Size Photo | Mountain landscape with 600 × 600 label; no person or passport crop. | Front-facing headshot with square crop guides and a clear 600 × 600 output. |
| Image to AVIF | Large landscape → smaller landscape; looks like resizing, with no AVIF label. | Same-sized photo cards labeled JPG/PNG → AVIF. |
| Image to Base64 | Photo dissolves into blue squares; reads as pixelation or deletion. | Photo → code panel with a recognizable data:image/...;base64 prefix. |
| Rotate Image | Unchanged shared photo with small arrow symbols; actual rotation absent. | Same asymmetrical photo upright → visibly rotated 90 degrees. |
| Flip Image | Unchanged shared photo with small direction symbols; actual mirror result absent. | Same asymmetrical photo mirrored, with a clear central reflection axis. |
| Bulk Image Converter | Shared single-photo fallback with format labels; bulk action invisible. | Several photo/file cards → matching output cards all labeled with one target format. |
| Bulk Image Compressor | Shared single-photo fallback and size bars; bulk action invisible. | Several photo cards with large KB totals → same cards with smaller KB totals. |

## Priority 2 — existing images need clearer action

| Tool(s) | Current issue | Recommended visual |
| --- | --- | --- |
| Compress Image; Compress to 50 KB; Compress to 100 KB | Large photo → physically smaller photo implies changed pixel dimensions. Tiny labels carry the meaning. | Equal-sized photos; prominent before/after KB badges and reduced file-size indicator. |
| Convert Image | One landscape plus tiny Image → New format labels; conversion is abstract. | Two equal-sized photo file cards with prominent source/target format badges. |
| JPG to PNG; PNG to JPG; JPG to WebP; PNG to WebP; WebP to JPG; WebP to PNG; HEIC to JPG | Identical lone landscape and small text pills. Format pairs are only distinguishable by reading tiny text. | Photo inside source-format file card → same photo inside target-format file card; large badges. |
| Resize Image | Three differently proportioned portraits resemble cropping or layout variants. | Same photo at two sizes, dimension arrows and a clear pixel label. |
| Resize Pixels + KB | Big bicycle photo → small bicycle photo explains resizing but omits file-size target. | Pixel measurements plus a prominent KB badge on the output. |
| Bulk Crop | Three scenic photos with crop outlines, but no clear before/after batch operation. | Several originals → several visibly cropped outputs with a consistent crop frame. |
| Bulk Image Resizer | Three aspect ratios resemble a collage; no dimensions or batch direction. | Multiple originals → consistently sized outputs with shared dimensions. |
| OG Image Generator | Landscape with an empty overlay resembles a banner or text box. | Recognizable social link-preview card with photo, headline and 1200 × 630 cue. |
| GIF Maker | Sequential ball frames suggest motion, but no assembled GIF result. | Several frames → one looping GIF card with a large GIF badge. |
| Video to GIF | Filmstrip and play icon show the input only. | Video filmstrip → looping GIF result with a GIF badge. |
| Compress GIF | Palette dots and smaller scene could imply color editing or resizing; file-size reduction unclear. | Same-size animated frame cards with prominent before/after KB badges. |
| Watermark Image; Bulk Watermark | Marks are tiny decorative symbols and disappear at catalogue size. | Large recognizable semi-transparent watermark overlay; repeat across several photos for bulk. |
| Square Image | A square landscape alone shows the result without explaining the action. | Wide original → square output, showing the actual square-fit behavior. |

## Fallback demos without a dedicated thumbnail

These 23 entries do not have a dedicated thumbnail mapping. Absence of a dedicated file does not by itself mean the demo is bad.

- No photographic image: jpg-to-pdf, png-to-pdf, pdf-to-jpg, pdf-to-png.
- Shared photo with weak tool-specific cues: editor, rotate-image, flip-image, exif-viewer, batch-compress, batch-convert.
- Shared photo with useful crop guides: crop-image, square-image-cropper, crop-image-4x5, crop-image-3x4, crop-image-4x3, crop-image-16x9, crop-image-9x16.
- Shared before/after photo with actual effects: adjust-image, darken-image, image-filters, grayscale-image, invert-image, sepia-filter.

EXIF Viewer would benefit from a photo alongside a legible GPS/camera/date panel. Editor would benefit from visible editing controls. Crop and filter demos are lower priority because they already demonstrate their effects.

## Clear enough to keep

AI Image Detector, Redact Image, Remove Image Metadata, Passport Photo Maker, Background Remover, Transparent Background Maker, White Background Maker, Change Image Background Color, Add Background to Photo, Blur Face, Blur Background, Brighten Image, Image Enhancer, Circle Crop, Photo Collage, Combine Images, Signature Resizer, Resize in CM/MM, Favicon Generator and the Gemini visible-watermark remover have recognizable subjects or transformations. The four fixed-pixel resize thumbnails also show their output geometry and dimensions, though the text could eventually be enlarged.

The red PDF document with the same embedded photo should be the shared visual convention across all six PDF conversion tools. Direction must reverse for extraction.
