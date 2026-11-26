/**
 * Client-safe runtime translation. A dictionary is keyed by the English source string, so the
 * English build needs no dictionary at all and a missing entry falls back to English.
 */
export type TextDictionary = Readonly<Record<string, string>>;

/** Matches an interpolated English message and rebuilds it in French from its captured parts. */
export interface MessagePattern {
  match: RegExp;
  fr: (parts: RegExpMatchArray) => string;
}

export function translate(
  locale: string,
  dictionary: TextDictionary,
  patterns: readonly MessagePattern[],
  text: string,
): string {
  if (locale === "en" || text === "") return text;
  const exact = dictionary[text];
  if (exact !== undefined) return exact;
  for (const pattern of patterns) {
    const parts = text.match(pattern.match);
    if (parts) return pattern.fr(parts);
  }
  return text;
}
