# Site content audit

Reviewed with Humanizer on October 10, 2026. Edits are local and uncommitted. Nothing was published.

## Scope and result

Reviewed the copy in 77 source files: tool definitions, SEO explanations and FAQs, 17 guides, public information pages, authentication and billing screens, batch tools, editor messages, shared navigation and footer content, and llms.txt. The finished build contains 70 HTML pages, including alias pages and account screens. All 70 were opened in Chromium without uncaught page errors. Desktop and 390px mobile screenshots cover the homepage, a conversion guide, and pricing; the mobile samples have no horizontal overflow.

Changed 22 content files with 147 reviewed edit rules applied in 151 places. Clear instructions and useful explanations were left alone. Existing format emphasis was retained. Three verification scripts were updated to expect the revised copy; their assertions still check the same content and product boundaries.

## Findings and fixes

| Priority | Finding | Fix |
| --- | --- | --- |
| High | The homepage said images were never uploaded and that all tools required no payment, even though the AI tools have server processing and Premium downloads. | Scoped the homepage FAQs, trust statements, about page, tool directory and footer to distinguish ordinary local edits, free AI previews and paid original-size downloads. |
| High | The 3:4 tool described 4:5 as the taller crop. | Corrected the comparison: 3:4 is taller in proportion than 4:5. |
| Medium | Background-tool instructions named buttons that the current screen no longer shows. | Instructions now say Create free preview, matching the actual primary action. |
| Medium | User copy exposed development language such as V1, exact-target output is not claimed, encoded format, composited assets and inference. | Replaced it with actions and outcomes: choose JPEG or WebP, change the file format, update the preview, or repeat the background processing. Product names and stored values remain intact. |
| Medium | Several descriptions repeated the same qualification or explained the page instead of the task. | Shortened tool explanations and guide paragraphs. Kept format limitations, compression loss, transparency behavior and animation restrictions. |
| Medium | The contact page repeated the full bug-report checklist. | Kept one checklist and used the later section for guidance on sharing private images. |
| Low | Batch statuses used dramatic dashes and redundant phrasing. | Replaced them with direct status messages. Progress still counts finished images, and unchanged originals remain excluded from conversion ZIPs. |
| Low | Guide links used lowercase format names and billing used AI jobs for a user-facing allowance. | Restored JPG, PNG and WebP capitalization; called the allowance AI images. |

## Examples

| Before | After |
| --- | --- |
| “V1 supports JPEG and WebP output. PNG files can be selected as input, but PNG exact-target output is not claimed.” | “Choose JPEG or WebP output. You can open a PNG, but cannot export a PNG to a target file size.” |
| “The tool finds a salient subject automatically.” | “The tool automatically finds the main subject.” |
| “Slider changes are composited locally from the resized preview assets.” | “The blur slider updates the smaller preview on your device.” |
| “The saved Batch Pass verification could not be verified.” | “We couldn’t verify your saved Batch Pass.” |

## Checks

- Full production build passed: 171 files checked with no diagnostics; 70 routes built.
- 91 logic tests and 12 SEO tests passed.
- Static verification passed for 59 canonical routes, sitemap agreement, structured data, tool depth, privacy statements and exact-size resize settings.
- Prose-only AST comparison passed for all nine changed TS/TSX files. Identifiers, numeric literals and code structure stayed the same.
- Link targets, markup classes and IDs, embedded Astro scripts, guide IDs, related tools and guide structure stayed the same.
- Prices, billing cadence, allowance, image limits and processing expiry were retained.
- git diff whitespace checks passed.
- A final scan found no strong stock phrases or prose em/en dashes in the rendered pages. This is a pattern check, not proof of authorship or an AI-writing score.

## Retained deliberately

JPG, PNG, WebP, ratios and pixel dimensions remain where they help the reader. Lists of three stay when they name three real choices. Corrective answers such as JPG cannot preserve transparency remain because they answer common user questions. Legal obligations, effective dates, support contacts, links and proper names were preserved. The missing-date dash in the account screen is a placeholder, not prose punctuation. Internal code terms remain unchanged.

Existing release gates still apply. This audit checks writing and consistency against the local product; it does not certify policy compliance, guarantee search rankings, or activate checkout.

## Evidence

- [Exact edits](../../../../reports/humanizer-audit-2026-10-10/changes.json)
- [Source and route coverage](../../../../reports/humanizer-audit-2026-10-10/coverage.json)
- [Browser results](../../../../reports/humanizer-audit-2026-10-10/browser-check.json)
- Screenshots: home-desktop.png, home-mobile.png, guide-desktop.png, guide-mobile.png, pricing-desktop.png and pricing-mobile.png.

## Reviewed generated pages

| Route | Page title |
| --- | --- |
| `/404` | Page not found / iLoveIMG |
| `/about` | About iLoveIMG / Free Browser-Based Image Tools |
| `/account` | Your account / iLoveIMG |
| `/adjust-image` | Adjust Image Online for Free / iLoveIMG |
| `/background-remover` | Free AI Background Remover for Photos / iLoveIMG |
| `/batch-compress` | Batch Compress Images Online / iLoveIMG |
| `/batch-convert` | Batch Convert Images Online / iLoveIMG |
| `/batch-resize` | Batch Resize Images Online / iLoveIMG |
| `/billing/success` | Confirming your Premium checkout / iLoveIMG |
| `/blur-background` | Blur Photo Background Online Free / iLoveIMG |
| `/brand` | Brand & Assets / iLoveIMG |
| `/brighten-image` | Brighten Image Online for Free / iLoveIMG |
| `/compress-image-to-50kb` | Compress Image to 50KB Online / iLoveIMG |
| `/compress-image` | Compress Image Online for Free / iLoveIMG |
| `/contact` | Contact iLoveIMG / Support and Feedback |
| `/convert-image` | Convert Image Online for Free / iLoveIMG |
| `/crop-image-16x9` | Crop Image to 16:9 Online / iLoveIMG |
| `/crop-image-1x1` | Crop Image to 1:1 Online / iLoveIMG |
| `/crop-image-3x4` | Crop Image to 3:4 Online / iLoveIMG |
| `/crop-image-4x3` | Crop Image to 4:3 Online / iLoveIMG |
| `/crop-image-4x5` | Crop Image to 4:5 Online / iLoveIMG |
| `/crop-image-9x16` | Crop Image to 9:16 Online / iLoveIMG |
| `/crop-image` | Crop Image Online for Free / iLoveIMG |
| `/darken-image` | Darken Image Online for Free / iLoveIMG |
| `/editor` | Online Image Editor - Edit Images for Free / iLoveIMG |
| `/flip-image` | Flip Image Online - Horizontal or Vertical / iLoveIMG |
| `/forgot-password` | Reset password / iLoveIMG |
| `/grayscale-image` | Make an Image Grayscale Online / iLoveIMG |
| `/guides/crop-vs-resize` | Cropping vs Resizing Images / iLoveIMG |
| `/guides/grayscale-vs-sepia` | Grayscale vs sepia: how to choose a photo effect / iLoveIMG |
| `/guides/how-to-adjust-photo-light-and-contrast` | How to adjust photo brightness and contrast / iLoveIMG |
| `/guides/how-to-brighten-a-dark-photo` | How to brighten a dark photo / iLoveIMG |
| `/guides/how-to-convert-jpg-to-png` | How to convert JPG to PNG / iLoveIMG |
| `/guides/how-to-convert-png-to-jpg` | How to convert PNG to JPG / iLoveIMG |
| `/guides/how-to-convert-webp-to-png` | How to convert WebP to PNG / iLoveIMG |
| `/guides/how-to-flip-an-image` | How to flip an image horizontally or vertically / iLoveIMG |
| `/guides/how-to-invert-image-colors-on-iphone` | How to invert image colors on iPhone / iLoveIMG |
| `/guides/how-to-make-a-photo-square-without-cropping` | How to make a photo square without cropping / iLoveIMG |
| `/guides/how-to-make-passport-size-photo` | How to Make a Passport-Size Photo / iLoveIMG |
| `/guides/how-to-resize-an-image-on-iphone` | How to resize an image on iPhone / iLoveIMG |
| `/guides/how-to-resize-photo-for-a-form` | How to Resize a Photo for an Online Form / iLoveIMG |
| `/guides/how-to-rotate-an-image` | How to rotate an image by 90 or 180 degrees / iLoveIMG |
| `/guides/how-to-save-webp-as-jpg` | How to save WebP as JPG / iLoveIMG |
| `/guides/image-aspect-ratios` | Image Aspect Ratios Explained / iLoveIMG |
| `/guides/jpg-png-webp` | JPG vs PNG vs WebP: which should you use? / iLoveIMG |
| `/guides` | Image Editing Guides / iLoveIMG |
| `/image-filters` | Free Online Photo Filters / iLoveIMG |
| `/` | iLoveIMG / Free Online Image Tools |
| `/invert-image` | Invert Image Colors Online for Free / iLoveIMG |
| `/jpg-to-png` | JPG to PNG Converter - Convert Images Online / iLoveIMG |
| `/jpg-to-webp` | JPG to WebP Converter - Convert Images Online / iLoveIMG |
| `/passport-size-photo` | Crop and Resize a Passport-Size Photo / iLoveIMG |
| `/png-to-jpg` | PNG to JPG Converter - Convert Images Online / iLoveIMG |
| `/png-to-webp` | PNG to WebP Converter - Convert Images Online / iLoveIMG |
| `/pricing` | Premium plans / iLoveIMG |
| `/privacy` | Privacy Policy / iLoveIMG |
| `/reset-password` | Choose a new password / iLoveIMG |
| `/resize-image-1080x1080` | Resize Image to 1080x1080 Online / iLoveIMG |
| `/resize-image-1080x1920` | Resize Image to 1080x1920 Online / iLoveIMG |
| `/resize-image-1920x1080` | Resize Image to 1920x1080 Online / iLoveIMG |
| `/resize-image-512x512` | Resize Image to 512x512 Online / iLoveIMG |
| `/resize-image` | Resize Image Online for Free / iLoveIMG |
| `/rotate-image` | Rotate Image Online - 90°, 180° or 270° / iLoveIMG |
| `/sepia-filter` | Free Online Sepia Filter / iLoveIMG |
| `/sign-in` | Sign in / iLoveIMG |
| `/sign-up` | Create an account / iLoveIMG |
| `/square-image` | Make a Photo Square Online / iLoveIMG |
| `/terms` | Terms & Conditions / iLoveIMG |
| `/webp-to-jpg` | WebP to JPG Converter - Convert Images Online / iLoveIMG |
| `/webp-to-png` | WebP to PNG Converter - Convert Images Online / iLoveIMG |
