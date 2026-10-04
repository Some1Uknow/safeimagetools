import { buildSync } from "esbuild";
import { fileURLToPath } from "node:url";

export const RESULT_WIDGET_URI = "ui://iloveimg/results-v5.html";
export const RESULT_WIDGET_MIME = "text/html;profile=mcp-app";

// Bundle the official bridge locally: no CDN, extra origins, or handwritten RPC.
const script = buildSync({
  entryPoints: [fileURLToPath(new URL("../web/result.mjs", import.meta.url))],
  bundle: true, write: false, format: "iife", platform: "browser", minify: true,
}).outputFiles[0].text.replaceAll("</script", "<\\/script");

export function resultWidgetResource(publicBaseUrl) {
  const origin = new URL(publicBaseUrl).origin;
  return {
    uri: RESULT_WIDGET_URI,
    mimeType: RESULT_WIDGET_MIME,
    text: `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>
:root{color-scheme:light dark;font:14px system-ui,sans-serif}body{margin:0;padding:12px}#results{display:grid;gap:16px}section{border:1px solid color-mix(in srgb,currentColor 15%,transparent);border-radius:12px;padding:12px}img{display:block;width:100%;max-height:360px;object-fit:contain;border-radius:6px}p{margin:12px 0 4px;overflow-wrap:anywhere}small{opacity:.65}button{display:block;margin-top:12px;padding:9px 16px;border:1px solid color-mix(in srgb,currentColor 25%,transparent);border-radius:8px;background:transparent;color:inherit;font:inherit;cursor:pointer}button:disabled{opacity:.5;cursor:wait}#status:empty{display:none}
</style></head><body><div id="results"></div><p id="status" role="status">Processing your image…</p><script>${script}</script></body></html>`,
    _meta: {
      ui: { prefersBorder: true, domain: origin, csp: { resourceDomains: [origin], connectDomains: [] } },
      "openai/widgetDomain": origin,
      "openai/widgetCSP": { resource_domains: [origin], connect_domains: [] },
      "openai/widgetPrefersBorder": true,
      "openai/widgetDescription": "Read-only finished image preview with a download button. Transformations are already complete; no user configuration is needed.",
    },
  };
}
