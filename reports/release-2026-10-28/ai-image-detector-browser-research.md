# AI image detector browser research

Prepared/accessed: 2026-11-01. Primary-source research only.

## Convention and recommendation

Repo convention is a dated Markdown report with review state, comparison tables, explicit limitations/blockers, validation notes, and linked sources (see `reports/release-2026-10-28/LOCAL-REVIEW.md`, `scope.md`, and `reports/new-pages-2026-10-19/RELEASE.md`). No application code or manifest was changed.

**Prototype `TensorFold/detectra-v1` first, behind an experimental flag.** It is the only requested artifact explicitly exported as a single fp16 ONNX file for ONNX Runtime Web, documents its browser preprocessing/output contract, and is about 43.7 MB. Its accuracy claims are publisher claims and require independent validation. Keep ONNX-community quantized variants as a second experiment. Do not bundle lynote directly in the browser.

## Comparison

| Project | Artifact facts | Preprocessing/outputs | License | Browser assessment |
|---|---|---|---|---|
| TensorFold/detectra-v1 | `model.onnx` 43,684,258 bytes (~41.7 MiB); `model.safetensors` 87,262,324 | shortest edge to 440, bilinear, center crop 384, [0,1], ImageNet normalize; fp32 `[1,3,384,384]`; output `logit` `[1,1]`; probability sigmoid(logit) | HF card: MIT; base Community Forensics named MIT. HF snapshot has no standalone LICENSE; verify upstream attribution before redistribution | **Best candidate:** single fp16 ONNX, explicitly WebGPU/WASM-targeted |
| onnx-community/ai-image-detection-ONNX | `onnx/model.onnx` 343,401,688; `onnx/model_fp16.onnx` 171,801,382; `onnx/model_int8.onnx`, `model_uint8.onnx`, and `model_quantized.onnx` 87,333,629 each; `model_q4.onnx` 56,757,898; `model_q4f16.onnx` 49,718,585; `model_bnb4.onnx` 51,450,010 | ViT-Base, 224x224; RGB/rescale 1/255; mean/std [0.5,0.5,0.5]; REAL=0, FAKE=1 | HF card: Apache-2.0; attributes Google ViT, dima806, CapCheck as Apache-2.0. Confirm chosen export notices | **Technically viable but heavy:** only q4/q4f16 look plausible for mobile; benchmark accuracy/operator support |
| lynote-ai/ai-image-detector | No committed model artifact; Python dependencies include torch, torchvision, open_clip_torch, timm; external weights downloaded at runtime | Default UnivFD: CLIP ViT-L/14 plus linear head; whole-image probability; README says scores are not proof | Repo code MIT (`LICENSE`, `pyproject.toml`). External OpenAI CLIP, deepsafe head, Nonescape, and Sentry assets have no complete license manifest in the repo | **Not a browser drop-in:** server-side/benchmark reference only |

Sizes: [HF TensorFold API](https://huggingface.co/api/models/TensorFold/detectra-v1) and [HF ONNX-community API](https://huggingface.co/api/models/onnx-community/ai-image-detection-ONNX), accessed 2026-11-01. MiB conversion is an inference from bytes.

The size values above were verified by downloading each current `resolve/main` artifact with `curl` and recording the returned byte count on 2026-11-01; the API sibling listings expose the paths but not byte sizes. The ONNX repository also contains `.gitattributes`, `README.md`, `config.json`, `preprocessor_config.json`, and `quantize_config.json`; the TensorFold repository contains `.gitattributes` and `README.md` in addition to the two model files. No standalone `LICENSE` file is present in either current HF snapshot.

## Project findings

### TensorFold

The [model card](https://huggingface.co/TensorFold/detectra-v1) calls the artifact “Detectra v3” although the ID ends `v1`. It states ViT-S/16 at 384, fp16 ONNX for ONNX Runtime Web, exact preprocessing above, and SHA-256 `1414b9...962b` for `model.onnx`. It reports held-out 97.0% WildRF balanced accuracy and 99.4% modern-generator balanced accuracy; these are vendor-reported, not independently reproduced here.

The linked [Detectra README](https://github.com/ashhart/Detectra/blob/main/README.md) says the extension uses WebGPU with single-threaded WASM fallback, caches a roughly 44 MB model, and measured roughly 30 ms/image on Apple Silicon. The upstream [LICENSE](https://github.com/ashhart/Detectra/blob/main/LICENSE) is MIT. The HF card also declares MIT, but the HF snapshot exposes no separate license file: retain attribution and verify the base/export provenance.

### ONNX-community

The [card](https://huggingface.co/onnx-community/ai-image-detection-ONNX) says this is an automatic ONNX conversion of [capcheck/ai-image-detection](https://huggingface.co/capcheck/ai-image-detection), a ViT-Base, 86M-parameter CIFAKE detector. It warns that modern generators, compression, and images below 224 may reduce accuracy. The committed [`config.json`](https://huggingface.co/onnx-community/ai-image-detection-ONNX/raw/main/config.json) and [`preprocessor_config.json`](https://huggingface.co/onnx-community/ai-image-detection-ONNX/raw/main/preprocessor_config.json) are authoritative; do not substitute Detectra preprocessing. Transformers.js is the intended image-classification interface. The card provides no accuracy comparison among quantized exports, so quantization is an experiment, not a free upgrade. The model card declares Apache-2.0 for this export and attributes the Google base architecture, dima806 fine-tune, and CapCheck model as Apache-2.0; treat those declarations as the current published weight-license record, and retain attribution/notice text when redistributing.

### lynote

The [README](https://github.com/lynote-ai/ai-image-detector/blob/main/README.md) describes `univfd` as CLIP ViT-L/14 plus a tiny head and `ultra` as an ensemble. [`config.py`](https://github.com/lynote-ai/ai-image-detector/blob/main/aidetector/config.py) names OpenAI ViT-L/14, the `siddharthksah/deepsafe-weights` head, Nonescape safetensors, and Sentry ConvNeXt weights. The repository's [`LICENSE`](https://github.com/lynote-ai/ai-image-detector/blob/main/LICENSE) and `pyproject.toml` declare MIT for the project code. That does not automatically license the downloaded checkpoints: the repo has no complete weight/license manifest, and the external sources must be cleared individually. [UniversalFakeDetect upstream license](https://github.com/WisconsinAIVision/UniversalFakeDetect/blob/main/LICENSE) is MIT, but a full weight audit remains necessary.

## Browser runtime and memory

- [Transformers.js docs](https://huggingface.co/docs/transformers.js/en/index) say browser execution uses ONNX Runtime, defaults to WASM/CPU, and can select WebGPU with `device: "webgpu"`; quantized models are recommended for constrained browsers. Its [WebGPU guide](https://huggingface.co/docs/transformers.js/en/guides/webgpu) says global WebGPU support was about 85% as of March 2026 and remains browser/version dependent.
- [ONNX Runtime Web](https://onnxruntime.ai/docs/get-started/with-javascript/web.html) documents WASM CPU and WebGPU matrices; its table marks WebGPU unavailable in Firefox and Node.js and notes Chromium version requirements for float16. WebGL is maintenance mode. Ship a tested fallback and an unsupported-browser message.
- ORT [large-model guidance](https://onnxruntime.ai/docs/tutorials/web/large-models.html) documents ArrayBuffer/protobuf/WASM constraints, a 4 GB WebAssembly ceiling, and Cache API/OPFS caching. The models are below the hard ceiling, but peak memory includes downloaded bytes, runtime weights, graph allocations, tensors, and activations. **Inference:** a 172 MB fp16 model will have materially higher peak memory than its file size; a 50 MB q4 model is not proven equivalent until tested. Input tensors are small (384x384x3 fp32 about 1.69 MiB; 224x224x3 about 0.57 MiB), so weights/runtime dominate.

## Required prototype contract

1. Decode to RGB and implement each model exact contract.
2. WebGPU-first with WASM fallback; record the actual provider.
3. Cache models, cancel work, and release image/session resources.
4. Display a probabilistic signal, never proof.
5. Benchmark JPEG/WebP recompression, screenshots, paintings/anime, crops, small images, current generators, Safari/iOS, Chromium mobile, CPU-only WASM, cold download, warm latency, peak memory, and false-positive/negative slices.

## Blockers and go/no-go

Before production: independent product-distribution benchmark; complete license/provenance clearance; iOS Safari and CPU fallback matrix; measured peak memory/download UX; threshold calibration on the application population. **Recommendation:** prototype Detectra first, verify its SHA-256 and 384 contract, and test ONNX-community q4f16/q4 second. Reject lynote for direct browser bundling. If license clearance or independent performance fails, do not ship a detector; use server-side review/provenance signals instead.

## Sources/access date

All external links above are primary project/model or official runtime documentation sources, accessed 2026-11-01. Facts are source-reported; memory/fit conclusions marked inference are engineering judgments, not benchmark results.
