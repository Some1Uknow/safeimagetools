import { defineConfig } from "astro/config";
import react from "@astrojs/react";
import sitemap, { ChangeFreqEnum } from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import { getIndexableToolDefinitions, validateToolDefinitions } from "./lib/tools";

const localSiteUrl = "http://localhost:4321";

function resolveSiteUrl(isProductionBuild: boolean): string {
  const configuredSiteUrl = process.env.PUBLIC_SITE_URL?.trim();

  if (!configuredSiteUrl) {
    if (isProductionBuild) {
      throw new Error(
        "PUBLIC_SITE_URL is required for production builds so canonical URLs, robots.txt, and the sitemap use the real site origin.",
      );
    }

    console.warn(
      `[seo] PUBLIC_SITE_URL is not set. Using ${localSiteUrl} for local development only.`,
    );
    return localSiteUrl;
  }

  let siteUrl: URL;
  try {
    siteUrl = new URL(configuredSiteUrl);
  } catch {
    throw new Error("PUBLIC_SITE_URL must be a valid absolute URL, such as https://example.com.");
  }

  if (!["http:", "https:"].includes(siteUrl.protocol)) {
    throw new Error("PUBLIC_SITE_URL must use http or https.");
  }
  if (siteUrl.pathname !== "/" || siteUrl.search || siteUrl.hash) {
    throw new Error("PUBLIC_SITE_URL must contain only the site origin, without a path, query, or hash.");
  }
  if (isProductionBuild && ["localhost", "127.0.0.1", "::1"].includes(siteUrl.hostname)) {
    throw new Error("PUBLIC_SITE_URL cannot use a localhost address for production builds.");
  }

  return siteUrl.origin;
}

const isProductionBuild = process.argv.includes("build") || process.env.VERCEL === "1";
const site = resolveSiteUrl(isProductionBuild);
validateToolDefinitions();
const canonicalPaths = new Set([
  "/",
  "/about",
  "/privacy",
  "/contact",
  ...getIndexableToolDefinitions().map((tool) => `/${tool.slug}`),
]);

export default defineConfig({
  site,
  output: "static",
  trailingSlash: "never",
  build: {
    format: "file",
  },
  vite: {
    plugins: [tailwindcss()],
  },
  integrations: [
    react(),
    sitemap({
      filter: (page) => {
        const pathname = new URL(page).pathname.replace(/\/$/, "") || "/";
        return canonicalPaths.has(pathname);
      },
      serialize: (item) =>
        item.url === `${site}/compress-image`
          ? { ...item, changefreq: ChangeFreqEnum.DAILY }
          : item,
      namespaces: {
        news: false,
        xhtml: false,
        image: false,
        video: false,
      },
    }),
  ],
});
