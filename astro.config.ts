import { defineConfig } from "astro/config";
import react from "@astrojs/react";
import tailwindcss from "@tailwindcss/vite";
import { applyVercelPreviewDefaults } from "./lib/build-environment";
import { validateToolDefinitions } from "./lib/tools";
import { localeDefinitions } from "./lib/i18n/locales";

const localSiteUrl = "http://localhost:4321";

applyVercelPreviewDefaults(process.env);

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
    throw new Error("PUBLIC_SITE_URL must be a valid absolute URL, such as https://safeimagetools.com.");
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

export default defineConfig({
  site,
  output: "static",
  trailingSlash: "never",
  i18n: {
    defaultLocale: "en",
    locales: localeDefinitions.map((locale) => locale.code),
    routing: {
      prefixDefaultLocale: false,
    },
  },
  build: {
    format: "file",
    // Keep the small shared styles available before first paint to avoid a stylesheet round trip.
    inlineStylesheets: "always",
  },
  vite: {
    // A production build must not replace a running dev server's optimized React modules.
    cacheDir: isProductionBuild ? "node_modules/.vite-build" : "node_modules/.vite-dev",
    resolve: { dedupe: ["react", "react-dom"] },
    plugins: [tailwindcss()],
  },
  integrations: [react()],
});
