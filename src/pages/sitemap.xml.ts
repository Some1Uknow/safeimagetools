import type { APIRoute } from "astro";
import { getIndexableToolDefinitions } from "../../lib/tools";

export const prerender = true;

const trustPaths = ["/about", "/privacy", "/contact", "/brand", "/terms"] as const;
const guidePaths = [
  "/guides",
  "/guides/image-aspect-ratios",
  "/guides/crop-vs-resize",
] as const;

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export const GET: APIRoute = ({ site }) => {
  if (!site) {
    throw new Error("Astro site URL is required to generate sitemap.xml.");
  }

  const paths = [
    "/",
    ...getIndexableToolDefinitions().map((tool) => `/${tool.slug}`),
    ...guidePaths,
    ...trustPaths,
  ];

  const entries = paths
    .map((path) => {
      const url = escapeXml(new URL(path, site).toString());
      return [
        "  <url>",
        `    <loc>${url}</loc>`,
        "  </url>",
      ].join("\n");
    })
    .join("\n");

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    entries,
    "</urlset>",
    "",
  ].join("\n");

  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
    },
  });
};
