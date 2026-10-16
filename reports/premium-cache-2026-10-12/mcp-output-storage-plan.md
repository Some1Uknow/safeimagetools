# MCP output storage — investigation and deferred plan

No MCP implementation changed. Premium production setup takes priority.

## Current behavior

`mcp-app/lib/image-result.mjs` always stages transformed bytes in `outputStore`. `output-store.mjs` writes local `.bin` and metadata files with a default 24-hour TTL and 100-item cap. The widget loads `/outputs/{id}` and downloads through the host’s resource-link download helper, falling back to the server download URL. The tool also returns an inline image, but no generated host file ID is recorded. Our source must therefore remain available when the host fetches the link.

ChatGPT may retain displayed content, but this code does not establish a durable workspace copy that can replace our output endpoint. OpenAI’s optional file APIs describe user-selected uploads/library access and temporary URLs for authorized file IDs; availability varies. They do not establish automatic persistence of every external resource link. [Official file API reference](https://developers.openai.com/plugins/reference#file-apis).

## Follow-up after launch

1. Test whether a real generated output can be handed to supported host storage and obtain its own output file ID. Do not reuse the original input ID for a transformed image, or assume user-selected upload APIs accept automatic generated files.
2. Verify downloads, conversation reopening, follow-up attachment and mobile behavior after the original output URL expires and after our service restarts. Compare dimensions and byte hashes.
3. Only remove server staging when a documented, tested host handoff covers the supported clients. Otherwise keep bounded temporary storage and shorten retention only after testing delayed downloads.
4. Feature-detect host support and retain the current URL fallback for other MCP clients. Avoid large base64 previews without measuring network/RAM costs.
5. Profile idle Node/Sharp memory separately. Railway’s observed MCP memory charges dominate its output-storage charges; removing temporary files alone does not remove the warm-process RAM bill.

Acceptance: original output downloadable after origin removal, correct file identity/bytes/dimensions, no cross-user access, supported-client fallback and bounded retention. No zero-storage assumption before those tests.
