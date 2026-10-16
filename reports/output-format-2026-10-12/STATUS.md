# Output format correction

PNG compression previously defaulted to WebP. Batch auto compression used the same mapping. Editor/crop/filter export did not reset format for a new uploaded image.

Defaults now preserve JPEG, PNG and WebP. PNG target-size compression retains PNG and alpha, resizing when needed because PNG ignores canvas quality. Editor settings reset per upload. Explicit converter targets remain unchanged. Unsupported WebP encoding fails rather than silently changing format; already-small WebP can pass through unchanged. Other formats such as GIF/SVG/AVIF are outside the supported same-format canvas export set and use PNG; animation preservation is not implemented.

Logic: 92 passed. Final browser matrix: 54 passed across Chromium, Firefox and WebKit, including explicit unsupported-WebP feedback and original-file pass-through. Filter export failures now render an error instead of leaving a silent button. Targeted lint and Astro build passed. Whole-root Astro check has an existing node:fs/promises glob typing error in tests/premium-router.test.ts; not caused by this fix. Browser regression covers six tools × JPEG/PNG/WebP and checks decoded bytes, filename, target size and PNG alpha. See tests/e2e/output-format.spec.ts.

Fix mirrored into isolated production candidate without copying unrelated editor/batch work. No deployment performed.

## Isolated production release

Base: latest live main 7f5d83b72f931262fe2f785b070cfe028c67b2a4; localization preserved. Release commit 22422753cb9a5366b37ea4bcfb10b27892f574b2 pushed to main. Six files only. Quality ceiling increased to 1; quality search 10 iterations and dimension search 10 rounds. Real 800×600 noisy-image fixtures produce 45–50 KB for a 50 KB cap on supported encoders. Complete isolated build passed: 55 logic, 12 SEO, 59 pages. Browser matrix: 63 passed. Premium/batch/MCP absent from release. Vercel production deployment dpl_GP773KhjMXbSxeWkqssrPKZUKS2A is READY and aliased to www.iloveimg.fun; metadata matches release commit. Live canonical-domain browser verification: 42 passed across Chromium and WebKit, including actual downloaded formats/filenames and 50 KB target checks. The older full Premium patch remains based on ecd9fa2 and must be rebased onto latest main before the later Premium release, preserving localization and this fix.
