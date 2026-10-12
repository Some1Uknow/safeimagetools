import { getIndexableToolDefinitions } from "../tools";
import { getGuideDefinitions } from "../guides";
import { getPublishedLocales, localeDefinitions, localePath, stripLocale } from "./locales";

export interface PageRecord { id: string; path: string; kind: "home" | "tool" | "guide" | "information" }
export function getPageRecords(): PageRecord[] {
  return [
    { id: "home", path: "/", kind: "home" },
    ...getIndexableToolDefinitions().map((tool) => ({ id: `tool:${tool.slug}`, path: `/${tool.slug}`, kind: "tool" as const })),
    { id: "guides", path: "/guides", kind: "information" },
    ...getGuideDefinitions().map((guide) => ({ id: `guide:${guide.slug}`, path: `/guides/${guide.slug}`, kind: "guide" as const })),
    ...["about", "brand", "contact", "privacy", "terms", "faq"].map((id) => ({ id, path: `/${id}`, kind: "information" as const })),
  ];
}
export function getPageRecord(path: string): PageRecord | undefined {
  return getPageRecords().find((page) => page.path === stripLocale(path));
}
export function getRenderLocales() {
  const requested = process.env.I18N_REVIEW_LOCALES?.split(",").filter(Boolean) ?? [];
  if (requested.length && process.env.VERCEL_ENV === "production") {
    throw new Error("Review locales cannot be built for a production deployment.");
  }
  for (const code of requested) {
    if (!localeDefinitions.some((locale) => locale.code === code)) throw new Error(`Unknown review locale: ${code}`);
  }
  return localeDefinitions.filter((locale) => locale.status === "published" || requested.includes(locale.code));
}
export function pageUrl(pageId: string, locale: string): string {
  const page = getPageRecords().find((item) => item.id === pageId);
  if (!page) throw new Error(`Unknown page: ${pageId}`);
  return localePath(page.path, locale);
}
export function getAlternates(path: string): Array<{ language: string; path: string }> {
  const page = getPageRecord(path);
  if (!page) return [];
  const published = getPublishedLocales();
  if (published.length < 2) return [];
  return [...published.map((locale) => ({ language: locale.code, path: localePath(page.path, locale.code) })), { language: "x-default", path: page.path }];
}
export function localizeHref(href: string, locale: string): string {
  if (!href.startsWith("/") || href.startsWith("//")) return href;
  const url = new URL(href, "https://local.invalid");
  const page = getPageRecord(url.pathname);
  return page ? `${localePath(page.path, locale)}${url.search}${url.hash}` : href;
}
