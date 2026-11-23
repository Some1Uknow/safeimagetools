import { bulkTools } from "../bulk-tools";
import { getGuideDefinitions } from "../guides";
import { getIndexableToolDefinitions } from "../tools";
import { defaultLocale, getPublishedLocales, localePath, requestedReviewLocales, stripLocale } from "./locales";

export type PageKind = "home" | "tool" | "bulk" | "guide" | "information";

export interface PageRecord {
  id: string;
  path: string;
  kind: PageKind;
}

const trustPaths = ["/about", "/privacy", "/contact", "/brand", "/terms", "/faq", "/developers"] as const;

function uniquePages(pages: PageRecord[]): PageRecord[] {
  const byPath = new Map<string, PageRecord>();
  for (const page of pages) {
    if (!byPath.has(page.path)) byPath.set(page.path, page);
  }
  return [...byPath.values()];
}

export function getPageRecords(): PageRecord[] {
  const tools = getIndexableToolDefinitions().map((tool) => ({
    id: `tool:${tool.slug}`,
    path: `/${tool.slug}`,
    kind: "tool" as const,
  }));
  const bulk = bulkTools.map((tool) => ({
    id: `bulk:${tool.slug}`,
    path: `/${tool.slug}`,
    kind: "bulk" as const,
  }));
  const guides = getGuideDefinitions().map((guide) => ({
    id: `guide:${guide.slug}`,
    path: `/guides/${guide.slug}`,
    kind: "guide" as const,
  }));

  return uniquePages([
    { id: "home", path: "/", kind: "home" },
    { id: "bulk-tools", path: "/bulk-tools", kind: "bulk" },
    ...tools,
    ...bulk,
    { id: "guides", path: "/guides", kind: "information" },
    ...guides,
    ...trustPaths.map((path) => ({ id: path.slice(1), path, kind: "information" as const })),
  ]);
}

const reviewedFrenchPaths = new Set(["/", "/guides/image-aspect-ratios"]);

export function isPublishedLocalePath(pathname: string, locale: string): boolean {
  return getPublishedLocales().some(({ code }) => code === locale) &&
    (locale !== "fr" || reviewedFrenchPaths.has(stripLocale(pathname)));
}

export function isRenderedLocalePath(pathname: string, locale: string): boolean {
  return isPublishedLocalePath(pathname, locale) || requestedReviewLocales().includes(locale);
}

export function getPageRecord(pathname: string): PageRecord | undefined {
  const path = stripLocale(pathname);
  return getPageRecords().find((page) => page.path === path);
}

export function pageUrl(pageId: string, locale = defaultLocale): string {
  const page = getPageRecords().find((candidate) => candidate.id === pageId);
  if (!page) throw new Error(`Unknown page: ${pageId}`);
  return localePath(page.path, locale);
}

export function getAlternates(pathname: string): Array<{ language: string; path: string }> {
  const page = getPageRecord(pathname);
  const published = getPublishedLocales().filter(({ code }) => isPublishedLocalePath(pathname, code));
  if (!page || published.length < 2) return [];

  return [
    ...published.map((locale) => ({ language: locale.code, path: localePath(page.path, locale.code) })),
    { language: "x-default", path: page.path },
  ];
}

/** Localize known internal page links without touching assets or arbitrary URLs. */
export function localizeHref(href: string, locale: string): string {
  if (!href.startsWith("/") || href.startsWith("//")) return href;

  const url = new URL(href, "https://safeimagetools.local");
  const page = getPageRecord(url.pathname);
  if (!page || !isRenderedLocalePath(page.path, locale)) return href;

  return `${localePath(page.path, locale)}${url.search}${url.hash}`;
}
