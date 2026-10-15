# Server image model

Selected after local memory testing: `Heliosoph/u2net-onnx` revision `7fc34de`, file `u2netp.onnx`.

- SHA-256: `309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8`
- Model file: 4,574,861 bytes
- Runtime: `onnxruntime-node` 1.30.0, CPU execution provider, sequential, one intra-op and one inter-op thread
- Input: RGB, resized to 320 × 320, float32, scale to [0,1], ImageNet mean `[0.485, 0.456, 0.406]` and standard deviation `[0.229, 0.224, 0.225]`, NCHW
- Output: first model output `d0` (the fused saliency mask), normalized by its observed min/max and resized to the normalized source dimensions with Lanczos interpolation; the remaining six training supervision maps are ignored
- Source images are decoded, EXIF-oriented and flattened against white before both inference and output composition
- The upstream model card describes this distilled variant as a salient main-subject model. It may miss fine hair, fur, lace, transparent objects, small subjects and multi-subject boundaries. We do not claim matting-grade edges or perfect results.
- Apache-2.0 license retained at [LICENSE.md](LICENSE.md)

The full BiRefNet Lite 512 FP32 export already in `public/models` was also measured locally. A single 512 × 512 CPU inference raised process RSS to about 2.50 GB; the FP16 export reached about 2.78 GB on the same host. Both exceed the 2 GiB parent-plus-child ceiling and were rejected for server inference. Their browser trial remains historical evidence only; Spec 4 removes the browser model path after the server gate passes.

The U2NetP source and distilled-model limits are documented in the [upstream model card](https://huggingface.co/Heliosoph/u2net-onnx/tree/7fc34de) and its [official U²-Net paper repository](https://github.com/xuebinqin/U-2-Net). The pinned ONNX file was verified against the SHA-256 recorded by the model host before inclusion.
