# SafeImageTools ChatGPT MCP — V1 direct image output

This is the actual MCP server prototype, separate from the static Astro website.

Tools are registered in `tools/index.mjs`. Each tool owns its definition, input schema, and execution logic; shared image input, Sharp processing, output staging, and ChatGPT materialization live in `lib/`.

## What it proves

- A real Streamable HTTP MCP endpoint at `/mcp`.
- A file-aware tool using `_meta["openai/fileParams"]`.
- Server-side equivalents of the current website workflows: compression, resize, crop, square output, format conversion, rotation, flip, adjustments, filters, text, drawing, shapes, and batch transforms.
- Host-native image output plus persistent preview and download links.

It intentionally has no AI provider, credits, account system, or persistent image storage. This V1 is the smallest direct-output lane: the user uploads through ChatGPT's normal `+` control, the server fetches the temporary file URL, transforms it, and returns a short-lived result resource plus a shared inline result card. AI operations can be added as separate, explicitly named server tools later.

## Adding another tool

Create one module in `tools/` that exports `{ definition, inputSchema, execute }`, then add that module to the array in `tools/index.mjs`. The HTTP router, file download contract, temporary output store, resource reads, and ChatGPT materialization stay unchanged. Reusable behavior belongs in `lib/` rather than being copied into individual tools.

## Run

```bash
cd mcp-app
pnpm install --ignore-workspace
pnpm start
```

Run the local tool smoke matrix and pixel regression suite with `pnpm test`. It exercises every registered MCP tool, all website filter presets, all resize modes, all output formats, rotation modes, annotation primitives, and batch output staging.

Run `pnpm test:http` to launch an isolated real server and verify discovery, initialization, tool calls, resource delivery, and matching inline/preview/download image bytes. `pnpm test:pixels` runs the 38 output regressions separately, including partial inversion/sepia, alpha preservation, crop/rotation/flip coordinates, exact dimensions, file formats, compression size, invalid inputs, and a 12-megapixel input.

Validate the standard Streamable HTTP handshake and tool schemas with the official Inspector before exposing a deployment:

```bash
npx -y @modelcontextprotocol/inspector@latest --cli http://localhost:8787/mcp --method tools/list --format json --strict
```

The server listens at `http://localhost:8787/mcp`.

For ChatGPT Developer Mode, expose the server over HTTPS and use the public URL ending in `/mcp`. Each result includes native image content, a materializable resource link, and a plain download URL without opening a separate app iframe.

After changing the server discovery or tool metadata during development, disconnect and reconnect the ChatGPT app once so ChatGPT refreshes its cached server discovery.

Example requests:

- `Convert this image to WebP`
- `Resize this to 1200x628 JPG`
- `Make this square without cropping`
- `Crop this to a 512x512 PNG`
- `Compress this to 50KB`

## UX contract

- No separate editor or browser screen opens for the main transform call.
- The input is a normal ChatGPT attachment.
- The output is staged on disk for 24 hours by default and returned as native image content, a materializable resource link, and a plain forced-download URL.
- The server never persists the input; staged output is bounded to 100 items and expires automatically. Set `OUTPUT_DIRECTORY` to a persistent production volume. `OUTPUT_TTL_MS` controls retention (24 hours by default), and `OUTPUT_MAX_ITEMS` controls the bound (100 by default).
- The tool result always contains a temporary download resource link as the fallback.

The public tunnel used for local testing is temporary and should not be treated as a production deployment.

## Railway production shape

Deploy this package as its own Railway service with the repository root directory set to `/mcp-app`. Use `pnpm install --frozen-lockfile` as the build command and `pnpm start` as the start command. Railway injects `PORT`; the server must listen on it.

Attach a persistent Railway volume at `/data` and set `OUTPUT_DIRECTORY=/data/outputs`. The output store is intentionally temporary: keep `OUTPUT_TTL_MS=86400000` and bound the number of staged results with `OUTPUT_MAX_ITEMS`. Set `PUBLIC_BASE_URL` to the stable HTTPS origin used by ChatGPT, for example `https://mcp.iloveimg.fun`.

Configure `/health` as the Railway healthcheck before connecting ChatGPT. Run the MCP Inspector and the HTTP integration suite against the staging domain before promoting the same tested commit to production.
