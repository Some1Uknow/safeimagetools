# SafeImageTools OpenAI plugin submission handoff

This note tracks the public OpenAI plugin submission work for the package in
`plugins/iloveimg-chatgpt/`. It is preparation material, not a publication
confirmation.

## Ready in source

- Production MCP endpoint: `https://mcp.iloveimg.fun/mcp`
- Production health endpoint: `https://mcp.iloveimg.fun/health`
- Listing pages: `https://safeimagetools.com`, `/contact`, `/privacy`, and `/terms`
- Portable package manifests: `plugin.json` and `mcp.json`
- No root `.app.json`, credentials, or private app binding in the public bundle
- Square PNG logo and composer icon copied from the existing SafeImageTools brand asset
- Exactly five positive and three negative MCP review cases
- All 11 tools advertise explicit annotations. Each transform fetches the
  user-supplied file URL and stages a temporary output artifact, so the current
  production source declares `readOnlyHint: false`, `openWorldHint: true`, and
  `destructiveHint: false`.

## Evidence already available

- The live service returned HTTP 200 for `/health`.
- The production MCP Inspector scan listed all 11 tools.
- A production `resize_image` smoke test produced an inline `image/png` URL and
  a separate attachment URL; both returned the same non-empty bytes.
- The local tool matrix and HTTP integration suite pass after the submission
  preparation changes.

## Required portal work still belongs to the publisher

1. Select the verified developer/business identity and complete any required
   policy attestations.
2. Upload the ZIP and connect/scan `https://mcp.iloveimg.fun/mcp`.
3. When the portal generates the domain challenge token, set
   `OPENAI_APPS_CHALLENGE_TOKEN` on Railway, redeploy, then run Verify Domain.
4. Run the eight review cases in the portal and record Passed/Failed/Blocked
   evidence from actual ChatGPT interactions.
5. Supply a real reviewer-accessible demo recording URL. A script, screenshot,
   or local-only video does not satisfy this requirement.
6. Review the saved listing, review cases, annotation values/justifications,
   countries, and commerce declaration. Submit for review only when complete.
7. After OpenAI approval, perform the final Publish action manually.

The package is intentionally stopped before final publication. The
`review.demo_recording_url` field is omitted until a real recording is hosted,
and the domain challenge token is not committed or exposed in source.

## Compatibility decision — 19 October 2026

Use the existing package identifier `iloveimg-chatgpt`, connection key `iloveimg`, server identity `iloveimg-image-transform`, widget resource URI and production endpoint. These are stable technical identifiers; visible branding is SafeImageTools. Version 1.0.2 updates listing copy/icons without a new connection namespace. The alternate `plugins/safeimagetools-chatgpt/` rename draft was removed during the 19 October cleanup; use only the stable-identity bundle above.

The website build no longer depends on either plugin bundle. MCP package checks validate the existing-identity update separately. Portal attestations, actual ChatGPT review cases and final publication still require the publisher; do not claim those actions were completed by source validation.
