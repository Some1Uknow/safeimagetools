import { getPageRecords } from "./i18n/routes";
import { getPublishedLocales, localePath } from "./i18n/locales";

/**
 * Return the canonical absolute URL inventory shared by both sitemap formats.
 */
export function getSitemapUrls(site: URL): string[] {
  const paths = getPublishedLocales().flatMap((locale) =>
    getPageRecords().map((page) => localePath(page.path, locale.code)),
  );

  return [...new Set([...paths, "/advertise", "/pricing"])].map((path) => new URL(path, site).toString());
}
