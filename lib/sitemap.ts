import { getIndexableToolDefinitions } from "./tools";
import { bulkTools } from "./bulk-tools";
import { getGuideDefinitions } from "./guides";

const trustPaths = ["/about", "/privacy", "/contact", "/brand", "/terms", "/faq"] as const;
const bulkPaths = ["/bulk-tools", ...bulkTools.map(tool => `/${tool.slug}`)];
const guidePaths = [
  "/guides",
  ...getGuideDefinitions().map((guide) => `/guides/${guide.slug}`),
];

/**
 * Return the canonical absolute URL inventory shared by both sitemap formats.
 */
export function getSitemapUrls(site: URL): string[] {
  const paths = [
    "/",
    // Bulk tools are already included through bulkPaths; keep their routes in
    // the tool catalogue without emitting a second sitemap entry.
    ...getIndexableToolDefinitions().filter((tool) => !tool.isBulk).map((tool) => `/${tool.slug}`),
    ...bulkPaths,
    ...guidePaths,
    ...trustPaths,
  ];

  return paths.map((path) => new URL(path, site).toString());
}
