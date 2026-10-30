export function publicOpenApiDocument(origin: string) {
  return {
    openapi: "3.1.0",
    info: {
      title: "SafeImageTools public resources",
      version: "1.0.0",
      description:
        "SafeImageTools is a browser image-tools site. Ordinary crop, resize, compress, and convert tools run on the visitor's device. There is no public file-processing REST API and no GraphQL API. ChatGPT image transforms use the MCP server at https://mcp.iloveimg.fun/mcp. Website /api/* routes are session-authenticated for the browser app and are not part of this document. A 429 from those routes may include Retry-After.",
      contact: {
        name: "Sekora Studios",
        email: "safeimagetools@proton.me",
        url: `${origin}/contact`,
      },
    },
    servers: [{ url: origin, description: "SafeImageTools website" }],
    paths: {
      "/": {
        get: {
          operationId: "getHomepage",
          summary: "Homepage",
          description: "HTML for browsers. Accept: text/markdown returns a Markdown version of the same page, with Vary: Accept.",
          responses: {
            "200": {
              description: "Homepage HTML or Markdown",
              content: {
                "text/html": { schema: { type: "string" } },
                "text/markdown": { schema: { type: "string" } },
              },
            },
          },
        },
      },
      "/llms.txt": {
        get: {
          operationId: "getLlmsTxt",
          summary: "Agent briefing",
          description: "Plain-text catalogue of tools, privacy notes, and policy links.",
          responses: {
            "200": {
              description: "llms.txt",
              content: { "text/plain": { schema: { type: "string" } } },
            },
          },
        },
      },
      "/developers": {
        get: {
          operationId: "getDevelopers",
          summary: "Developer and agent notes",
          description: "Human-readable page describing public discovery files and the separate ChatGPT MCP server.",
          responses: {
            "200": {
              description: "Developers page",
              content: { "text/html": { schema: { type: "string" } } },
            },
          },
        },
      },
      "/sitemap.xml": {
        get: {
          operationId: "getSitemap",
          summary: "XML sitemap",
          description: "Indexable URLs with lastmod dates.",
          responses: {
            "200": {
              description: "Canonical URL inventory",
              content: { "application/xml": { schema: { type: "string" } } },
            },
          },
        },
      },
      "/openapi.json": {
        get: {
          operationId: "getOpenApi",
          summary: "This OpenAPI document",
          responses: {
            "200": {
              description: "OpenAPI 3.1 document",
              content: { "application/json": { schema: { type: "object" } } },
            },
          },
        },
      },
    },
  };
}
