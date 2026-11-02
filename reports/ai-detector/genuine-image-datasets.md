# Genuine-image sources for AI-detector benchmarking

Research date: 2026-11-02. Sources were checked for primary provenance and
evaluation-use terms; no image bytes were committed to this repository.

## Suitable sources

| Category | Source | Rights/provenance notes |
|---|---|---|
| Camera photographs | [Open Images V7](https://storage.googleapis.com/openimages/web/download_v7.html) | The official release identifies images as CC BY 2.0 and annotations as CC BY 4.0. Verify each source image and preserve attribution. |
| Historical photographs | [Library of Congress Free-to-Use](https://www.loc.gov/free-to-use/) and [LOC APIs](https://www.loc.gov/apis/) | Rights are item-specific. Use only items whose Rights Advisory permits the intended evaluation use. |
| Historical photographs | [Smithsonian Open Access](https://www.si.edu/openaccess) | CC0 applies to designated assets; privacy, publicity, trademark, cultural, and third-party rights may still apply. |
| Human artwork | [Met Collection API](https://metmuseum.github.io/) | Use records marked `isPublicDomain=true`; the Open Access data and qualifying images are CC0. |
| Human artwork | [Cleveland Museum of Art Open Access API](https://www.clevelandart.org/open-access-api) | Use only the supplied open-access assets; qualifying records and images are released under CC0. |
| Icons/UI graphics | [Material Design Icons](https://github.com/google/material-design-icons) | Official assets use Apache 2.0; retain the license notice and do not imply trademark endorsement. |
| Icons/logos | [Simple Icons](https://github.com/simple-icons/simple-icons) | The project is CC0, but trademarks and per-icon metadata still require care. |
| Mixed photographs/art | [Wikimedia Commons reuse guidance](https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia) and the [MediaWiki imageinfo API](https://commons.wikimedia.org/w/api.php?action=help&modules=query%2Bimageinfo&format=json) | Commons is not uniformly licensed. Verify the file-level license, artist, source page, and relevant rights metadata for every item. |

RICO is not used as a general screenshot source because its official
[copyright terms](https://www.interactionmining.org/legal/copyright) place
responsibility for third-party content on the researcher. Owned or
commissioned screenshots are safer for commercial evaluation.

## Batch 4D.3 source choice

The executed control set uses a small, locally downloaded Wikimedia Commons
subset with file-level license metadata, ten existing repository fixtures whose
source URLs are recorded in
`reports/background-quality-2026-10-10/review.html`, and seven
repository-owned screenshots/icons/artwork. The local manifest retains source
URL, retrieval URL, license, artist/date metadata where available, SHA-256,
category, and original-image group. The source images remain outside Git.

## Batch 4D.4 expanded control set

The 56-image set above is photograph-dominated (49 photographs, 7 graphics) and
cannot support a category-level false-positive rate. A separate 125-image set
was collected with `scripts/collect-genuine-controls.mjs` — 25 originals in
each of five categories, none of which overlap the 85-image manifest by
SHA-256.

| Category | Commons category used | n |
|---|---|---:|
| Camera photographs | `Featured pictures of people` | 25 |
| Illustrations and paintings | `Featured pictures of paintings` | 25 |
| Logos and icons | `Nuvola icons` | 25 |
| UI screenshots and graphic design | `Screenshots of free software` (+ subcategories) | 25 |
| Digital artwork and renders | `Digital art` | 25 |

Selection rules: category membership; permissive file-level licence only (no
NC, ND, fair-use or non-free); exclusion of files whose metadata mentions a
generative image model; minimum short-side dimensions; de-duplication by
Commons SHA-1 and downloaded SHA-256; and per-creator caps (3 for photographs,
icons and screenshots, 2 for digital artwork) so no single uploader dominates a
category.

The collector traverses immediate subcategories, because several Commons
categories are containers with few direct files. It retries throttled requests
with `Retry-After`-aware backoff, reuses files from an interrupted run only if
they still decode, and deletes anything in the output directory that is not in
the final manifest.

Every entry records the Commons page, creator/credit/date/description, licence,
original image group, original URL, retrieval URL, original Commons SHA-1,
downloaded SHA-256, byte size and decoded dimensions. Images live in
`~/Downloads/AI-detector-benchmark/genuine-expanded/`; only the manifest and the
collector are versioned.

Known limitation: Commons categories are volunteer-maintained, so a few files
do not match their assigned category semantically (for example, two HDR
photographs of architecture appear under "Featured pictures of paintings").
These were not removed after scoring, because that would be indistinguishable
from cherry-picking. Results are reported as-is in
`reports/ai-detector/genuine-controls-expanded.md`.
