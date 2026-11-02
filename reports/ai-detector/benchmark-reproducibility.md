# AI-detector benchmark reproducibility

Date: 2026-11-02
Branch: `staging`
Status: harness verified against two models; exploratory dataset caveats remain

This document describes the reproducible benchmark harness for the AI
detector, the exact commands needed to rerun it, and the verification evidence
that it reproduces previously recorded results bit-for-bit. It is benchmark
infrastructure only: no detector code, model weights, thresholds, calibration
constants or production assets changed.

## 1. What changed

| File | Purpose |
|---|---|
| `lib/ai-detector-benchmark.ts` | Pure, testable benchmark logic: profile validation, hashing, geometry, normalization, aggregation, metrics, metadata. No `sharp` or ONNX imports. |
| `scripts/benchmark-ai-detector.mjs` | CLI runner. Profile-driven; verifies model bytes, SHA-256 and ONNX contract before inference. |
| `scripts/detector-profiles/detectra-v3-vits16-384.json` | Production profile mirroring the pinned constants in `lib/ai-detector.ts`. |
| `scripts/detector-profiles/community-forensics-frontier-2026-08.json` | Frontier profile matching the publisher's `config.json` and `calibrator.json`. |
| `scripts/collect-genuine-controls.mjs` | Reproducible, licence-filtered genuine-control collector (Wikimedia Commons). |
| `tests/ai-detector-benchmark.test.ts` | 12 regression tests covering identity, rejection paths, metrics, geometry, intervals and metadata. |
| `package.json` | `test:logic` now includes the new test file. |

Previously the runner hard-coded the production model's byte count, SHA-256 and
calibration constants. That made any second model impossible to score without
editing the script, which is exactly how the earlier Frontier run lost its
provenance. Profiles remove that failure mode.

## 2. Profile contract

A profile is a JSON document validated before any model bytes are read.
Unknown policies, malformed hashes, duplicated variant names and inconsistent
thresholds are rejected up front.

```json
{
  "schemaVersion": 1,
  "id": "detectra-v3-vits16-384",
  "model": {
    "name": "...",
    "repository": "owner/repo",
    "revision": "<40-hex commit>",
    "artifact": "model.onnx",
    "sha256": "<64-hex>",
    "bytes": 43684258
  },
  "onnx": {
    "inputName": "pixel_values",
    "outputName": "logit",
    "inputShape": [1, 3, 384, 384],
    "inputType": "float32",
    "outputShape": [1, 1],
    "outputType": "float32"
  },
  "preprocessing": {
    "resize": { "mode": "shortest-edge", "edge": 440, "interpolation": "bilinear" },
    "crop": { "mode": "center", "size": 384 },
    "normalization": {
      "mean": [0.485, 0.456, 0.406],
      "std": [0.229, 0.224, 0.225],
      "divisor": 255
    }
  },
  "calibration": { "method": "sigmoid-linear", "slope": 1.121656, "intercept": 0.506874 },
  "thresholds": { "low": 0.35, "high": 0.65 },
  "variants": [ "... center, global, multi-crop ..." ],
  "experiments": { "five-region-mean": { "...": "..." } }
}
```

Invariants enforced by `validateDetectorProfile`:

- `onnx.inputShape` must be NCHW with three channels and spatial dimensions
  equal to `preprocessing.crop.size`.
- `0 < thresholds.low < thresholds.high < 1`.
- A `five-region-mean` variant must use `mean-logit` aggregation and reference a
  defined experiment; other policies must use `single-logit`.
- Region order must list exactly five distinct named regions.

`profileHash()` hashes the *normalized* profile with sorted keys, so adding
whitespace or reordering fields does not change the config hash.

## 3. Reproduction commands

The harness is a normal Node script. No build step is required.

```bash
# Detectra (production) — 85-image strict manifest
node --experimental-strip-types scripts/benchmark-ai-detector.mjs \
  --profile scripts/detector-profiles/detectra-v3-vits16-384.json \
  --manifest ~/Downloads/AI-detector-benchmark/manifest-strict.json \
  --model    ~/Downloads/AI-detector-benchmark/model.onnx \
  --output   ~/Downloads/AI-detector-benchmark/results-detectra-strict-reproduced.json

# Frontier
node --experimental-strip-types scripts/benchmark-ai-detector.mjs \
  --profile scripts/detector-profiles/community-forensics-frontier-2026-08.json \
  --manifest ~/Downloads/AI-detector-benchmark/manifest-strict.json \
  --model    ~/Downloads/AI-detector-benchmark/frontier.onnx \
  --output   ~/Downloads/AI-detector-benchmark/results-frontier-strict-reproduced.json
```

The pnpm aliases are equivalent:

```bash
pnpm benchmark:ai-detector -- --profile <profile.json> --manifest <manifest.json> \
  --model <model.onnx> --output <results.json>
```

`--output` also writes a sibling `.csv` with one row per image per variant.

### What the runner verifies before inference

1. Profile parses and validates.
2. Manifest parses; every entry has a `filename` and a binary `label`.
   Attribution (`source`, `provenance`, `license`, `originalImageGroup`) is
   optional so internal regression fixtures can run; missing values are
   replaced with explicit placeholders and counted in
   `manifest.audit.entriesMissingFields`, which is `0` for a fully attributed
   scientific manifest. The runner also warns on stderr.
3. Model byte length equals `model.bytes` (checked first, so a truncated
   download is not reported as a checksum failure).
4. Model SHA-256 equals `model.sha256`.
5. The ONNX session exposes the declared input/output names, tensor types and
   compatible shapes.
6. Decoded image SHA-256 values are unique across the manifest; a duplicate
   aborts the run rather than double-counting a sample.

### Metadata emitted

Every results file records: repository, revision, artifact name, SHA-256 and
byte count; profile path and normalized-profile hash; manifest path, SHA-256,
sample counts, group count and per-category counts; Node/platform/arch; the
pinned `onnxruntime-node` and `sharp` versions read from `package.json`;
execution provider and graph-optimization level; preprocessing, calibration,
thresholds and per-variant geometry; session create and warmup timings.

## 4. Verification: Frontier reproduces exactly

The earlier Frontier results were produced by a harness that no longer exists
and could not be rerun. The new runner was pointed at the same manifest and the
same model file, and every per-image value was compared.

| Check | Result |
|---|---|
| Rows compared | 255 (85 images × 3 variants) |
| `rawLogit` identical | 255 / 255 |
| `probabilityRaw` identical | 255 / 255 |
| `probabilityCalibrated` identical | 255 / 255 |
| `assessment` identical | 255 / 255 |
| `regionLogits` identical (multi-crop) | 255 / 255 |
| Maximum absolute difference | 0 |
| Confusion matrices identical | yes, all three variants |

Reproduced summaries:

| Variant | TP | FP | TN | FN | Balanced acc. | AI recall | Genuine FPR | Mean latency |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| center | 29 | 13 | 43 | 0 | 88.39 % | 100.00 % | 23.21 % | 75.8 ms |
| global | 26 | 16 | 40 | 3 | 80.54 % | 89.66 % | 28.57 % | 76.1 ms |
| multi-crop | 27 | 3 | 53 | 2 | 93.87 % | 93.10 % | 5.36 % | 381.2 ms |

Latency differs from the original record (74.1 / 74.1 / 370.4 ms) because it
measures wall-clock inference on a different machine load. It is not part of
the reproduction claim.

## 5. Verification: Detectra production regression

The production profile must reproduce the deployed detector's recorded
results, otherwise the refactor silently changed behaviour.

| Check | Result |
|---|---|
| Rows compared | 255 |
| `rawLogit`, `probabilityCalibrated`, `assessment` identical | 255 / 255 |
| Maximum absolute difference | 0 |
| Confusion matrices identical | yes, all three variants |

Reproduced summaries:

| Variant | TP | FP | TN | FN | Balanced acc. | AI recall | Genuine FPR |
|---|---:|---:|---:|---:|---:|---:|---:|
| center | 11 | 4 | 52 | 18 | 65.39 % | 37.93 % | 7.14 % |
| global | 11 | 4 | 52 | 18 | 65.39 % | 37.93 % | 7.14 % |
| multi-crop | 16 | 3 | 53 | 13 | 74.91 % | 55.17 % | 5.36 % |

## 6. Metric definitions

The binary rule is deliberately conservative:

- `ai-like` when `probabilityCalibrated >= high` (0.65).
- `real-like` when `probabilityCalibrated <= low` (0.35).
- everything else is `inconclusive` and is **not** a positive.

Headline counts treat abstentions as negatives. Because that hides cost in one
direction, every report also carries:

- `inconclusive`: count, rate, and AI/genuine split;
- `selective`: coverage and accuracy over decided samples only;
- `abstentionBounds`: the range the metric would take if every abstention were
  resolved to the opposite label.

Per-category and per-generator summaries are produced automatically. Each
genuine category reports `genuineFalsePositiveRate` with a Wilson 95 %
interval. A category with zero false positives still reports a non-zero upper
bound; for example 0/25 gives `[0, 13.3 %]`, which is why a small category
cannot support a "0 % FPR" claim.

## 7. Genuine-control dataset

The expanded genuine set is collected by `scripts/collect-genuine-controls.mjs`
from Wikimedia Commons. Selection uses only:

- category membership,
- file-level licence (CC0, public domain, CC BY, CC BY-SA, GPL, LGPL, MIT,
  Apache, BSD; anything non-commercial, no-derivatives, fair-use or non-free is
  rejected),
- minimum image dimensions per category,
- content de-duplication by Commons `sha1`.

Detector output is never consulted, so the set cannot be cherry-picked by
score. Images are stored outside Git under
`~/Downloads/AI-detector-benchmark/genuine-expanded/<category>/`; only the
manifest and this collector are versioned. Each manifest entry records the
source page, creator/credit/date/description provenance, licence, original
image group, original URL, retrieval URL, original Commons SHA-1, downloaded
SHA-256, byte size and decoded dimensions.

The collector traverses immediate subcategories because several Commons
"featured picture" and screenshot categories are containers with few direct
files. It retries throttled requests with exponential backoff and skips a
failing subcategory instead of aborting the run. At the end it deletes files in
the output directory that are not in the manifest, so the directory and the
manifest cannot diverge.

The expanded set is deliberately **separate** from the 85-image exploratory
manifest. It is not merged into that manifest and does not replace it. Results
on it are reported in `reports/ai-detector/genuine-controls-expanded.md`.

## 8. Tests

```bash
node --experimental-strip-types --test tests/ai-detector-benchmark.test.ts
```

Covers: production profile constants versus `lib/ai-detector.ts`; Frontier
identity and calibration; SHA/size rejection; invalid profile rejection;
confusion-matrix accounting; inconclusive and abstention accounting;
per-category Wilson intervals; mean-of-logits aggregation and crop geometry;
preprocessing parity with the deployed detector; metadata completeness; and
pinned (non-floating) benchmark dependencies.

The live-model golden test remains skipped unless
`AI_DETECTOR_GOLDEN_MANIFEST` and `AI_DETECTOR_MODEL_PATH` are set.

## 9. Limitations

- Reproduction is exact on this machine with the pinned dependencies. ONNX
  runtime or `sharp` upgrades can change floating-point results and must be
  treated as a new environment.
- Image decoding and resizing use Node `sharp` bilinear sampling, a
  deterministic approximation of browser Canvas 2D. No browser/WASM parity was
  measured.
- The 85-image exploratory manifest is small and not generator-disjoint. The
  expanded genuine controls fix the *genuine* side's category coverage; they do
  not fix AI-generator coverage.
- Confidence intervals remain wide at 25 samples per category. They narrow
  conclusions; they do not create significance.
- The harness records provenance but does not enforce that a manifest's entries
  are legally usable. That review remains a human step.

## 10. Reproducing from scratch

1. Install dependencies with the lockfile: `pnpm install --frozen-lockfile`.
2. Obtain the model artifact from the repository and revision in the profile.
3. Confirm `sha256sum <model>` matches `model.sha256`.
4. Collect or obtain the manifest; confirm its SHA-256 if comparing to a
   published run.
5. Run the command in Section 3.
6. Compare the emitted `configHash`, `manifest.sha256` and per-image
   `rawLogit` values, not just the summary table.
