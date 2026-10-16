# MCP validation — October 6, 2026

**Passing:** all 11 registered tools across 56 execution cases, 38 pixel regressions, and the HTTP integration suite. The complete run used the server's declared Node 22 runtime (v22.23.3); lint and whitespace checks also passed.

## Method

Dependencies were already installed. Installed a temporary Node 22 runtime, executed real Sharp transformations, and launched an isolated real MCP server for protocol checks. This exercises discovery, both supported initialization paths, tool listing/calls, widget resource reads, invalid file references, output/download GET and HEAD responses, and oversized-request handling. The HTTP test now decodes the actual returned image and requires matching inline/preview/download bytes.

The tool suite exercises all registered tools, every filter preset, resize modes, output formats, rotations, crops, compression targets, annotations, batch output, output persistence after restart, and expiry. The new pixel suite verifies effects rather than only successful image creation: partial inversion/sepia, grayscale channels, alpha preservation, exact dimensions, source pixel mapping for crop/rotation/flip, MIME encoding, compression size, invalid inputs, and a 12-megapixel source.

## Bugs found and fixed

The previous smoke and HTTP suites passed while five stronger cases failed:

- Inversion used a 50% threshold: values below it were ignored and values above it all used Sharp negate. The full-strength result also failed the expected RGB inversion reference. It now blends inversion at the requested intensity in sRGB and preserves alpha.
- Every positive sepia value used the same Sharp tint, so 25% and 100% produced identical pixels. It now applies the standard sepia matrix proportionally to the requested intensity.

All failing cases now pass and are included in the default MCP test command. Other website/MCP adjustment implementations remain separate; this run does not establish complete cross-engine pixel parity.

## Repeat

From `mcp-app/`, using Node 22:

```sh
npm test
npm run test:http
```

`npm run test:pixels` runs the 38 pixel regressions alone. The full temporary-runtime command used was:

```sh
npx --yes --package=node@22 -c 'node --version && node test-tools.mjs && node --test test-pixels.mjs && node test-http.mjs'
```

Evidence: [final Node 22 run](diagnostics/mcp-validation/node22-tests.txt), [failing regressions before the fix](diagnostics/mcp-validation/pixel-regressions-before-fix.txt).

## Scope

These results cover the local MCP server and real protocol/image processing. The fixes were subsequently deployed successfully to Railway production; see [deployment and live verification](mcp-production-deployment-2026-10-06.md). Installation and visual rendering inside a logged-in ChatGPT host were not exercised; the result widget resource contract was checked over MCP.
