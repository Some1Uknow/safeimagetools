# Question-led image guides

Implemented locally: eight priority question tutorials and five shared guides, plus two question sections in the existing aspect-ratio guide. Preview all 17 guides at http://127.0.0.1:4323/guides.

The eight priorities cover flipping, iPhone resizing, PNG to JPG, saving WebP as JPG, iPhone inversion, brightening, WebP to PNG and JPG to PNG. Shared guides cover square fitting, format choice, light and contrast, grayscale versus sepia and quarter-turn rotation.

## Why these topics

The research in ../keyword-opportunities-2026-10-09/ records Ahrefs US bands, not exact traffic forecasts. “How to flip an image” and “how to resize an image on iphone” each appeared above 1,000 monthly searches with Easy difficulty. “How to convert png to jpg” appeared above 1,000 with Medium difficulty. The other priority questions have smaller or more competitive demand and are supported by existing working converters and editing tools.

BHW's on-page guide informed grouping by intent, and its virtual-silo discussion informed contextual links between related guides and tools. No topic was added solely to generate another URL. Different ratio and dimension variants share the existing aspect-ratio guide; format-choice questions share one comparison guide. Google Trends requests were rate-limited during research, so there is no validated trend or seasonality claim.

## Content and humanizer review

Each tutorial answers its own question early, uses controls found in the product, explains relevant failure cases and links to the working tool. No invented hands-on iPhone claims, fabricated credentials, inflated savings or ranking promises. Articles are deliberately concise rather than padded to a word-count target. Visible organizational authorship identifies Sekora Studios and links to the existing operator page.

Three visual comparisons use the same landscape photo with genuine exports from Flip Image, Invert Image and Brighten Image. Inversion and brightness illustrations are lossless WebP derivatives of the PNG exports. The underlying exports remain available. The source image is credited. These illustrations show the effect; they do not demonstrate every possible image or device.

## GEO and discovery

All article text, steps, questions, author and update date are in static HTML. Each guide has a canonical URL, Article and breadcrumb schema, and is included in both sitemaps and llms.txt. Tool pages link back to relevant guides. The existing robots.txt allows all paths. These are local accessibility findings; deployment headers, CDN bot controls, indexing and AI citations have not been measured.

GEO readiness is assessed qualitatively: strong local crawlability and clear answers; limited independent authority and original research. No numeric platform scores are claimed without live citation measurements. llms.txt availability does not prove a model will use it.

## Measurement

Guide CTAs emit the existing related_tool_clicked event with guide_slug, page_path, canonical_slug and link_source=guide. Internal links use plain URLs to preserve the visitor's original acquisition attribution. Existing page, upload, export and download events support measuring usage after a guide visit. Analytics runtime delivery requires the configured environment and is not claimed from an unconfigured local preview.

After deployment, compare guide landing visits by country, guide-to-tool clicks and completed downloads. Search impressions and AI citations require separate live measurement. Publication, indexing and external distribution remain necessary before any traffic gain can be assessed.

## Validation results

- Full production build passed: 119 source files checked with no diagnostics; lint, logic and SEO tests passed; 63 generated pages and 59 canonical sitemap routes passed the static/content/tool checks.
- 24 existing end-to-end workflow checks passed across desktop Chrome and mobile WebKit for resize, square fit, brighten, grayscale, invert, sepia, four converters, rotate and flip. These check downloaded formats, dimensions and applicable pixel transformations.
- Corrected illustration capture passed for all three genuine exports. Its first attempt used the wrong download selector for editor-based tools; the selector now covers both buttons and links.
- Final guide checks cover all 13 pages with JavaScript disabled, visible authorship/date/schema, working image loads and no phone-width overflow.
- Development-toolbar interference occurred on the dev server, so workflow verification used the built static site on port 4345. The editable preview remains on port 4323.
- git diff --check passed. Unrelated AI and payment work in the workspace was preserved.
