# Metadata removal: competitive review and implementation

> Historical snapshot from 17 October 2026, archived 19 October. Metadata removal and redaction have since shipped. Implementation-status statements below describe the original research date; other proposals require fresh validation.

Reviewed 17 October 2026. Local changes only; not deployed by this task.

## Decision

**INFERRED:** The existing removal policy was already competitive for private embedded fields in its three supported still-image formats. Whole-block removal avoids leaving an unfamiliar EXIF/XMP/IPTC tag merely because its name was absent from a blacklist. This conclusion concerns the tested policy, not universal forensic anonymity or parity with every desktop format. Evidence: `lib/image-metadata.ts:80–94,100–350`; independent benchmark below.

**VERIFIED:** The meaningful policy difference from ExifTool's blanket `-all=` operation was retained ICC profiles and minimal display orientation. The default now remains unchanged; a single optional checkbox removes ICC profiles too, with an immediate colour-change warning. JPEG APP2 profile segments, PNG iCCP and WebP ICCP are removed when selected. WebP feature flags are updated. Image bitstreams are copied, not re-encoded. Evidence: `lib/image-metadata.ts:146,230,300,317,344`; `components/MetadataRemover.tsx:136–141`; tests below.

## Competitor evidence

| Tool | Directly observed evidence | Implication / limits |
|---|---|---|
| ExifTool 13.55 | **VERIFIED:** executed `-all=` on three seeded real-photo fixtures; used its separate reader to inspect our defaults and optional profile removal. Official FAQ Q32 advises retaining ICC and colour-space tags for safe JPEG removal. | Blanket removal is more destructive to display metadata. Preserving a profile is a deliberate colour policy, not failure to strip camera/GPS blocks. |
| MAT2 | **VERIFIED source policy:** current canonical `libmat2/images.py` uses Cairo/GdkPixbuf re-encoding for default PNG/JPEG/WebP cleaning; lightweight cleanup uses ExifTool in `libmat2/exiftool.py`. | Broader format support is a competitive gap. **UNVERIFIED:** MAT2 was not installed or executed; no measured output comparison. |
| ExifCleaner | **VERIFIED source policy:** ExifTool adapter uses `-all=` and optional copies of orientation, ICC and resolution. Website advertises batches, field diffs and extended-attribute controls. | Our actual-value panel and optional ICC policy address useful parts of the same job. **UNVERIFIED:** desktop app not executed; other backends and every supported format not audited. |
| ImageOptim | **VERIFIED documentation:** lists removal of private EXIF, embedded thumbnails, comments and unnecessary profiles; explains colour conversion/profile tradeoffs separately. | Our scope covers these private blocks; do not claim equivalent optimisation or colour conversion. **UNVERIFIED:** app not executed. |
| Jimpl | **VERIFIED website:** advertises EXIF/location removal, 50 MB uploads, 24-hour deletion and ExifTool backend. | Our 25 MB browser-only processing is a different constraint. **UNVERIFIED:** no competitor upload/output test; its actual tag coverage not established. |
| EXIF Purge / VerExif | **VERIFIED:** visited public product pages; EXIF Purge advertises batch camera/location cleanup. | No execution or comprehensive coverage claim for either product. |

Primary sources (read 2026-10-17):

- https://exiftool.org/faq.html#Q32 — web request returned 403; read installed official `/opt/homebrew/Cellar/exiftool/13.55/share/doc/exiftool/faq.html:1836–1860` and upstream https://raw.githubusercontent.com/exiftool/exiftool/master/html/faq.html instead.
- https://0xacab.org/jvoisin/mat2/-/raw/master/libmat2/images.py
- https://0xacab.org/jvoisin/mat2/-/raw/master/libmat2/exiftool.py
- https://raw.githubusercontent.com/szTheory/exifcleaner/master/src/infrastructure/exiftool/exiftool_adapter.ts
- https://exifcleaner.com/
- https://imageoptim.com/mac and https://imageoptim.com/color-profiles.html
- https://jimpl.com/remove-exif/
- https://exifpurge.com/ and https://www.verexif.com/en/

Canonical source fetched directly where browser fetching failed. Competitor code was read for policy; no competitor implementation was copied into this repository.

## Independent output verification

**VERIFIED:** `scripts/verify-metadata-privacy.mjs` reproduces the comparison using ExifTool on PATH and Sharp-generated 240×160 photographic JPG/PNG/WebP files. It seeds EXIF camera/model/author/editor/copyright/date, camera and lens serials, EXIF and XMP GPS, XMP description, comments and IPTC captions where ExifTool writes them. Fixtures contain real encoded picture data from the repository's landscape example, with orientation 6 and an ICC profile.

Nine cases passed: three formats × default, optional profile removal, ExifTool `-all=`. Seeded private fields were absent from every output. Our default retained ICC and orientation; the option removed ICC while retaining orientation. ExifTool's blanket operation removed both. Sharp verified unchanged decoded pixels for our six outputs on these sRGB fixtures. That pixel comparison does not promise identical colours after deleting arbitrary non-sRGB profiles.

Durable tag evidence: `metadata-exiftool-benchmark.json` alongside this report. Absolute temporary paths in that JSON identify the synthetic audit run, not user photos.

Reproduce:

```sh
node --experimental-strip-types scripts/verify-metadata-privacy.mjs
```

**UNVERIFIED:** no exhaustive hostile-file corpus, RAW/TIFF/HEIC/GIF support, physical-device test or invisible-watermark removal. Rendering fields and required image structure may remain even with ICC removed. Local filesystem attributes, backups and previously shared copies are outside the browser tool's scope.

## Content and SEO decisions

**VERIFIED implementation:** tool content now names removal coverage, explains the colour option, retains HEIC conversion guidance, distinguishes metadata from visible/pixel information, and links two guides:

- `/guides/how-to-remove-metadata-from-photos`: completing the removal and sharing the right copy.
- `/guides/how-to-check-photo-metadata-after-removal`: interpreting residual fields and independently checking with a read-only ExifTool command.

Source: `lib/tool-seo-content.ts:23–45`; `lib/guide-articles.json:665` onward. Dates are per-article, preserving existing guide dates. Article schemas, canonicals, sitemap entries, guide-index privacy filter and adjacent tool links use existing architecture. Guide cards use the existing shield drawing rather than fake photo examples.

**INFERRED:** these are distinct information jobs supporting one primary tool URL. No separate GPS-remover, EXIF-remover, serial-remover or per-format tool URLs were added. New prose received a Humanizer pass and a fresh visual review; that review caught an inaccurate instruction to leave profiles “enabled”, corrected to the actual unchecked removal control.

**UNVERIFIED:** no ranking, traffic or conversion gain has been measured. General search observations supported practical how-to/checking topics; they were not verified Google US rankings or country-specific volume. No Ahrefs/GSC/analytics report was used for this change. No geographic/GEO optimisation or volume claim is asserted.

## Practical next priorities

**INFERRED:** batch cleaning is the clearest remaining usability gap against desktop tools. Native HEIC support is worth a separate feasibility and correctness study. Neither should be advertised until implemented and tested. Do not add a forensic/anonymity badge, watermark-removal claim, complicated tag-selection matrix or a directory of near-identical metadata tools.

## Validation

- 49 metadata logic tests passed, including all three optional ICC cases, source immutability, pixel identity, orientation and idempotence.
- 243 metadata-remover/redactor browser cases passed across nine desktop/mobile configurations.
- Full build passed: 73 generated pages, 62 canonical routes, type/lint/logic/SEO/static/content verification.
- 27 guide-specific browser cases passed across the same nine projects: tool links, canonical URLs, article dates, topic filtering, discoverability and viewport overflow. An initial test expected uppercase “Metadata” in the existing sentence-case H1; the test was corrected to the actual H1 and the full guide suite passed.
- Final copy rebuild passed after synchronising the existing FAQ and limitations with the optional profile policy.
- Desktop, 390 px and 320 px screenshots: `.impeccable/review/metadata-coverage/`; no horizontal overflow observed.
- Fresh visual review: ship after one guide copy correction; correction applied. No tool layout blockers found.

No commits, staging or deployment performed. Preexisting unrelated changes were preserved.
