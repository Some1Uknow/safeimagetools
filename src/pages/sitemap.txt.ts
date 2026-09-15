import type { APIRoute } from "astro";
import { getSitemapUrls } from "../../lib/sitemap";

export const prerender = true;

export const GET: APIRoute = ({ site }) => {
  if (!site) {
    throw new Error("Astro site URL is required to generate sitemap.txt.");
  }

  return new Response(`${getSitemapUrls(site).join("\n")}\n`, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
};
