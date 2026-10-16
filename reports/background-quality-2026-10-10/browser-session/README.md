# Actual browser stability check

Tested in **visible Brave**, one tab, one uninterrupted session. Ten distinct internet photos were uploaded, processed, previewed, and downloaded through the actual UI. An eleventh photo without a clear subject showed the expected error and no blank download.

## Findings and fixes

The initial externally blocked run exposed the default CDN dependency for the ONNX runtime. The runtime's matching MJS and WASM assets now load locally. The local static test server also now sends the correct MIME types for those assets.

The first completed session did **not crash**, but CPU inference blocked the UI heartbeat for 4.16–6.19 seconds per image. `before-worker.json` records it. Inference now runs in a module worker using OffscreenCanvas and transferable image buffers.

## Final results

`results.json` records the final worker run:

- **10/10 real PNG downloads**, plus the expected no-subject rejection.
- **0 browser/page crashes, 0 uncaught page errors, 0 missing local assets.**
- First photo: 10.7 seconds including loading and GPU validation. Subsequent photos: about 4.4 seconds each with the cached model.
- A 100 ms UI heartbeat's largest observed interval was **106.5 ms**, versus seconds before the worker fix. This measures responsiveness during this run, not an exhaustive freeze guarantee.
- The rejected GPU trial emitted **324 GPU shader diagnostics on the first photo**, then correctly fell back to CPU. No further console errors occurred across the remaining photos. A working GPU acceleration path is not claimed.
- Main-page JS heap remained approximately 12–37 MB in the final run. **This excludes worker, WASM, GPU, and image memory** and is not a total browser memory measurement.

`all-ten-browser-results.png` contains screenshots captured from the actual result UI for all ten photos. Individual full-size browser screenshots and downloaded PNGs are alongside it. All ten screenshots were visually inspected. Fine edges and transparent glass remain imperfect, as described in the parent report.

This verifies this desktop Brave session, not all browsers or low-memory phones. No deployment was made.
