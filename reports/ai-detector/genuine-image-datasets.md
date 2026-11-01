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
