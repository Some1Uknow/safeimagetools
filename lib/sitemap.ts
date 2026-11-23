import { getPageRecords, isPublishedLocalePath } from "./i18n/routes";
import { getPublishedLocales, localePath } from "./i18n/locales";

/**
 * Return the canonical absolute URL inventory shared by both sitemap formats.
 */
export function getSitemapUrls(site: URL): string[] {
  const paths = getPublishedLocales().flatMap((locale) =>
    getPageRecords().filter(({ path }) => isPublishedLocalePath(path, locale.code)).map((page) => localePath(page.path, locale.code)),
  );

  return [...new Set([...paths, "/advertise"])].map((path) => new URL(path, site).toString());
}
