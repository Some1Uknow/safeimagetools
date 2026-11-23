export type LocaleStatus = "draft" | "published";
export type LocaleDirection = "ltr" | "rtl";

export interface LocaleDefinition {
  code: string;
  name: string;
  direction: LocaleDirection;
  ogLocale: string;
  status: LocaleStatus;
}

export const localeDefinitions: readonly LocaleDefinition[] = [
  { code: "en", name: "English", direction: "ltr", ogLocale: "en_US", status: "published" },
  { code: "fr", name: "Français", direction: "ltr", ogLocale: "fr_FR", status: "published" },
  { code: "de", name: "Deutsch", direction: "ltr", ogLocale: "de_DE", status: "draft" },
];

export const defaultLocale = "en";

export function getLocaleDefinition(code: string): LocaleDefinition {
  const locale = localeDefinitions.find((candidate) => candidate.code === code);
  if (!locale) throw new Error(`Unknown locale: ${code}`);
  return locale;
}

export function getPublishedLocales(): LocaleDefinition[] {
  return localeDefinitions.filter((locale) => locale.status === "published");
}

export function requestedReviewLocales(): string[] {
  return (process.env.I18N_REVIEW_LOCALES ?? "")
    .split(",")
    .map((locale) => locale.trim())
    .filter(Boolean);
}

/**
 * Published locales are always rendered. Draft locales are rendered only for
 * an explicitly requested review build and can never be added to production.
 */
export function getRenderLocales(): LocaleDefinition[] {
  const requested = requestedReviewLocales();
  const isProduction =
    process.env.PUBLIC_DEPLOYMENT_ENVIRONMENT === "production" ||
    process.env.VERCEL_ENV === "production";

  if (requested.length > 0 && isProduction) {
    throw new Error("I18N_REVIEW_LOCALES cannot be used for a production build.");
  }

  for (const code of requested) getLocaleDefinition(code);

  return localeDefinitions.filter(
    (locale) => locale.status === "published" || requested.includes(locale.code),
  );
}

function cleanPath(pathname: string): string {
  const withoutQuery = pathname.split(/[?#]/, 1)[0] || "/";
  const withoutHtml = withoutQuery.replace(/\.html$/, "");
  const withoutTrailingSlash = withoutHtml.replace(/\/$/, "");
  if (withoutTrailingSlash === "/index") return "/";
  return withoutTrailingSlash || "/";
}

export function getLocaleFromPath(pathname: string): string {
  const firstSegment = cleanPath(pathname).split("/")[1];
  return localeDefinitions.some((locale) => locale.code === firstSegment)
    ? firstSegment
    : defaultLocale;
}

export function stripLocale(pathname: string): string {
  const path = cleanPath(pathname);
  const locale = getLocaleFromPath(path);
  if (locale === defaultLocale) return path;
  return cleanPath(path.slice(locale.length + 1) || "/");
}

export function localePath(pathname: string, locale: string): string {
  getLocaleDefinition(locale);
  const path = stripLocale(pathname);
  return locale === defaultLocale ? path : `/${locale}${path === "/" ? "" : path}`;
}
