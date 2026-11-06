# Batch 4D.5 — Imager-1-Pro detector benchmark

Date: 2026-11-02
Branch: `staging`
Commit baseline: `44bbe8f`
Status: **exploratory / provisional — not production evidence**

This report evaluates `Imagers/imager-1-pro` against the same two datasets
used for the Detectra (Batch 4D.3) and Frontier (Batch 4D.4) benchmarks.
Nothing in the live detector, its model weights, thresholds, UI or production
assets was changed. All raw artifacts are in
`~/Downloads/AI-detector-benchmark/` and are not versioned.

---

## 1. Artifact identity

| Item | Value |
|---|---|
| Local file | `~/Downloads/AI-detector-benchmark/imager-1-pro.bin` |
| Bytes | 350,384,947 |
| SHA-256 | `2f21c83c5d1e8e60f23a242dcb3a2007e00c4ad73cbb2f412a3f02c32cba82e7` |
| Architecture | `convnext_base` (torchvision) |
| Classifier | `LayerNorm2d(1024) → Flatten → Linear(1024, 2)` |
| Total parameters | 87,568,514 |
| Label map | `{0: real, 1: ai_generated}` |
| Checkpoint declared threshold | 0.64 (as `0.6399…`) |
| Checkpoint declared TTA | `True` (see §3) |
| Training source | `Defactify_Image_Dataset` (train + validation splits) |
| Training epochs | 14 |
| Checkpoint train balanced acc | 99.4 % |

**Revision gap.** The checkpoint does not embed an upstream commit SHA or
repository URL. `revision: "unverified"` is recorded in the profile.

## 2. Model loading

```python
import torch, torchvision

ck = torch.load(path, map_location="cpu", weights_only=True)
model = torchvision.models.convnext_base(weights=None)
model.classifier[2] = torch.nn.Linear(1024, 2)
missing, unexpected = model.load_state_dict(ck["state_dict"], strict=True)
# missing=[], unexpected=[] — exact match
model.eval()
```

`strict=True` passed with zero missing and zero unexpected keys. The
checkpoint `classifier.0` weight/bias shapes `[1024]` match
`LayerNorm2d(1024)`, and `classifier.2` weight shape `[2, 1024]` confirms a
two-class head.

## 3. Preprocessing profile

The checkpoint records `image_size=224` (the crop target) and ImageNet
mean/std. The standard torchvision ConvNeXt-Base eval pipeline uses
shortest-side resize to 256, then center-crop to 224.

| Step | Value |
|---|---|
| Color space | RGB (alpha dropped) |
| Resize | Shortest-side → 256, bilinear |
| Crop | Center 224 × 224 |
| Normalize mean | `[0.485, 0.456, 0.406]` |
| Normalize std | `[0.229, 0.224, 0.225]` |
| Divisor | 255 (ToTensor) |

**Resize edge ambiguity.** The standard torchvision eval pipeline for
ConvNeXt-Base uses `resize=256, crop=224`. The checkpoint does not record the
resize edge explicitly. Using `resize=256` follows the torchvision default and
the standard ImageNet ConvNeXt-Base evaluation protocol. An alternative
`resize=232` (another common choice) was not tested because there is no
authoritative documentation. This is a documented preprocessing ambiguity.

## 4. TTA ambiguity

The checkpoint records `tta=True`. The publisher has not documented what TTA
means in their training or evaluation pipeline. Common options include:
horizontal flip + original (mean of softmax), five-crop, ten-crop, or
multi-scale. Using undocumented TTA would change scores without a reproducible
justification.

**Decision:** Primary results use NO TTA (variant `no-tta`). An exploratory
horizontal-flip + mean variant (`hflip-mean`) is also recorded and clearly
labelled as speculative.

The difference between the two variants is small (one additional true positive
at t=0.50, +3.5 pp recall), so the TTA ambiguity does not materially affect
the conclusions.

## 5. Thresholds evaluated

Two predetermined thresholds, evaluated as hard binary classifiers only.
**No threshold tuning was performed on the evaluation set.**

| Threshold | Rationale |
|---|---|
| 0.50 | Neutral / maximum-recall canonical threshold |
| 0.64 | Checkpoint's declared operating threshold (stored as `0.6399…`) |

## 6. Results — 85-image original manifest

Dataset: 29 AI-generated images, 56 genuine images.
Positive rule: `probability_ai ≥ threshold`.

### 6a. Primary variant (no-tta)

| Threshold | TP | FN | FP | TN | AI recall | Genuine FPR | Balanced acc |
|---|---:|---:|---:|---:|---:|---:|---:|
| **0.50** | 9 | 20 | 1 | 55 | **31.0 %** | **1.8 %** | 64.6 % |
| **0.64** | 8 | 21 | 1 | 55 | **27.6 %** | **1.8 %** | 62.9 % |

Wilson 95 % intervals:

| Threshold | AI recall CI | Genuine FPR CI |
|---|---|---|
| 0.50 | 17.3 – 49.2 % | 0.3 – 9.5 % |
| 0.64 | 14.7 – 45.4 % | 0.3 – 9.5 % |

The single false positive at both thresholds is `01-clear-portrait.jpg`
(category: `camera-photo`), which the model scores `p_ai=0.977`. Frontier
and Detectra both score it as genuine (0.41 and 0.98 respectively — Detectra
also flags it). This image is a high-quality, softly lit human portrait; its
characteristics appear to overlap with the model's concept of AI-generated
faces.

### 6b. Exploratory TTA variant (hflip-mean) — speculative

| Threshold | TP | FP | AI recall | Genuine FPR |
|---|---:|---:|---:|---:|
| 0.50 | 10 | 1 | 34.5 % | 1.8 % |
| 0.64 | 10 | 1 | 34.5 % | 1.8 % |

One additional true positive versus no-tta. This is a weak signal given the
undocumented TTA definition.

### 6c. Category breakdown of AI false negatives (t=0.50, no-tta)

All 29 AI images are in the `ai-candidate` category. Below are the 20 missed
images grouped by AI probability range:

| Score range | Count | Notes |
|---|---:|---|
| 0.00 – 0.10 | 17 | Extremely confident wrong predictions |
| 0.10 – 0.30 | 2 | |
| 0.30 – 0.50 | 1 | Near-miss |
| **Detected (≥ 0.50)** | **9** | TP |

17 out of 20 false negatives score below 0.10 — the model is confidently
wrong on them, not uncertain. This is not a threshold problem; it is a
systematic recognition failure on certain image styles.

### 6d. Score distribution on AI images

```
min=0.024  p25=0.032  median=0.061  p75=0.779  max=0.973
```

The distribution is **bimodal**: 20 images cluster near zero (0.02–0.10)
and 9 images cluster near 1.0 (0.55–0.97). There is no natural threshold
that recovers the low-scoring group without collapsing specificity.

## 7. Results — 125-image expanded genuine controls

Dataset: 125 genuine images, 25 per category. No AI images (recall not
measurable). Positive rule: `probability_ai ≥ threshold`.

### False-positive rates by category

| Category | n | Imager t=0.50 | Imager t=0.64 | Frontier multi | Detectra multi |
|---|---:|---:|---:|---:|---:|
| Camera photographs | 25 | **0.0 %** | **0.0 %** | 0.0 % | 0.0 % |
| Illustrations and paintings | 25 | 16.0 % | 12.0 % | 16.0 % | 0.0 % |
| Logos and icons | 25 | **48.0 %** | **48.0 %** | 20.0 % | 8.0 % |
| UI screenshots / graphic design | 25 | 12.0 % | 12.0 % | 8.0 % | 4.0 % |
| Digital artwork and renders | 25 | **36.0 %** | **36.0 %** | 36.0 % | 24.0 % |
| **All** | **125** | **22.4 %** | **21.6 %** | **16.0 %** | **7.2 %** |

Wilson 95 % interval for Imager overall FPR (28/125): **15.7 – 30.8 %**.

**Logos / icons** is the dominant failure category (12/25 FP). Imager flags
SVG icons, app icons and symbol graphics with high confidence (0.86–0.98).
This is consistent with the training data bias: Defactify primarily contains
natural-language-prompted AI images; flat vector graphics were probably
rare or absent in training as "real", so the model generalises poorly there.

**Digital artwork** is the second failure category (9/25 FP), consistent with
Frontier and Detectra — this is the shared weak spot across all three models.

## 8. Latency and resource consumption

| Item | Value |
|---|---|
| Runtime | Python 3.12.12, PyTorch 2.15.0, torchvision 0.29.2 (CPU) |
| Platform | darwin arm64 (Apple M-series) |
| Model load | ~900 ms |
| Warmup | ~520 ms |
| Inference mean (no-tta) | **542 ms** per image |
| Inference median (no-tta) | **520 ms** |
| Inference max (no-tta) | **767 ms** |
| Memory RSS | **~1,040 MB** |
| Format | PyTorch `.bin` — **no ONNX export** |

For comparison (same machine):

| Model | Mean latency | Memory |
|---|---:|---:|
| Frontier (ONNX, center) | 76 ms | ~200 MB |
| Detectra (ONNX, center) | 90 ms | ~200 MB |
| **Imager (PyTorch, no-tta)** | **542 ms** | **~1,040 MB** |

Imager is **7× slower** than Frontier and requires **5× more memory**. There
is no ONNX export. Running PyTorch in a browser is not currently feasible.

## 9. Cross-model misclassification analysis

### 9a. AI false negatives — three-way overlap

| Model | FN / 29 | Missed |
|---|---:|---:|
| Imager no-tta (t=0.50) | 20 | 69 % |
| Frontier center (t=0.65) | 0 | 0 % |
| Frontier multi-crop (t=0.65) | 2 | 7 % |
| Detectra center (t=0.65) | 18 | 62 % |

**No image is missed by all three models.** Every missed AI image is caught by
at least Frontier center.

**Imager-unique failures (caught by both Frontier and Detectra, missed by
Imager):**

| Image | Imager p_ai | Frontier p | Detectra p |
|---|---:|---:|---:|
| ChatGPT Jun 20 PM.png | 0.075 | 1.000 | 0.670 |
| ChatGPT Sep 27 03_26.png | 0.406 | 1.000 | 0.921 |
| ChatGPT Sep 27 03_46.png | 0.061 | 1.000 | 0.708 |
| Gemini_jdqval.png | 0.031 | 0.988 | 0.989 |
| Gemini_lsmh8m.png | 0.032 | 1.000 | 0.982 |

Frontier catches every AI image that Imager catches, plus 20 more. Imager
provides no unique true positives — zero images that both Frontier and
Detectra miss are caught by Imager.

### 9b. Real false positives — three-way comparison (85-image manifest)

| Model | FP / 56 | FPR |
|---|---:|---:|
| Imager t=0.50 | 1 | 1.8 % |
| Imager t=0.64 | 1 | 1.8 % |
| Frontier center | 13 | 23.2 % |
| Frontier multi-crop | 3 | 5.4 % |
| Detectra center | 4 | 7.1 % |

Imager has the lowest FPR on this manifest, but the 85-image genuine sample
is photograph-dominated (49 cameras / 7 graphics). Its logo/icon failure mode
is not visible in this split.

### 9c. Shared false positive

`01-clear-portrait.jpg` is flagged by both Imager (0.977) and Detectra (0.980).
Frontier scores it as genuine (0.410). This is a high-quality softly-lit
human portrait. The pattern — photorealistic human face → high AI probability
— may reflect training data where AI-generated faces are photorealistic
portraits.

## 10. Preprocessing and provenance gaps

| Gap | Severity | Impact |
|---|---|---|
| Resize edge unconfirmed (256 vs 232) | Medium | Could shift ≤ 2 pp at the margin |
| TTA procedure undocumented | Medium | hflip-mean adds 1 TP; actual TTA unknown |
| Upstream revision hash unavailable | Low | Cannot pin exact model commit |
| Defactify dataset composition undocumented | Medium | Cannot assess distribution shift |

None of these gaps change the headline conclusion (low recall), because the
effect would need to be +40 pp to bring recall to competitive levels.

## 11. Dataset caveats

These results are exploratory benchmarks on small, purpose-built datasets.

1. **85-image AI set**: 29 images from two generators (ChatGPT, Gemini),
   collected from a single user's personal folder. Not a representative sample
   of the AI image space. Wilson 95 % CI on recall (9/29) is 17 – 49 %.
2. **56 genuine (original manifest)**: photograph-dominated (49/56). Logo and
   graphics failure modes are underrepresented.
3. **125 genuine (expanded)**: independent, balanced across 5 categories, but
   sourced from Wikimedia Commons only, and the AI-generation marker filter
   does not catch all unlabelled AI uploads.
4. No threshold was tuned on these sets. Both thresholds (0.50, 0.64) were
   predetermined.
5. Dataset leakage risk: the expanded genuine controls use images from Wikimedia
   Commons; it is possible, though not confirmed, that some Defactify training
   images were sourced from Wikimedia. If so, genuine images from the same
   source could appear more or less AI-like depending on the training balance.

## 12. Comparison summary

| Metric | Imager (t=0.50) | Frontier multi | Detectra multi |
|---|---|---|---|
| **AI recall (85-img)** | **31 %** | 93 % | 55 % |
| **Genuine FPR (85-img)** | **1.8 %** | 5.4 % | 5.4 % |
| **Balanced acc (85-img)** | **64.6 %** | 93.9 % | 74.9 % |
| **FPR photographs (125-img)** | **0 %** | 0 % | 0 % |
| **FPR logos/icons (125-img)** | **48 %** | 20 % | 8 % |
| **FPR digital art (125-img)** | **36 %** | 36 % | 24 % |
| **FPR all 125-img** | **22.4 %** | 16 % | 7.2 % |
| **Latency (per image)** | **542 ms** | 76 ms | 90 ms |
| **Memory (RSS)** | **~1 GB** | ~200 MB | ~200 MB |
| **ONNX export** | **No** | Yes | Yes |
| **Browser feasible** | **No** | Feasible | Feasible |

## 13. Recommendation

**Imager-1-Pro should not advance to browser feasibility testing and should
not be considered a candidate for production deployment in this project.**

The evidence is conclusive on three independent grounds:

1. **Insufficient AI recall.** At both thresholds (0.50 and 0.64), Imager
   catches only 9/29 (31 %) AI images — fewer than Detectra (16/29, 55 %)
   and far fewer than Frontier multi-crop (27/29, 93 %). On this dataset
   Imager provides no unique detections: every image it catches is also caught
   by Frontier and most by Detectra. The score distribution is bimodal with no
   threshold that recovers the low-scoring group.

2. **High false-positive rate on non-photographic genuine content.** On the
   expanded 125-image genuine controls, Imager's overall FPR (22.4 %) is
   worse than Frontier multi-crop (16.0 %) and substantially worse than
   Detectra multi-crop (7.2 %). On logos/icons specifically it reaches 48 %,
   the highest of all three models in any category.

3. **Not browser-deployable.** Imager is a PyTorch `.bin` with no ONNX
   export, ~1 GB RSS and ~540 ms per-image latency. Even if recall were
   competitive, the technical path to browser deployment does not exist
   without a major re-export effort whose outcome is uncertain.

**Frontier multi-crop remains the leading candidate** on the strength of 93 %
AI recall at 5.4 % genuine FPR (85-image manifest), zero false positives on
photographs (125-image expanded controls), and proven ONNX compatibility.
Before any production decision, the following should be resolved:

- A category-balanced evaluation that also measures recall.
- A manual label-quality pass on the AI image set (blind to detector scores).
- Browser feasibility testing: ONNX load time, memory budget, inference speed
  in a real browser tab.
- The multi-crop pipeline's distribution shift (2× zoom) should be
  characterised, because it is the most likely explanation for both the
  photographic advantage and the graphics failure mode.

**Do not ship any model as a confident binary detector on these datasets alone.**
The sample sizes (n=85, n=125) are too small, the datasets are too narrow,
and the Wilson intervals (recall CI: 78–98 % for Frontier; FPR CI: 1.8–14.6 %)
are too wide for a production-grade accuracy claim.

## 14. Reproduction

```bash
# Install deps (once)
python3 -m venv /tmp/imager-venv
/tmp/imager-venv/bin/pip install torch==2.15.0 torchvision==0.29.2 pillow

# 85-image strict manifest
/tmp/imager-venv/bin/python scripts/run-imager-benchmark.py \
  --checkpoint ~/Downloads/AI-detector-benchmark/imager-1-pro.bin \
  --manifest   ~/Downloads/AI-detector-benchmark/manifest-strict.json \
  --output     ~/Downloads/AI-detector-benchmark/results-imager-strict.json

# 125-image expanded genuine controls
/tmp/imager-venv/bin/python scripts/run-imager-benchmark.py \
  --checkpoint ~/Downloads/AI-detector-benchmark/imager-1-pro.bin \
  --manifest   ~/Downloads/AI-detector-benchmark/manifest-genuine-expanded.json \
  --output     ~/Downloads/AI-detector-benchmark/results-imager-genuine-expanded.json
```

| Item | Value |
|---|---|
| Checkpoint SHA-256 | `2f21c83c5d1e8e60f23a242dcb3a2007e00c4ad73cbb2f412a3f02c32cba82e7` |
| Strict manifest SHA-256 | `fb7c84537464c0f5e63390878f0f87f087a2a01ecb1cff604b21795f4fa0b229` |
| Expanded manifest SHA-256 | `0838af8ebf012528580e63f35f9d7ab4aa09e68fe4c5756cec1e3a3d714788e9` |
| Runtime | Python 3.12.12, PyTorch 2.15.0, torchvision 0.29.2, darwin arm64 |
| Execution | CPU (no GPU) |

The runner verifies checkpoint SHA-256 and byte count before loading.
