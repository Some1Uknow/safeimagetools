# Batch 4D.4 — Frontier detector exploratory benchmark

Date: 2026-11-02
Branch: `staging` @ `2e9e24e`
Status: **exploratory / provisional — not production evidence**

This report verifies a locally produced benchmark of the
`Thermostatic/community-forensics-frontier-detector-2026-08` ONNX artifact
against the same 85-image strict manifest used for the Batch 4D.3 production
detector benchmark. No classifier code, thresholds, assets, or image files were
changed. Nothing was committed at the time of the audit.

All raw artifacts referenced here live outside the repository in
`~/Downloads/AI-detector-benchmark/` and were read in place.

## 1. Artifact identity

| Item | Value |
|---|---|
| Local file | `~/Downloads/AI-detector-benchmark/frontier.onnx` |
| Bytes | 43,778,110 |
| SHA-256 | `d75791ba2fa59146025d342cfaafa9ddeab24af117642a94f752ee4c1619375d` |
| Upstream file | `community_forensics_frontier_fp16.onnx` |
| Upstream LFS OID | `d75791ba2fa59146025d342cfaafa9ddeab24af117642a94f752ee4c1619375d` |
| HF repo | `Thermostatic/community-forensics-frontier-detector-2026-08` |
| HF repo revision | `16db135220b318d811b207db576d90368980b595` (last modified 2026-08-16) |
| Architecture | `vit_small_patch16_384` (21,811,969 F32 params) |
| Base model | `OwensLab/commfor-model-384@6076002bf0d9dd37537f965ee2f06f826c333b61` |

The local checkpoint is **byte-identical** to the published ONNX artifact:
size and SHA-256 both match the LFS object recorded by the Hub. This is a
verified match, not a filename inference.

**Recorded version is wrong.** `results-frontier-strict.json` stores
`model.version = "detectra-v3-vits16-384@d8709d3c39aa69ab862748badce0d4a06e90bf4c"`.
That is the *production* model identifier copied from `lib/ai-detector.ts`. The
artifact actually evaluated is the Thermostatic frontier model at revision
`16db1352…`. The `model.sha256` field is correct; only the human-readable
version string is mislabeled. Any future run must record the Hub repo and
commit explicitly.

## 2. Inference configuration

Publisher-declared configuration (`config.json` on the Hub):

| Field | Value |
|---|---|
| Input | 384 × 384 RGB |
| Resize | short edge → 440 px |
| Crop | center |
| Mean / std | ImageNet `[0.485, 0.456, 0.406]` / `[0.229, 0.224, 0.225]` |
| Rescale | 1/255 |
| Output | single raw logit |
| Raw boundary | `1.359375` |
| Calibrated threshold | `0.65` |
| Labels | `0 = real`, `1 = ai_generated` |

The benchmark's recorded preprocessing string matches these values. The
threshold is exactly equivalent: `sigmoid(1.359375 − 0.7403357915937764) =
0.65`. No row lies within 1e-6 of the raw boundary, so the two decision rules
cannot disagree.

### Pipeline definitions actually executed

- **center** — resize short edge to 440, center-crop 384, normalize.
- **global** — resize the whole image directly to 384 × 384.
- **multi-crop** — five regions taken from the *original decoded image*:
  a 50 %-side center crop plus four 50 %-side corner crops, each resized
  directly to 384. Aggregation is the **arithmetic mean of the five raw
  logits**; the maximum is not used.

Verified from the per-image rows: for all 85 multi-crop rows,
`mean(regionLogits) == rawLogit` to within 1e-9. The mean-of-logits claim is
confirmed, not merely asserted.

**Deviation from training preprocessing.** The five-crop pipeline does not use
the 440-px short-edge step. Each region is a 50 %-side crop resized to 384,
which is roughly a 2× zoom relative to the model's training distribution. This
is a material distribution shift and is the most likely explanation for both
its gains and its new failure mode (Section 6). The label "center plus four
corner crops" is accurate as a description of region placement but should not
be read as "the center pipeline plus four more".

## 3. Calibration provenance

Official `calibrator.json` retrieved from the Hub:

```json
{
  "candidate_id": "commfor_384",
  "final": {
    "intercept": -0.7403357915937764,
    "method": "bias",
    "raw_boundary": 1.359375,
    "slope": 1.0,
    "target_threshold": 0.65
  },
  "protocol": "aiblink-frozen-final-calibrator/0.1.0",
  "selection_role": "calibration",
  "test_role_opened": false
}
```

The benchmark recorded `a = 1`, `b = -0.7403357915937764`. This is an **exact
match** to the official slope and intercept — no substitution, no refitting,
no rounding drift.

Independent check across all 255 prediction rows:

- `|sigmoid(rawLogit) − probabilityRaw| < 1e-9` — 0 violations.
- `|sigmoid(1 × rawLogit − 0.7403357915937764) − probabilityCalibrated| < 1e-9` — 0 violations.

The recorded calibration was genuinely applied.

**Provenance gap.** The results file cites the calibrator as a *path string*
(`Thermostatic/…/calibrator.json`), not a repo revision or content hash. The
calibrator was fetched during this audit but the evaluated run did not pin it.
For any result intended to leave the exploratory stage, the calibrator must be
pinned by SHA-256 and revision alongside the model.

## 4. Independent recomputation

Recomputed from the per-image `label` and `probabilityCalibrated` fields using
`p ≥ 0.65` as the positive rule, with no reference to the stored summaries.

| Variant | TP | FP | TN | FN | Balanced acc. | AI recall | Genuine FPR | Precision | Inconclusive | Coverage |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| center | 29 | 13 | 43 | 0 | 88.39 % | 100.00 % | 23.21 % | 69.05 % | 4.71 % | 95.29 % |
| global | 26 | 16 | 40 | 3 | 80.54 % | 89.66 % | 28.57 % | 61.90 % | 8.24 % | 91.76 % |
| multi-crop | 27 | 3 | 53 | 2 | 93.87 % | 93.10 % | 5.36 % | 90.00 % | 7.06 % | 92.94 % |

All three matrices reproduce the stored `summary.confusionMatrix` and all
derived metrics **exactly**. Dataset accounting is consistent: 85 unique
groups, 29 AI / 56 genuine, 255 prediction rows (85 × 3 variants), no SHA-256
appearing under both labels, and the CSV contains 255 data rows split 85/85/85.

Wilson 95 % intervals for the headline five-crop numbers, given n = 29 and
n = 56:

| Metric | Point estimate | 95 % CI |
|---|---:|---:|
| AI recall (27/29) | 93.1 % | 78.0 – 98.1 % |
| Genuine FPR (3/56) | 5.36 % | 1.84 – 14.61 % |
| Genuine specificity (53/56) | 94.6 % | 85.4 – 98.2 % |

The intervals are wide enough that the difference between 5.36 % and the 5 %
target is not statistically meaningful.

## 5. Inconclusive handling — a real methodological defect

`assessProbability` labels `p ≥ 0.65` as `ai-like`, `p ≤ 0.35` as `real-like`,
and everything between as `inconclusive`. The summarizer, however, computes:

- `predictedAi = probabilityCalibrated >= 0.65`
- `trueNegative = real.filter(row => !predictedAi(row))`

So an inconclusive **genuine** image is counted as a true negative, and an
inconclusive **AI** image is counted as a false negative. Inconclusive cases are
therefore *not* excluded — they are silently coerced to "not AI". The earlier
Batch 4D.3 report's statement that "an inconclusive prediction is not silently
counted as a positive" is technically true but incomplete: the cost is hidden
in the negative direction.

Inconclusive counts by variant:

| Variant | Total | AI | Genuine |
|---|---:|---:|---:|
| center | 4 | 0 | 4 |
| global | 7 | 1 | 6 |
| multi-crop | 6 | 2 | 4 |

Sensitivity of the reported numbers:

| Variant | BA as reported (inconclusive → negative) | BA excluding inconclusive | AI n / genuine n after exclusion |
|---|---:|---:|---|
| center | 88.39 % | 87.50 % | 29 / 52 |
| global | 80.54 % | 80.43 % | 28 / 50 |
| multi-crop | 93.87 % | 97.12 % | 27 / 52 |

For five-crop, treating all four inconclusive genuine images as positive would
raise FPR from 3/56 (5.36 %) to 7/56 (12.50 %); treating both inconclusive AI
images as detected would raise recall from 93.1 % to 100 %. The honest
statement is a range, not a point: **five-crop FPR is between 5.4 % and 12.5 %
and recall between 93.1 % and 100 %, depending on how abstentions are scored.**

## 6. Five-crop error cases

### False positives (genuine predicted `ai-like`)

| File | Calibrated | Center | Global | Group |
|---|---:|---:|---:|---|
| `blur-face-result-1440.png` | 0.7186 | 0.094 | 0.980 | `repo-control` |
| `safeimagetools-wordmark.png` | 0.7435 | 0.019 | 0.046 | `repo-control` |
| `pwa-512x512.png` | 0.9800 | 0.994 | 0.935 | `repo-control` |

### False negatives (AI not predicted `ai-like`)

| File | Calibrated | Assessment | Center | Global | Group |
|---|---:|---|---:|---:|---|
| `ChatGPT Image May 23, 2026, 08_07_12 PM.png` | 0.6078 | inconclusive | 0.920 | 0.771 | `ai-group-009` |
| `ChatGPT Image Sep 20, 2026, 07_22_10 PM.png` | 0.4480 | inconclusive | 0.784 | 0.794 | `ai-group-012` |

Two observations matter more than the raw counts:

1. **All three false positives are repository-generated graphics, not
   photographs** — a redaction output, a wordmark, and an app icon. Two of them
   (`blur-face-result`, `wordmark`) are classified `real-like` by the center
   pipeline and only become positives under five-crop. The third
   (`pwa-512x512`) is a stable false positive across all three pipelines.
2. **Both five-crop false negatives were correctly detected by center and
   global** (0.92/0.77 and 0.78/0.79). Mean-of-logits aggregation *lost* two
   true detections that the simpler pipelines found. The five-crop gain is
   therefore not a uniform improvement; it trades two AI misses for a large
   reduction in photographic false positives.

All six inconclusive five-crop cases: the two AI files above, plus
`Augustus_Bronze_X23322_NAMAthens.jpg` (0.3547), `Residencia_Wurzburgo_…HDR.jpg`
(0.5250), `05-plant.jpg` (0.4218), and `og-image.png` (0.5705).

## 7. Control composition and subgroup FPR

The 56 genuine controls are not homogeneous. Splitting them is essential:

| Subgroup | n | center FPR | global FPR | multi-crop FPR |
|---|---:|---:|---:|---:|
| Wikimedia Commons photographs/art | 39 | 28.2 % | 23.1 % | **0.0 %** |
| Repository source photographs | 10 | 10.0 % | 30.0 % | **0.0 %** |
| Repository-generated graphics | 7 | 14.3 % | 57.1 % | **42.9 %** |
| **All photographic controls** | **49** | **24.5 %** | **24.5 %** | **0.0 %** |
| All genuine controls | 56 | 23.2 % | 28.6 % | 5.36 % |

The headline 5.36 % is entirely produced by three of seven synthetic
repository graphics. On the 49 actual photographs the five-crop pipeline
produced **zero** false positives, versus 24.5 % for the center/global
pipelines. That is the strongest signal in this dataset — and it is invisible
in the aggregate.

It must not be over-read. Seven graphics is a tiny, non-representative sample
of "non-photographic real content", and 0/49 has a Wilson upper bound of
roughly 7 %. The correct conclusion is that the five-crop FPR estimate is
*subgroup-dependent*, not that it is 5.36 % or 0 %.

## 8. Reproducibility — originally blocked, since resolved

> **Update, same day.** This gap is now closed. The benchmark harness was
> refactored to take model identity, preprocessing, calibration and thresholds
> from a validated profile instead of hard-coded constants, and both the
> Frontier and Detectra runs were re-executed from committed code with
> **255/255 rows bit-identical** to the recorded results. See
> `reports/ai-detector/benchmark-reproducibility.md`. The text below records the
> state of the audit before that change and is kept for history.

The intended command is the committed npm script:

```
pnpm benchmark:ai-detector -- \
  --manifest ~/Downloads/AI-detector-benchmark/manifest-strict.json \
  --model    ~/Downloads/AI-detector-benchmark/frontier.onnx \
  --output   ~/Downloads/AI-detector-benchmark/results-frontier-strict.json
```

**This command cannot reproduce the recorded results.** `scripts/benchmark-ai-detector.mjs`
hard-fails on both identity checks:

- it requires `AI_DETECTOR_MODEL_BYTES === 43_684_258`; the frontier file is
  43,778,110 bytes;
- it requires `AI_DETECTOR_MODEL_SHA256 === 1414b9aa…`; the frontier file is
  `d75791ba…`;
- and it computes calibrated probability with `A = 1.121656`,
  `B = 0.506874` from `lib/ai-detector.ts`, which would not produce the
  `b = -0.7403` values stored in the results.

The recorded run therefore used a locally modified copy of the script (or an
equivalent harness) that overrode the model hash, byte count, and calibration
constants. That copy is **not present**:

- no file in `~/Downloads/AI-detector-benchmark/` other than data and models;
- no reference to `frontier.onnx` in any of the 325 commits across all refs;
- working tree clean, no stash containing it.

The exact code path that produced these numbers is **unverified and
unrecoverable**. What *is* verified is that the stored rows are internally
consistent and arithmetically correct.

Reproduction metadata that was captured:

| Item | Value |
|---|---|
| Manifest SHA-256 | `fb7c84537464c0f5e63390878f0f87f087a2a01ecb1cff604b21795f4fa0b229` |
| Results SHA-256 | `6a29b62160e2a034f4c8767c047d0de1bc3503d7a87ef79d6e1e9d2bb9ace15c` |
| Node | v26.0.0 |
| pnpm | 10.27.0 |
| onnxruntime-node | 1.30.0 (CPU) |
| sharp | 0.35.5 |
| Session create / warmup | 173 ms / 82 ms |
| Mean latency (center / global / five-crop) | 74.1 / 74.1 / 370.4 ms |

Five-crop costs 5.0× the single-crop latency. The rows were produced by
`onnxruntime-node` on CPU; no browser/WASM parity was measured. Image decode
and resize use Node `sharp` bilinear sampling, which the results file itself
flags as a deterministic approximation of browser Canvas 2D.

## 9. Licensing

Three different licenses are in play and must not be conflated:

| Layer | License | Evidence |
|---|---|---|
| Frontier model repo / weights | **MIT** (declared) | Hub tag `license:mit`, `cardData.license`, `config.json: "license": "MIT"`, README "published under the MIT license" |
| Base model `OwensLab/commfor-model-384` | **MIT** | Hub tag and model card |
| Upstream code `JeongsooP/Community-Forensics` | **MIT** | GitHub repository metadata |
| Training dataset `Thermostatic/frontier-synthetic-images-2026` | **`other`** (source-specific) | Hub tag `license:other`; README: "Dataset licenses and terms remain those of their respective sources." |

**Repository license vs weight license.** The Hub repo contains inference code
(`scripts/run_final_commfor.sh`), configs, metadata, and the weights. The MIT
declaration is repo-wide and the README explicitly states the fine-tuned
release is MIT. There is, however, **no standalone `LICENSE` file** in the
repository — the grant exists only as a metadata tag plus README prose. That is
a common and generally accepted practice on the Hub, but it means a
redistributor cannot point to a canonical license text shipped with the
artifact.

**The ONNX file carries no embedded license metadata.** A string scan of
`frontier.onnx` surfaced no license, author, or copyright fields. Licensing
therefore travels with the repo, not the file. If the ONNX is redistributed
alone, the MIT notice must be attached manually.

**Commercial deployment.** MIT permits commercial use, modification, and
redistribution provided the copyright and permission notice are included, and
it disclaims warranty. On that basis the weights are commercially usable. Three
caveats remain, and this report does not constitute legal advice:

1. The training corpus is licensed `other`, with terms that "remain those of
   their respective sources." The publisher asserts MIT over the resulting
   weights but does not analyse whether every upstream image license permits
   commercial model use. That is unverified and should be reviewed before any
   commercial reliance.
2. No `LICENSE` text file ships with the repo, so the notice to reproduce is
   not packaged.
3. The model card states the detector is "a screening signal, not proof of
   provenance" and must not be the sole basis for accusations, moderation
   sanctions, employment decisions, or legal conclusions.

## 10. Mistakes and discrepancies found

1. **Wrong model version string** in the results file (production Detectra
   identifier instead of the Thermostatic repo/revision).
2. **Run is not reproducible** from committed code; the harness that overrode
   the pinned hash and calibration no longer exists.
3. **Inconclusive cases are counted as negatives**, inflating specificity and
   depressing recall (Section 5).
4. **Headline FPR is not subgrouped**; 5.36 % is three synthetic graphics out
   of seven, while photographic FPR is 0/49.
5. **Five-crop preprocessing deviates from training** (50 %-side crops ≈ 2×
   zoom, no 440-px step), so the comparison against center is not a clean
   ablation of aggregation alone.
6. **Calibrator is cited by path, not pinned** by revision or hash.
7. `config.json` carries `"validation_valid": false`. The README explains that
   the upstream red-team report is marked `valid: false` because three declared
   gates failed (worst declared attack BA, minimum critical fake recall, and
   external cohort coverage). The correspondence between the config flag and
   that report is **inferred, not documented** — treat the flag's precise
   semantics as unverified.

## 11. Limitations

- **Small, non-independent sample.** 85 images: 29 AI (19 ChatGPT, 10 Gemini,
  labels inferred from filenames only) and 56 genuine. No independently
  verified generator records.
- **Same manifest as Batch 4D.3.** This is not an independent replication; it
  is a second model scored on data already used to characterise the production
  detector.
- **No source- or generator-disjoint holdout.** Only two AI generator families
  are represented, so no cross-generator generalisation claim is possible.
- **Wide confidence intervals** (Section 4); the 5 % FPR target is not
  distinguishable from the observed value.
- **No browser/WASM parity.** All numbers are Node CPU with `sharp` bilinear
  resizing.
- **Upstream robustness is poor on adversarial conditions.** The publisher's
  own red-team report is `INCOMPLETE/FAIL`: worst declared attack BA 0.5100 on
  `composite_05` (5 % synthetic foreground), critical fake recall 0.0492,
  per-image worst-of-all-attacks BA 0.2766 (95 % CI 0.2523–0.3121), and
  `resize_96` BA 0.6287. These are the publisher's numbers, not measured here.
- **ONNX/PyTorch parity is imperfect**: 99.7103 % decision agreement, mean
  absolute logit difference 0.10500, maximum 2.86719, 34/11,736 threshold
  disagreements.
- **Five-crop latency is 5×** the single-crop pipeline (370 ms vs 74 ms).

## 12. Verdict

**The numbers are real; the evidence is not yet usable for a product decision.**

What is verified: the checkpoint is byte-identical to the published artifact;
the calibration constants are the official ones and were actually applied; the
confusion matrices and derived metrics recompute exactly from per-image rows;
the manifest accounting is clean with no label leakage; and the aggregation is
genuinely the mean of five logits.

What is not verified: the harness that produced the file, the exact model
revision string recorded, and the calibrator's pinning. The run cannot currently
be reproduced from committed code.

The substantive finding is more interesting than the headline. Five-crop is the
only pipeline that produced **zero false positives on 49 photographic
controls**, versus 24.5 % for the center pipeline that mirrors production. That
is a large, coherent signal. But it is purchased with three false positives on
seven synthetic graphics and the loss of two AI images that center and global
both caught, and its apparent 5.36 % FPR depends on scoring abstentions as
negatives.

**Recommendation:** keep this as exploratory evidence. Do not promote the
frontier model, do not change thresholds, and do not cite 93.9 % balanced
accuracy or 5.36 % FPR without the subgroup and abstention caveats. The next
concrete step is a benchmark-only change that makes
`scripts/benchmark-ai-detector.mjs` accept the model path, expected SHA, byte
count, and calibration constants as explicit arguments, so a frontier run can
be reproduced exactly and audited. Only after that should the pipeline be
re-evaluated on a source- and generator-disjoint holdout large enough to
separate 5 % from 12 % FPR.

> **Follow-up, same day.** The harness change above is done and verified; see
> `reports/ai-detector/benchmark-reproducibility.md`. The expanded
> genuine-control evaluation is reported separately in
> `reports/ai-detector/genuine-controls-expanded.md`, because the original
> 56 genuine controls are dominated by photographs and cannot support a
> category-level FPR claim on their own.
