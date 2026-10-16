# Background removal trial — 10 October 2026

Open `review.html` for original photos beside real exported cutouts. The gallery links each internet image source. `benchmark-cpu-0.json` is the final ten-photo run, `benchmark-gpu-0.json` verifies fallback, and `benchmark-cpu-negative.json` verifies no-subject rejection.

Follow-up: [actual visible Brave session](browser-session/README.md) tested ten uploads and downloads in one tab. It found and fixed a runtime CDN dependency and 4–6 second UI stalls. The runtime now loads locally and inference runs in a worker. The repeated final session had no crashes or page errors and a maximum 106.5 ms interval on its 100 ms UI heartbeat. See `browser-session/all-ten-browser-results.png` for all ten actual result-screen captures.

## Implemented

- Default general-subject BiRefNet Lite 512 FP32 model; retain the smaller MODNet model as Fast portrait. Background blur keeps its existing portrait model.
- Attempt WebGPU when an adapter exists. Compare its first output with FP32 CPU inference; average alpha error above 3/255 disables that GPU model for the page session. CPU fallback also handles thrown inference errors and nearly empty GPU outputs.
- Preserve soft alpha. Export up to a 4,096-pixel longest edge and 8 megapixels, rather than the previous 2,560-pixel limit. Inference remains 512 × 512; larger export is not additional predicted detail.
- Reject an effectively empty matte with a no-clear-subject message rather than exporting a blank PNG.
- Update visible mode, download-size, privacy, and limitations copy to match behavior.

## Measured results

Ten distinct internet photos produced nonempty transparent PNGs with zero browser console errors in forced-CPU mode. Cold-page processing was 12.0–16.9 seconds in the final run; timings include local model loading and overlap with other test/build processes. They are not production download or warmed-session performance estimates.

The available GPU/runtime produced invalid results in both FP16 and FP32 trials. The full-precision portrait trial differed from CPU by 138.06/255 mean alpha error. The implemented quality gate caught this: the saved GPU-requested result actually used CPU and its alpha differed from the CPU-only reference by **0**. GPU shader diagnostics still occur during the rejected trial; zero GPU diagnostics is not claimed. A successful GPU acceleration path on a different device has not been verified.

One additional internet concert photo without a clear subject was rejected as expected, with no PNG download. One mobile Chromium viewport successfully processed and downloaded the portrait with zero console errors; this is desktop hardware with mobile emulation, not a physical-phone benchmark.

## Visual review and limits

The samples retain recognizable people, hair, dog fur, plants, a shoe, bicycle wheels, glass, and groups. This is qualitative inspection, not ground-truth segmentation scoring. Glass retains background visible through it. The cat sample retains a remote between the cats and has pink edge contamination from the sofa. Low-contrast edges and tiny spokes are imperfect. The model does not support manual subject selection or guarantee production-ready compositing on every photo.

The main improvement is replacing a people-only segmentation model with a general-subject model. Perfect transparent-object matting and detailed edge correction would require a stronger model or a manual refinement flow; those results are not claimed by this trial.

## Release boundary

Local trial only. No commit, push, or deployment. The previously generated SEO-only patch remains unchanged and excludes these AI tool changes. The approximately 192 MB model needs production asset hosting before release; do not add the large artifact to a normal GitHub commit.

## Reproduce

Build using `PUBLIC_SITE_URL=https://www.iloveimg.fun pnpm build`, run the existing static server on port 4345, then:

```sh
node scripts/benchmark-background-removal.mjs --count=10
node scripts/benchmark-background-removal.mjs --gpu --count=1
node scripts/benchmark-background-removal.mjs --negative
node scripts/benchmark-background-removal.mjs --mobile --count=1
node scripts/report-background-quality.mjs
```

Source model and pinned revision are recorded in `public/models/studioludens/birefnet-lite-512/PROVENANCE.md`.
