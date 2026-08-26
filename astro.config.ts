import { defineConfig } from "astro/config";
import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import { getIndexableToolDefinitions, validateToolDefinitions } from "./lib/tools";

const site = process.env.PUBLIC_SITE_URL ?? "http://localhost:4321";
validateToolDefinitions();
const canonicalPaths = new Set([
  "/",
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
      namespaces: {
        news: false,
        xhtml: false,
        image: false,
        video: false,
      },
    }),
  ],
});
