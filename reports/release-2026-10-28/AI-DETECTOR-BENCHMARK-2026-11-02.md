# Batch 4D.3 — Real-world AI detector benchmark

Date: 2026-11-02
Model: `detectra-v3-vits16-384@d8709d3c39aa69ab862748badce0d4a06e90bf4c`
Model SHA-256: `1414b9aafaa01a644ed706224973f09b53a1388282104409862df9893b1b962b`
Runtime: `onnxruntime-node` CPU; production behavior was not changed.

## Dataset accounting

### Candidate AI fixtures

- 37 supported JPG/PNG/JPEG files discovered in
  `/Users/raghavsharma/Downloads/00_Images/AI_Generated`; `.DS_Store` was
  ignored.
- 1 exact duplicate excluded by SHA-256, leaving 36 unique files.
- Perceptual comparison grouped near-duplicate/re-encoded variants by source
  group. The headline split retained one representative per group.
- 2 unique files had no reliable generator identity from filename or metadata
  and were excluded from the strict headline metrics.
- Strict headline AI set: 29 originals, 19 filename-identified ChatGPT and
  10 filename-identified Gemini candidates.
- These are user-supplied candidate labels, not independently verified
  generator records. The folder context is the provenance basis.

### Genuine controls

- 56 controls were used:
  - 39 Wikimedia Commons files with file-level source/license metadata:
    30 camera/people, 6 nature photographs, and 3 paintings.
  - 10 existing source-linked repository photographs.
  - 4 repository-generated UI screenshots, 1 repository-owned logo, 1 icon,
    and 1 Open Graph artwork.
- The control set is source-recorded and locally read; no image bytes were
  uploaded to external services.
- It is not a 600–1,000-image representative corpus. Modern photographs and
  human artwork still require broader rights-verified coverage.

### Splits and leakage

The strict headline run contains 85 original groups: 29 AI and 56 genuine.
One representative was retained per near-duplicate AI group. Controlled
JPEG-recompressed, 50%-resized, and 80%-center-cropped variants were evaluated
separately: 255 transformed samples from the same 85 groups. Variants are not
counted as independent originals.

No threshold, calibration, or model change was fit to these results. There is
no final independent calibration split yet, so this is a provisional
evaluation, not a claim of production accuracy. Generator-disjoint testing is
not possible with only two identified generator families.

## Strict headline results

At the existing calibrated high threshold (`p >= 0.65`), an inconclusive
prediction is not silently counted as a positive; coverage and inconclusive
rate are reported separately.

| Pipeline | TP | FP | TN | FN | Balanced accuracy | AI recall | Genuine FPR | Precision | Inconclusive | Mean latency |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Center crop | 11 | 4 | 52 | 18 | 65.4% | 37.9% | 7.14% | 73.3% | 7.1% | 86 ms |
| Global resize | 11 | 4 | 52 | 18 | 65.4% | 37.9% | 7.14% | 73.3% | 3.5% | 86 ms |
| Five-crop mean | 16 | 3 | 53 | 13 | 74.9% | 55.2% | 5.36% | 84.2% | 8.2% | 433 ms |

The five-crop result is the best observed pipeline, but it does not reach the
90% balanced-accuracy target and its FPR is still above the 5% target. Its
mean latency is approximately five times the center pipeline. Ten existing
camera-photo controls produced 30% FPR for center/global and 20% for
five-crop; this small slice is a meaningful false-positive warning, not a
population estimate.

Expected calibration error (10 equal probability bins) was 0.195 for center,
0.222 for global, and 0.143 for five-crop. Calibration remains poor enough
that displayed percentages should continue to be treated as model estimates,
not frequencies.

### Per-generator AI recall

| Generator label | Center | Global | Five-crop |
|---|---:|---:|---:|
| ChatGPT (filename provenance) | 36.8% (7/19) | 42.1% (8/19) | 52.6% (10/19) |
| Gemini (filename provenance) | 40.0% (4/10) | 30.0% (3/10) | 60.0% (6/10) |

These are filename-derived groups, not vendor-attested generator metadata.

## Robustness transforms

The same strict groups were recompressed as JPEG quality 55, resized to 50%,
and center-cropped to 80%. These results are deliberately separate from the
headline metrics.

| Pipeline | TP | FP | TN | FN | Balanced accuracy | AI recall | Genuine FPR | Inconclusive | Mean latency |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Center crop | 36 | 11 | 157 | 51 | 67.4% | 41.4% | 6.55% | 5.9% | 90 ms |
| Global resize | 30 | 12 | 156 | 57 | 63.7% | 34.5% | 7.14% | 3.9% | 91 ms |
| Five-crop mean | 40 | 9 | 159 | 47 | 70.3% | 46.0% | 5.36% | 7.8% | 453 ms |

Transform rows share source groups with the originals, so they measure
robustness rather than independent accuracy. Compression/resizing/cropping
reduced AI recall for all pipelines; five-crop remained best but still missed
the target.

## Failure analysis

The largest strict center-crop false negatives were:

- `ChatGPT Image May 11, 2026, 05_05_11 PM.png` — calibrated 0.2%.
- `ChatGPT Image Sep 20, 2026, 07_10_21 PM.png` — 0.3%.
- `Gemini_Generated_Image_uj0l89uj0l89uj0l.png` — 1.1%.
- `Gemini_Generated_Image_yt08h7yt08h7yt08 2.png` — 1.2%.
- `Gemini_Generated_Image_v62ahbv62ahbv62a 2.png` — 2.1%.

The largest strict center-crop false positives were:

- `05-plant.jpg` — calibrated 99.3%.
- `01-clear-portrait.jpg` — 98.0%.
- `04-shoe.jpg` — 93.1%.
- `pwa-512x512.png` — 69.2%.

The false positives are concentrated in a small set of real camera photos and
one tiny icon; they demonstrate that a low score cannot be treated as proof of
human origin, and that lowering the AI threshold would be unsafe. The current
manifest does not contain independently verified per-image labels for
partially AI-edited images, so that task remains unmeasured.

## Recommendation

The exact next improvement should be a benchmark-only, pre-registered
selective multi-region experiment: run the existing center crop first, then
run the four additional regions only for center results in the inconclusive
band, and evaluate a fixed mean aggregation on a new source-disjoint,
generator-disjoint holdout. This is the only tested change that improved
recall while slightly reducing FPR, but it must not enter production until a
larger holdout confirms FPR at or below 5% without sacrificing coverage.

| Candidate | Expected benefit from this evidence | Effort | Browser cost | Decision |
|---|---|---:|---:|---|
| Multi-region aggregation | Moderate recall gain; current five-crop +17.2 points vs center | Medium | Roughly 5x inference latency if unconditional; shared model memory | Evaluate selectively; do not ship yet |
| Calibration/threshold work | Needed; ECE remains 0.143–0.222 | Low/medium | Negligible runtime cost | Refit only on a separate development split |
| Complementary model | Unknown benefit; could reduce correlated errors | High | Additional model download and memory | Defer until controls and holdout are larger |
| C2PA/verified provenance | Adds provenance context, not pixel accuracy | Low/medium | Small metadata cost | Keep separate from classifier |
| Pixel-frequency/noise features | No independent evidence in this run | Medium | CPU cost and high false-positive risk | Do not implement yet |
| Heatmap/explanation | No expected classification gain | High | Significant latency/memory | Defer |

## Proposed Batch 4D.4

1. Add at least 300 new source-disjoint genuine controls and 300 AI controls
   spanning verified camera archives, public-domain historical images,
   human artwork, screenshots, and at least two unseen generator families.
2. Freeze development/calibration and final evaluation manifests before
   running inference; keep edited variants grouped with originals.
3. Add a benchmark-only selective multi-region pipeline and report subgroup
   confidence intervals, threshold sweeps on development data only, and
   physical mobile/WASM latency.
4. Ship no production prediction change unless the final holdout reaches the
   stated accuracy/FPR targets with acceptable latency and coverage.
