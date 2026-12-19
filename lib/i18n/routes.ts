import { bulkTools } from "../bulk-tools";
import { getGuideDefinitions } from "../guides";
import { getIndexableToolDefinitions } from "../tools";
import { defaultLocale, getPublishedLocales, localePath, stripLocale } from "./locales";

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
    { id: "gaming-image-tools", path: "/gaming-image-tools", kind: "information" },
    { id: "application-photo", path: "/application-photo", kind: "information" },
    ...tools,
    ...bulk,
    { id: "guides", path: "/guides", kind: "information" },
    ...guides,
    ...trustPaths.map((path) => ({ id: path.slice(1), path, kind: "information" as const })),
  ]);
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
  const published = getPublishedLocales();
  if (!page || published.length < 2) return [];

  return [
    ...published.map((locale) => ({ language: locale.code, path: localePath(page.path, locale.code) })),
    { language: "x-default", path: page.path },
  ];
}

/** Append a transition marker when a link leaves a draft locale for an English-only page. */
export function englishOnlySuffix(href: string, locale: string): string {
  if (locale === defaultLocale || !href.startsWith("/") || href.startsWith("//")) return "";
  return localizeHref(href, locale) === href ? " (EN)" : "";
}

/** Localize known internal page links without touching assets or arbitrary URLs. */
export function localizeHref(href: string, locale: string): string {
  if (!href.startsWith("/") || href.startsWith("//")) return href;

  const url = new URL(href, "https://safeimagetools.local");
  const page = getPageRecord(url.pathname);
  if (!page) return href;

  return `${localePath(page.path, locale)}${url.search}${url.hash}`;
}
