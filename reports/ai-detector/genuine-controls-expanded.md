# Expanded genuine-control benchmark

Date: 2026-11-02
Branch: `staging`
Status: exploratory dataset, reproducible harness, **not** a production decision

This report answers one question: how often does each detector flag genuine
images as AI-generated, broken down by content category, on a genuine-only
control set that is not dominated by photographs.

It does not measure AI recall or balanced accuracy. The manifest contains only
genuine images, so recall remains whatever the separate 85-image exploratory
manifest says (Section 6).

Raw artifacts live outside the repository in
`~/Downloads/AI-detector-benchmark/`. Nothing in this report required a change
to the detector, its weights, its thresholds or its calibration.

## 1. Why the earlier number was not usable

The 85-image exploratory manifest had 56 genuine controls: 49 photographs and
7 graphics. The reported 5.36 % five-crop false-positive rate was therefore
3 / 56, with all three false positives coming from seven repository-made
graphics. That is a photograph-dominated aggregate. It cannot support a claim
about "genuine images" in general, and it cannot say anything reliable about
logos, screenshots, artwork or renders.

This report replaces that with 125 independently sourced genuine originals,
25 per category, collected separately from the exploratory set.

## 2. Dataset construction

Collector: `scripts/collect-genuine-controls.mjs`.

Selection uses only the following, in this order:

1. Membership in a named Wikimedia Commons category (or one of its immediate
   subcategories, because several Commons categories are containers).
2. File-level licence: CC0, public domain, CC BY, CC BY-SA, GPL, LGPL, MIT,
   Apache or BSD. Anything non-commercial, no-derivatives, fair-use or
   non-free is rejected.
3. Explicit exclusion of files whose title, description or creator mentions a
   generative image model (Stable Diffusion, SDXL, Midjourney, DALL·E,
   Firefly, Imagen, "AI-generated", "KI-generiert", "text-to-image", and
   similar). A mislabelled AI image would corrupt the very rate being
   measured.
4. Minimum shorter-side dimension per category.
5. De-duplication by Commons SHA-1 and by downloaded SHA-256.
6. Per-creator caps, so one prolific uploader cannot supply a large share of a
   category: 3 per creator for photographs, icons and screenshots, 2 for
   digital artwork.

Detector scores are never consulted during selection, so the set cannot be
cherry-picked by score.

### Composition

| Category | n | Commons source category | Distinct creators | Max per creator |
|---|---:|---|---:|---:|
| Camera photographs | 25 | Featured pictures of people | 18 | 3 |
| Illustrations and paintings | 25 | Featured pictures of paintings | 20 | none |
| Logos and icons | 25 | Nuvola icons | 21 | 3 |
| UI screenshots and graphic design | 25 | Screenshots of free software | 21 | 3 |
| Digital artwork and renders | 25 | Digital art | 21 | 2 |
| **Total** | **125** | | | |

Licence mix across the 125 files: CC BY-SA 4.0 (35), public domain (30),
CC BY-SA 3.0 (26), LGPL (11), GPL / GPLv3 (8), CC0 (4), CC BY 2.0 / 2.5 / 3.0
/ 4.0 (8), CC BY-SA 2.0 / 2.5 (2), Apache 2.0 (1). One entry has no creator
metadata.

Every entry records the Commons page, creator/credit/date/description
provenance, licence, original image group, original URL, retrieval URL,
original Commons SHA-1, downloaded SHA-256, byte size and decoded dimensions.

### Integrity checks

| Check | Result |
|---|---|
| Images in manifest | 125 |
| Unique downloaded SHA-256 | 125 |
| Unique original image groups | 125 |
| Missing files | 0 |
| Hash mismatches | 0 |
| SHA-256 overlap with the 85-image exploratory manifest | 0 |

The zero overlap is the important one: this is a genuinely separate control
set, not a relabelled copy of the one used before.

## 3. Frontier results

Model: `Thermostatic/community-forensics-frontier-detector-2026-08` at
revision `16db1352…`, SHA-256 `d75791ba…`. Threshold: AI only when
calibrated probability ≥ 0.65.

`FP` is the number of genuine images scored `ai-like`. The interval is a
Wilson 95 % interval. `Abstention` is the FPR range if every *inconclusive*
genuine image in that category were scored positive instead of negative.

| Category | n | center FP | center FPR (95 % CI) | global FP | global FPR (95 % CI) | multi-crop FP | multi-crop FPR (95 % CI) | multi-crop abstention |
|---|---:|---:|---|---:|---|---:|---|---|
| Camera photographs | 25 | 8 | 32.0 % (17.2–51.6) | 2 | 8.0 % (2.2–25.0) | 0 | **0.0 % (0.0–13.3)** | 0.0–12.0 % |
| Illustrations and paintings | 25 | 9 | 36.0 % (20.2–55.5) | 13 | 52.0 % (33.5–70.0) | 4 | 16.0 % (6.4–34.7) | 16.0–24.0 % |
| Logos and icons | 25 | 14 | 56.0 % (37.1–73.3) | 17 | 68.0 % (48.4–82.8) | 5 | 20.0 % (8.9–39.1) | 20.0–40.0 % |
| UI screenshots / graphic design | 25 | 2 | 8.0 % (2.2–25.0) | 3 | 12.0 % (4.2–30.0) | 2 | 8.0 % (2.2–25.0) | 8.0–8.0 % |
| Digital artwork and renders | 25 | 15 | 60.0 % (40.7–76.6) | 14 | 56.0 % (37.1–73.3) | 9 | **36.0 % (20.2–55.5)** | 36.0–52.0 % |
| **All categories** | **125** | **48** | **38.4 % (30.3–47.2)** | **49** | **39.2 % (31.1–48.0)** | **20** | **16.0 % (10.6–23.4)** | **16.0–27.2 %** |

Inconclusive rates: 11.2 % center, 13.6 % global, 11.2 % multi-crop.

### Photographs versus non-photographic content

| Subset | n | center FPR | global FPR | multi-crop FPR |
|---|---:|---:|---:|---:|
| Camera photographs | 25 | 32.0 % | 8.0 % | **0.0 %** (0/25, CI 0.0–13.3) |
| All non-photographic | 100 | 40.0 % (CI 30.9–49.8) | 47.0 % (CI 37.5–56.7) | **20.0 %** (CI 13.3–28.9) |

The five-crop pipeline's photographic advantage is real and reproduces the
exploratory finding: zero false positives on 25 curated photographs. It does
not extend to graphics. On 100 non-photographic genuine images it still
produced a 20 % false-positive rate.

### What changed relative to the exploratory result

| Control set | Genuine n | Composition | center FPR | global FPR | multi-crop FPR |
|---|---:|---|---:|---:|---:|
| Exploratory (Batch 4D.3 manifest) | 56 | 49 photos, 7 graphics | 23.2 % | 28.6 % | 5.36 % |
| Expanded (this report) | 125 | 25 photos, 100 graphics | 38.4 % | 39.2 % | 16.0 % |

The direction is consistent — five-crop cuts the false-positive rate to well
under half that of the other two pipelines — but the magnitude changes by a
factor of three once graphics are no longer a 12 % minority. The earlier 5.36 %
should be read as a photograph-conditioned number, not a general one.

## 4. Production detector on the same controls

The deployed Detectra profile is included for context only. It is a much more
conservative operating point: on the 85-image manifest it caught 11/29 AI
images at the center pipeline (37.9 % recall), so lower FPR is expected and
does not by itself make it "better".

| Category | n | center FPR | global FPR | multi-crop FPR |
|---|---:|---:|---:|---:|
| Camera photographs | 25 | 0.0 % (0.0–13.3) | 0.0 % (0.0–13.3) | 0.0 % (0.0–13.3) |
| Illustrations and paintings | 25 | 0.0 % (0.0–13.3) | 0.0 % (0.0–13.3) | 0.0 % (0.0–13.3) |
| Logos and icons | 25 | 20.0 % (8.9–39.1) | 24.0 % (11.5–43.4) | 8.0 % (2.2–25.0) |
| UI screenshots / graphic design | 25 | 0.0 % (0.0–13.3) | 4.0 % (0.7–19.5) | 4.0 % (0.7–19.5) |
| Digital artwork and renders | 25 | 48.0 % (30.0–66.5) | 32.0 % (17.2–51.6) | 24.0 % (11.5–43.4) |
| **All categories** | **125** | **13.6 % (8.7–20.7)** | **12.0 % (7.4–18.9)** | **7.2 % (3.8–13.1)** |

Inconclusive rates: 4.8 % center, 3.2 % global, 4.8 % multi-crop.

Both detectors share the same weak spot: **digital artwork and renders**. That
is the category where "does this look synthetic" is least diagnostic, because
it genuinely is synthetic-looking content made by a human.

## 5. What this does and does not establish

Established:

- The five-crop false-positive advantage over center/global is reproducible on
  a larger, independently sourced control set (16.0 % vs 38–39 %).
- Zero false positives on 25 curated camera photographs reproduces, with an
  upper bound of 13.3 % rather than "0 %".
- Genuine graphics are the failure mode. At 100 samples, five-crop FPR on
  non-photographic content is 20 % (CI 13.3–28.9), and digital art alone is
  36 % (CI 20.2–55.5).
- The production detector is also weak on digital art (24–48 % depending on
  pipeline), so this is not a Frontier-specific defect.

Not established:

- AI recall on this set. The manifest has no AI rows by design.
- That 16.0 % is the "true" FPR for real user content. Featured pictures are
  curated, professionally shot, often HDR-processed and at least 800 px on the
  short side. Ordinary phone photos, compressed screenshots and small icons
  are not represented proportionally.
- That any threshold should change. No threshold was tuned, and none should be
  tuned on this set now that its results are known.
- That the category labels are perfect. See Section 7.

## 6. Cross-reference to recall

Recall figures come from the separate 85-image exploratory manifest and are
reproduced exactly by the committed harness:

| Pipeline | Frontier recall | Frontier FPR (expanded) | Detectra recall | Detectra FPR (expanded) |
|---|---:|---:|---:|---:|
| center | 100.0 % (29/29) | 38.4 % | 37.9 % (11/29) | 13.6 % |
| global | 89.7 % (26/29) | 39.2 % | 37.9 % (11/29) | 12.0 % |
| multi-crop | 93.1 % (27/29) | 16.0 % | 55.2 % (16/29) | 7.2 % |

These two columns come from different manifests and must not be combined into
a single balanced-accuracy number. They are shown together only to make the
operating-point difference explicit.

## 7. Dataset limitations

1. **Category membership is noisy.** Commons categories are maintained by
   volunteers, not by a taxonomy. Two files selected from "Featured pictures of
   paintings" are HDR photographs of architecture, and at least one file in
   "Nuvola icons" is a software screenshot. This inflates the photographic
   share of the paintings category and slightly muddies the logo/screenshot
   split. Files were **not** removed after seeing scores, because post-hoc
   removal is indistinguishable from cherry-picking. The per-category numbers
   should be read with a few percent of label noise in mind.
2. **Curated sources.** "Featured pictures" selects unusually good
   photographs. They are not representative of everyday camera-roll images.
3. **Single platform.** All images come from Wikimedia Commons. Open Images,
   museum APIs and stock sources would test different capture and compression
   distributions.
4. **AI-generated contamination is mitigated, not eliminated.** The
   text-marker filter catches labelled AI uploads; an unlabelled one would
   pass. No image was manually verified as human-made.
5. **25 per category is still small.** Wilson intervals at n = 25 span roughly
   13–30 percentage points. The category ranking is more trustworthy than any
   individual point estimate.
6. **No multi-crop training-distribution match.** The five-crop pipeline crops
   50 %-side regions from the original and resizes directly to 384 px, which
   is roughly a 2× zoom relative to training. Its lower FPR is an empirical
   property of this pipeline, not evidence that the model "understands"
   crops.

## 8. Reproduction

```bash
node --experimental-strip-types scripts/benchmark-ai-detector.mjs \
  --profile scripts/detector-profiles/community-forensics-frontier-2026-08.json \
  --manifest ~/Downloads/AI-detector-benchmark/manifest-genuine-expanded.json \
  --model    ~/Downloads/AI-detector-benchmark/frontier.onnx \
  --output   ~/Downloads/AI-detector-benchmark/results-frontier-genuine-expanded.json
```

Detectra uses the same command with
`scripts/detector-profiles/detectra-v3-vits16-384.json` and `model.onnx`.

| Item | Value |
|---|---|
| Manifest SHA-256 | `0838af8ebf012528580e63f35f9d7ab4aa09e68fe4c5756cec1e3a3d714788e9` |
| Frontier profile hash | `37ac9c0819b0c4099ee80a3d5b04002819e797bb75345dab48108321ba9cddc2` |
| Detectra profile hash | `c3ccffa0aa453c0ae1178874883cd5ff97ea7c421155d12bb3e8be3a18ac6203` |
| Runtime | Node v26.0.0, darwin arm64, onnxruntime-node 1.30.0 (CPU), sharp 0.35.5 |
| Session create / warmup | Frontier 165 / 82 ms, Detectra 85 / 94 ms |
| Mean latency center / global / multi-crop | Frontier 76 / 76 / 376 ms, Detectra 90 / 91 / 458 ms |

## 9. Verdict

The expanded controls confirm the shape of the earlier finding and reject its
headline number.

- Five-crop remains the best of the three Frontier pipelines on false
  positives, and its advantage is largest exactly where the earlier set said
  it was: photographs (0/25).
- The 5.36 % aggregate was an artifact of a 49-photograph / 7-graphic control
  set. With balanced categories the same pipeline produces 16.0 % overall
  (CI 10.6–23.4) and 20 % on non-photographic genuine content.
- Genuine graphics — especially digital artwork and renders — are not a
  rounding error. They are the dominant false-positive source for both
  detectors, and no aggregate dominated by photographs will show that.

**Recommendation:** do not promote the Frontier model on the strength of its
photographic FPR, and do not quote 5.36 % as a general false-positive rate. If
this benchmark is to inform a product decision, the next step is a
category-balanced evaluation that also measures recall, with the graphics
categories explicitly gated, and with a manual label-quality pass done
*blind* to detector scores.
