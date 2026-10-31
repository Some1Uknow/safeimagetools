import type { APIRoute } from "astro";
import { publicOpenApiDocument } from "../../lib/public-openapi";

export const prerender = true;

export const GET: APIRoute = ({ site }) => {
  if (!site) {
    throw new Error("Astro site URL is required to generate openapi.json.");
  }
  return new Response(JSON.stringify(publicOpenApiDocument(site.origin), null, 2) + "\n", {
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
};
