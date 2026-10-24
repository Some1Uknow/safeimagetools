# Download format contract

Editing tools preserve JPG, PNG and WebP input formats in the actual downloaded bytes, MIME type and filename. Only conversion tools expose target-format choices. Internal canvas previews and AI render artifacts may use PNG, but the download must follow the source format.

A JPEG cutout that needs transparency downloads as PNG. PNG and WebP cutouts retain their format and alpha. Opaque background replacement and blur preserve JPEG as well. Unsupported browser encoders must show an error rather than silently output another format.

Use `lib/output-format.ts` for new download implementations. Keep the source format through cropping, resize/compression chaining and restored AI sessions. Never rename an extension without encoding the actual bytes. Metadata removal and redaction must still remove private metadata.

`tests/e2e/format-contract.spec.ts` generates JPG, PNG and WebP cases from the complete tool catalogue and bulk tool registry, inspects actual downloaded bytes using Sharp, and checks filenames and ZIP contents. Converter pages are checked using their supported input and target formats. AI tests mock local provider responses and exercise preview and HD exports without real billing or credits. Gemini removal uses the known watermarked fixture encoded in all three formats because unwatermarked images must be rejected.

New operations require an explicit test runner; the matrix fails rather than skipping them. New ordinary tool definitions may not set a fixed resize format. Run `pnpm test:logic`, build locally, then `pnpm test:formats`. The standard Playwright suite also includes this matrix.
