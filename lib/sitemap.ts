import { getIndexableToolDefinitions } from "./tools";

const trustPaths = ["/about", "/privacy", "/contact", "/brand", "/terms"] as const;
const guidePaths = [
  "/guides",
  "/guides/image-aspect-ratios",
  "/guides/crop-vs-resize",
] as const;

/**
 * Return the canonical absolute URL inventory shared by both sitemap formats.
 */
export function getSitemapUrls(site: URL): string[] {
  const paths = [
    "/",
    ...getIndexableToolDefinitions().map((tool) => `/${tool.slug}`),
    ...guidePaths,
    ...trustPaths,
  ];

  return paths.map((path) => new URL(path, site).toString());
}
