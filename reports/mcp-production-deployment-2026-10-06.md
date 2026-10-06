# MCP production deployment — October 6, 2026

**Railway deployment succeeded and live checks passed.**

- Project: iloveimg-mcp (`de0f4398-baa6-4d1a-8d8c-9a36b41fafff`)
- Service: iloveimg-mcp (`81c0c51a-c1e6-4f22-b588-abae0eb49897`)
- Environment: production (`f96d7dbe-6b7f-49ae-8249-fe747561357f`)
- Deployment: `be004221-7524-4294-b7b9-130557da088c`, final status SUCCESS
- [Railway deployment](https://railway.com/project/de0f4398-baa6-4d1a-8d8c-9a36b41fafff/service/81c0c51a-c1e6-4f22-b588-abae0eb49897?id=be004221-7524-4294-b7b9-130557da088c)
- Public MCP: https://mcp.iloveimg.fun/mcp

Uploaded an isolated 31-file snapshot of the tested MCP project. Local image data, node_modules, credentials, and unrelated website files were excluded. Existing Railway variables, volume, domains, and service configuration were retained. The plugin's endpoint remains unchanged.

Image pipeline SHA256: `6361644a1e4b67769b3d3d8a64ee0953c30e1bf1b3b1fc281d4c022cd32b0f68`.

## Verification

Before deployment: all 11 tools across 56 execution cases, 38 pixel regressions, and HTTP integration passed under Node 22.23.3. See [local validation](mcp-validation-2026-10-06.md).

After deployment: public health returned HTTP 200, MCP initialization succeeded, and the catalog listed 11 tools. Inversion at 25/50/75/100% and sepia at 25/100% matched the local reference exactly on a controlled color fixture derived from the site's public demo image. Fixture RGBA: `[100, 102, 120, 255]`; its color ensures ignored inversion would fail.

Full demo-image resize and compression also met requested dimensions, format and byte limits. Every tested result returned identical inline, preview and downloadable image bytes.

| Check | Output | Bytes | Reference pixels |
|---|---|---:|---|
| invert 25% | 1×1 png | 103 | Exact match |
| invert 50% | 1×1 png | 103 | Exact match |
| invert 75% | 1×1 png | 103 | Exact match |
| invert 100% | 1×1 png | 103 | Exact match |
| sepia 25% | 1×1 png | 103 | Exact match |
| sepia 100% | 1×1 png | 103 | Exact match |
| resize 120x80 | 120×80 png | 125 | Exact match |
| compress <=50KB | 1×1 jpeg | 323 | Exact match |
| public demo resize 320x240 | 320×240 png | 38674 | Not asserted; format/dimensions/size contract checked |
| public demo compress <=50KB | 1200×800 jpeg | 43376 | Not asserted; format/dimensions/size contract checked |

The initial complex-image comparison showed platform-dependent pixel differences between native Mac and Linux encodings. Exact regression math was therefore checked on the controlled color fixture without relaxing its pixel assertion. For full demo resize/compression, the asserted contracts are dimensions/format/byte limit and matching delivered bytes; cross-platform pixel equality is not claimed.

Evidence: [live checks](diagnostics/mcp-validation/production-verification.txt), [machine-readable results](diagnostics/mcp-validation/production-verification.json), [uploaded source hashes](diagnostics/mcp-validation/release-source-hashes.json).

This deployment covers the MCP server. It does not deploy the website changes or replace the plugin ZIP. The embedded ChatGPT host UI was not operated during this verification.
