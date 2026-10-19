import { getIndexableToolDefinitions } from "./tools";
import { getGuideDefinitions } from "./guides";

const trustPaths = ["/about", "/privacy", "/contact", "/brand", "/terms", "/faq"] as const;
const batchPaths = ["/batch-compress", "/batch-convert", "/batch-resize"] as const;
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
    ...getIndexableToolDefinitions().map((tool) => `/${tool.slug}`),
    ...batchPaths,
    ...guidePaths,
    ...trustPaths,
  ];

  return paths.map((path) => new URL(path, site).toString());
}
