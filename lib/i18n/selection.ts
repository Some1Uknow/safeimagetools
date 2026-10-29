export interface SelectionLocale {
  code: string;
  name?: string;
}

export function matchLanguage(tag: string, locales: SelectionLocale[]): string | undefined {
  let normalized: string;
  try {
    normalized = Intl.getCanonicalLocales(tag)[0];
  } catch {
    return undefined;
  }

  const exact = locales.find((locale) => locale.code.toLowerCase() === normalized.toLowerCase());
  if (exact) return exact.code;

  const wanted = new Intl.Locale(normalized).maximize();
  return locales.find((locale) => {
    const candidate = new Intl.Locale(locale.code).maximize();
    return wanted.language === candidate.language && wanted.script === candidate.script;
  })?.code;
}

/** Suggestion only. The requested URL always determines document language. */
export function selectSuggestedLocale({
  preference,
  languages,
  locales,
  country,
  countryHints = {},
}: {
  preference?: string;
  languages: readonly string[];
  locales: SelectionLocale[];
  country?: string;
  countryHints?: Record<string, string>;
}): string {
  if (preference && locales.some((locale) => locale.code === preference)) return preference;

  for (const language of languages) {
    const match = matchLanguage(language, locales);
    if (match) return match;
  }

  const hint = country ? countryHints[country.toUpperCase()] : undefined;
  return hint && locales.some((locale) => locale.code === hint) ? hint : "en";
}

