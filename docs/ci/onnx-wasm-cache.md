# ONNX WASM build cache

Both staging and production CI cache only the optimized ONNX Runtime asyncify WASM and its manifest. All existing tests, site-output verification and deployment checks still run.

The exact cache key includes the original WASM and matching runtime glue hashes, ONNX package metadata, Binaryen version and executable hash, optimization flags, optimizer script hash, OS, architecture and Node major version. Unrelated application edits do not invalidate it. There are no broad restore keys.

On a hit, the script checks the source identity, manifest, optimized output checksum, WASM header, runtime validation and size below 25 MiB, then installs the cached output at the asset path emitted by the current build. Browser inference tests remain responsible for runtime behavior. The cache is not proof that inference is correct.

On a miss, the `-Oz --all-features --disable-compact-imports` optimizer runs and writes a manifest after the output. Astro must emit a fresh source asset before this step; calling the optimizer twice against an already modified dist file intentionally fails.

Local builds use the same cache under `.cache/onnx-wasm/` (gitignored). GitHub saves the exact key's directory after a successful job. No models, user images, secrets or environment-specific frontend builds are cached.

GitHub caches are branch-scoped: main's first run can be cold even after staging succeeds. Caches can also be evicted; a miss only costs time and never skips optimization. PR caches are not promoted to trusted main builds. Do not change these workflows to `pull_request_target` or relax cache permissions.

Corrupt entries are rejected and regenerated locally. GitHub cache entries are immutable: if rejection repeats on subsequent runs, delete that exact remote cache entry through GitHub Actions cache management (or bump the cache schema), then let a successful trusted run recreate it. Never accept a mismatched entry merely to avoid a cold build.

## Validation

- `node --test tests/onnx-wasm-cache.test.mjs`
- `node scripts/optimize-onnx-wasm.mjs --cache-key`
- Run the usual CI-configured `pnpm build:ci` twice, each starting with Astro's fresh output. Logs should show MISS then HIT.
- Verify the detector's actual WASM fallback using the optimized artifact.
- Inspect cold and warm GitHub run step durations; unchanged browser/test durations are expected. This change removes repeated optimization, not tests.

The earlier slow staging run 42636159805 spent about 14m33s optimizing WASM, while Astro itself took about eight seconds. Savings depend on runner speed and cache availability; do not report a fixed pipeline duration until measured.

## Compatibility guard

Binaryen 132 with unrestricted `--all-features` emits compact imports. The tested Chromium rejects that output unless an experimental flag is enabled; the standard detector fallback hid this pre-existing issue. Compact imports are now explicitly disabled, and both fresh and restored outputs must pass `WebAssembly.validate` before publication. No models, scoring or calibration changed. Browser fallback is also tested separately.
