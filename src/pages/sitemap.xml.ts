import type { APIRoute } from "astro";
import { getSitemapUrls } from "../../lib/sitemap";
import { getGuideDefinitions } from "../../lib/guides";

export const prerender = true;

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

  // The source dates describe edits to the English articles. Translations have
  // no independent modification dates in the guide inventory.
  const guideDates = new Map(getGuideDefinitions().map((guide) => [`/guides/${guide.slug}`, guide.updated]));
  const entries = getSitemapUrls(site)
    .map((url) => {
      const updated = guideDates.get(new URL(url).pathname);
      return [
        "  <url>",
        `    <loc>${escapeXml(url)}</loc>`,
        ...(updated ? [`    <lastmod>${escapeXml(updated)}</lastmod>`] : []),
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
