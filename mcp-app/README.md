# iLoveIMG ChatGPT MCP — V1 direct image output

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

Run the full local tool smoke matrix with `pnpm test`. It exercises every registered MCP tool, all website filter presets, all resize modes, all output formats, rotation modes, annotation primitives, and batch output staging.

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
