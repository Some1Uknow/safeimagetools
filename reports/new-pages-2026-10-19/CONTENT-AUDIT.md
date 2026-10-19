# Guide content and humanizer audit

Reviewed 19 October 2026 using the requested `codex-seo:seo-content` and `humanizer:humanizer` skills. No reusable SEO cache was present before this work. Findings are based on source copy, generated HTML, working UI controls and browser-exported examples. Scores are editorial assessments, not Google scores or ranking forecasts.

## Content quality

| Guide | Content quality | AI citation readiness |
| --- | ---: | ---: |
| How to batch resize images | 86/100 | 83/100 |
| How to batch convert HEIC photos to JPG | 85/100 | 83/100 |

| E-E-A-T factor | Resize | HEIC | Evidence |
| --- | ---: | ---: | --- |
| Experience | 23/25 | 22/25 | Original geometric illustrations processed through the actual browser tools. Downloaded dimensions and ZIP contents checked. |
| Expertise | 21/25 | 21/25 | Instructions match controls, resize formulas, format handling and the Premium entitlement checks. No invented credentials. |
| Authoritativeness | 7/25 | 7/25 | Existing organization attribution and related guide cluster. External reputation/backlinks were not researched and are not presumed. |
| Trustworthiness | 22/25 | 22/25 | Visible author organization and date, source files retained, actual outputs, working destination links, clear Premium HEIC access. |
| Total | 73/100 | 72/100 | Scores reflect the evidence available for these pages. |

## Findings and corrections

- Both guides answer the task immediately and link directly to its working tool. They have unique titles, descriptions and H1s.
- The resizing example shows 1200 × 800 becoming 600 × 400, portrait becoming 400 × 600, and a smaller image retaining 300 × 200 under the same 600 × 600 Fit within setting. These are actual exports.
- The HEIC example is an actual JPG exported from an owned illustration encoded as HEIC. Test photographs remain test fixtures and are not used as public illustrations.
- The HEIC guide now states Premium access in its opening and instructions. Five free JPG/PNG/WebP files are not presented as five free HEIC conversions.
- The resize guide's HEIC answer also distinguishes Premium batch conversion from the free single-photo converter.
- Both guides are discoverable through the guide directory and their batch tool pages. Related links lead to real tasks. There are no orphaned new guides.
- Article and breadcrumb markup follow existing conventions. No FAQPage, ratings, invented testimonials or hidden answers were added.
- The Apple HEIF documentation is linked for format context. Product-specific behavior is checked against our own code and downloads.
- Copy stays concise as requested. No word-count padding, keyword-density target, promotional claims or dedicated limitations section was added.

## Humanizer pass

The full copy was reviewed, edited and checked again for changed facts.

- Rewrote the awkward repeated wording around the "Keep each original format" control and quoted the actual UI label.
- Removed document narration such as "This guide uses JPG for the workflow" and the redundant statement explaining that the displayed image is the download.
- Removed padded caveat sections from the earlier draft in line with the user's direction. Useful instructions remain next to their task.
- Retained factual distinctions about Fit within and format handling because they answer likely user decisions.
- Checked for staged introductions, unsupported superlatives, repeated closers, forced triads, decorative bold labels and em/en dashes. No remaining strong patterns were found in the new guide prose. Existing guide content was not rewritten.
- Rechecked numbers, format names, plan access, link targets and UI labels after editing. Pricing amounts were not added to the guides.

Current body word counts and sentence averages are recorded in `guide-content-metrics.json`; they describe the copy and are not optimization targets. Concise page summaries were written to the ignored `.seo-cache/` directory.

## Follow-up

Recheck instructions and access wording whenever controls or subscription entitlements change. Search traffic, external authority and actual AI citations were not measured in this content review.
