// Copy-quality patterns for the static-output SEO verification.
//
// History: verify-static-output.mjs introduced a single global blacklist
// ("internalCopyPattern", commit d73ad6f, 2026-08-26) of ten literal phrases
// asserted against the FULL HTML of every route. Most entries were
// distinctive internal-vocabulary leaks from the Aug-2026 catalogue work
// ("shared preset library", "Canvas-based editor engine",
// "task-specific entry points"). One entry, "and other images", was ordinary
// English and rejected legitimate technical writing (a Squoosh caveat
// sentence) while guarding nothing distinctive.
//
// The two concerns are now split:
//   - internalJargonPattern: distinctive implementation vocabulary; still
//     checked globally against every route's full HTML.
//   - genericFillerPattern: placeholder or hedge-filler language; checked
//     only against a page's summary copy (meta description and H1), where
//     generic filler is an actual quality defect. Ordinary sentences in the
//     body of a page are legitimate technical writing and are not screened.
//
// Both are exported so tests/seo/copy-quality.test.mjs can pin acceptable and
// unacceptable examples to the exact patterns the build enforces.

/** Distinctive internal-implementation vocabulary that must never appear on a public page. */
export const internalJargonPattern =
  /shared preset library|preset library|continuous adjustment|Canvas-based editor engine|client-side editor engine|shared editing engine|task-specific entry points|direct export path|focused control/i;

/** Placeholder or hedge-filler language that is a defect in a page's own summary copy (meta description / H1). */
export const genericFillerPattern =
  /lorem ipsum|\btodo\b|\bfixme\b|\bplaceholder\b|\bcoming soon\b|\bstuff\b|\bthings\b|\b(?:and|or) other (?:images|tools|files|formats)\b/i;

/** Returns the first internal-jargon match in a page's HTML, or null when the page is clean. */
export function findInternalJargon(html) {
  return html.match(internalJargonPattern) ?? null;
}

/** Returns the first generic-filler match in summary copy, or null when the copy is clean. */
export function findGenericFiller(summaryCopy) {
  return summaryCopy.match(genericFillerPattern) ?? null;
}
