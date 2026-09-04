# Future tools and pages

Use this as the lightweight backlog for new iLoveIMG tool pages. Pick from the top, validate the intent, then ship one tool at a time through `docs/ADDING_A_NEW_TOOL.md`.

Scores are directional, not keyword-research guarantees. `Crowd` means likely user/search demand. All scores are out of 5.

| Rank | Tool / page | Engine | Ease | Crowd | Relevance | Local-first fit | Reuse leverage |
|---:|---|---|---:|---:|---:|---:|---:|
| 1 | Remove Background | Segmentation | 4 | 5 | 5 | 5 | 5 |
| 2 | Image to Text | OCR | 5 | 5 | 5 | 5 | 5 |
| 3 | Blur Background | Segmentation | 5 | 4 | 5 | 5 | 5 |
| 4 | AI Alt Text Generator | Vision / caption | 4 | 4 | 5 | 5 | 5 |
| 5 | Face Blur | Detection / segmentation | 4 | 4 | 5 | 5 | 4 |
| 6 | Remove EXIF / GPS Metadata | Utility | 5 | 4 | 5 | 5 | 4 |
| 7 | Color Palette Generator | Utility | 5 | 4 | 5 | 5 | 3 |
| 8 | Image / Logo to SVG | Vectorizer | 4 | 4 | 5 | 5 | 3 |
| 9 | Smart Crop | Segmentation | 4 | 4 | 5 | 5 | 5 |
| 10 | Screenshot to Text | OCR | 5 | 4 | 5 | 5 | 5 |
| 11 | Subject Cutout | Segmentation | 5 | 3 | 5 | 5 | 5 |
| 12 | Replace Background Color | Segmentation | 5 | 3 | 5 | 5 | 5 |
| 13 | AI Image Caption Generator | Vision / caption | 4 | 3 | 4 | 5 | 5 |
| 14 | AI Image Tagger / Keywords | Vision / CLIP | 4 | 3 | 4 | 5 | 4 |
| 15 | Image to Prompt | Vision / caption | 4 | 4 | 4 | 5 | 5 |
| 16 | Resize Image by Width / Height | Utility | 5 | 5 | 5 | 5 | 4 |
| 17 | Convert PNG / WebP / JPG | Utility | 5 | 5 | 5 | 5 | 4 |
| 18 | Add Text / Watermark Image | Existing editor primitives | 5 | 4 | 5 | 5 | 4 |
| 19 | Rotate / Flip Image | Existing editor primitives | 5 | 4 | 5 | 5 | 4 |
| 20 | AI Upscaler | Remote or heavy local model | 2 | 5 | 5 | 2 | 2 |
| 21 | Object Remover / Magic Eraser | Inpainting | 2 | 5 | 5 | 2 | 3 |

## Shared engines

- **Segmentation:** Remove Background, Blur Background, Subject Cutout, Replace Background Color, Smart Crop.
- **Vision / caption:** Alt Text, Caption Generator, Image Tagger, Image to Prompt.
- **OCR:** Image to Text, Screenshot to Text.
- **Utility:** metadata/privacy, vectorizer, palette, resize, convert, plus the existing crop/compress/editor primitives.

Prefer client-side execution and lazy-load heavy models only on the relevant tool page. Avoid fake metadata and provenance/watermark-evasion tools.
