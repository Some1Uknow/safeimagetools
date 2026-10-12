import records from "./locales.json";

export interface LocaleDefinition {
  code: string;
  name: string;
  direction: "ltr" | "rtl";
  ogLocale: string;
  status: "draft" | "published";
}
export const localeDefinitions = records as LocaleDefinition[];
export const defaultLocale = "en";
export function getLocaleDefinition(code: string): LocaleDefinition {
  const locale = localeDefinitions.find((item) => item.code === code);
  if (!locale) throw new Error(`Unknown locale: ${code}`);
  return locale;
}
export function getPublishedLocales(): LocaleDefinition[] {
  return localeDefinitions.filter((item) => item.status === "published");
}
export function getLocaleFromPath(pathname: string): string {
  const prefix = pathname.split("/")[1]?.replace(/\.html$/, "");
  return localeDefinitions.some((item) => item.code === prefix) ? prefix : defaultLocale;
}
export function stripLocale(pathname: string): string {
  const locale = getLocaleFromPath(pathname);
  const path = locale === defaultLocale ? pathname : pathname.slice(locale.length + 1);
  return (path.replace(/\.html$/, "").replace(/\/$/, "") || "/");
}
/** Only used for known page paths; assets and arbitrary external URLs stay untouched. */
export function localePath(path: string, locale: string): string {
  getLocaleDefinition(locale);
  return locale === defaultLocale ? path : `/${locale}${path === "/" ? "" : path}`;
}
