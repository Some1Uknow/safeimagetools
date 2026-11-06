#!/usr/bin/env python3
"""
Imager-1-Pro benchmark runner.

Produces per-image, per-variant JSON and CSV output compatible with the
existing AI-detector benchmark harness format (reports the same fields as
benchmark-ai-detector.mjs), so results can be compared against Detectra
and Frontier scores already on disk.

Architecture:  torchvision ConvNeXt-Base, classifier[2] = Linear(1024, 2)
Checkpoint:    ~/Downloads/AI-detector-benchmark/imager-1-pro.bin
               loaded with torch.load(..., map_location="cpu", weights_only=True)
               and state_dict(..., strict=True)

Preprocessing (from checkpoint metadata):
  - RGB (JPEG/PNG decoded via PIL, alpha dropped)
  - Shortest-side resize to 256 with bilinear interpolation
  - Center crop 224 × 224
  - Normalize with ImageNet mean/std (divisor 255)
  - No TTA (see notes below)

TTA ambiguity note:
  The checkpoint records tta=True, but the publisher has not documented what
  "tta" means in their training/evaluation pipeline (horizontal flip + mean,
  five-crop, etc.). Using undocumented TTA would change scores without a
  reproducible justification. This script therefore runs WITHOUT TTA and
  records that choice explicitly in the output metadata. The "no-tta" variant
  is the primary result; a "hflip-mean" exploratory variant is also recorded
  and clearly labelled as speculative.

Thresholds evaluated:
  0.50  (neutral / canonical binary threshold)
  0.64  (checkpoint's declared operating threshold, rounded from 0.6399...)

Both are evaluated as hard classifiers only — no threshold tuning on this set.

Usage:
  /tmp/imager-venv/bin/python scripts/run-imager-benchmark.py \\
    --checkpoint ~/Downloads/AI-detector-benchmark/imager-1-pro.bin \\
    --manifest   ~/Downloads/AI-detector-benchmark/manifest-strict.json \\
    --output     ~/Downloads/AI-detector-benchmark/results-imager-strict.json
"""

import argparse
import csv
import hashlib
import json
import math
import os
import platform
import sys
import time
from pathlib import Path

import torch
import torchvision
import torchvision.transforms.functional as TF
from PIL import Image

# ---------------------------------------------------------------------------
# Constants from checkpoint metadata (do not change without re-running)
# ---------------------------------------------------------------------------
CHECKPOINT_SHA256 = "2f21c83c5d1e8e60f23a242dcb3a2007e00c4ad73cbb2f412a3f02c32cba82e7"
CHECKPOINT_BYTES = 350_384_947
RESIZE_EDGE = 256          # shortest-side resize target
CROP_SIZE = 224            # center crop
MEAN = [0.485, 0.456, 0.406]
STD = [0.229, 0.224, 0.225]
LABEL_MAP = {0: "real", 1: "ai_generated"}
AI_CLASS_INDEX = 1         # softmax output index for "ai_generated"

THRESHOLDS = {
    "t050": 0.50,
    "t064": 0.64,
}


# ---------------------------------------------------------------------------
# Utilities
# ---------------------------------------------------------------------------

def sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def softmax(logits):
    mx = max(logits)
    exps = [math.exp(v - mx) for v in logits]
    s = sum(exps)
    return [e / s for e in exps]


def assess(probability: float, threshold: float) -> str:
    return "ai-like" if probability >= threshold else "real-like"


# ---------------------------------------------------------------------------
# Model loading
# ---------------------------------------------------------------------------

def load_model(checkpoint_path: str):
    """Load the ConvNeXt-Base checkpoint strictly."""
    ck_bytes = Path(checkpoint_path).stat().st_size
    if ck_bytes != CHECKPOINT_BYTES:
        raise ValueError(
            f"Checkpoint size mismatch: expected {CHECKPOINT_BYTES}, got {ck_bytes}"
        )
    digest = sha256_file(checkpoint_path)
    if digest != CHECKPOINT_SHA256:
        raise ValueError(
            f"Checkpoint SHA-256 mismatch:\n  expected {CHECKPOINT_SHA256}\n  got      {digest}"
        )

    ck = torch.load(checkpoint_path, map_location="cpu", weights_only=True)
    arch = ck.get("arch", "unknown")
    num_classes = ck.get("num_classes", "unknown")
    if arch != "convnext_base":
        raise ValueError(f"Expected arch=convnext_base, got {arch!r}")
    if num_classes != 2:
        raise ValueError(f"Expected num_classes=2, got {num_classes!r}")

    model = torchvision.models.convnext_base(weights=None)
    model.classifier[2] = torch.nn.Linear(1024, 2)
    missing, unexpected = model.load_state_dict(ck["state_dict"], strict=True)
    if missing or unexpected:
        raise RuntimeError(
            f"state_dict mismatch — missing: {missing}, unexpected: {unexpected}"
        )

    model.eval()
    return model, ck


# ---------------------------------------------------------------------------
# Preprocessing
# ---------------------------------------------------------------------------

def preprocess_center_crop(img_path: str) -> torch.Tensor:
    """
    Standard ConvNeXt eval preprocessing:
      1. Open as RGB (drop alpha if present).
      2. Shortest-side bilinear resize to RESIZE_EDGE (256).
      3. Center crop to CROP_SIZE × CROP_SIZE (224).
      4. ToTensor (divides by 255).
      5. Normalize with ImageNet mean/std.
    Returns a [1, 3, 224, 224] float32 tensor.
    """
    img = Image.open(img_path).convert("RGB")
    w, h = img.size
    if w < h:
        new_w = RESIZE_EDGE
        new_h = max(RESIZE_EDGE, round(h * RESIZE_EDGE / w))
    else:
        new_h = RESIZE_EDGE
        new_w = max(RESIZE_EDGE, round(w * RESIZE_EDGE / h))
    img = img.resize((new_w, new_h), Image.BILINEAR)
    # Center crop
    left = (new_w - CROP_SIZE) // 2
    top = (new_h - CROP_SIZE) // 2
    img = img.crop((left, top, left + CROP_SIZE, top + CROP_SIZE))
    t = TF.to_tensor(img)               # [3, 224, 224] in [0, 1]
    t = TF.normalize(t, MEAN, STD)
    return t.unsqueeze(0)               # [1, 3, 224, 224]


def preprocess_hflip_mean(img_path: str) -> tuple:
    """
    Exploratory TTA: original + horizontal-flip, mean of logits.
    Strictly labelled as speculative — the publisher's TTA definition is unknown.
    Returns two [1, 3, 224, 224] tensors.
    """
    img = Image.open(img_path).convert("RGB")
    w, h = img.size
    if w < h:
        new_w = RESIZE_EDGE
        new_h = max(RESIZE_EDGE, round(h * RESIZE_EDGE / w))
    else:
        new_h = RESIZE_EDGE
        new_w = max(RESIZE_EDGE, round(w * RESIZE_EDGE / h))
    img_r = img.resize((new_w, new_h), Image.BILINEAR)
    left = (new_w - CROP_SIZE) // 2
    top = (new_h - CROP_SIZE) // 2
    img_crop = img_r.crop((left, top, left + CROP_SIZE, top + CROP_SIZE))
    img_flip = img_crop.transpose(Image.FLIP_LEFT_RIGHT)
    t1 = TF.normalize(TF.to_tensor(img_crop), MEAN, STD).unsqueeze(0)
    t2 = TF.normalize(TF.to_tensor(img_flip), MEAN, STD).unsqueeze(0)
    return t1, t2


# ---------------------------------------------------------------------------
# Inference
# ---------------------------------------------------------------------------

@torch.no_grad()
def infer_single(model, tensor: torch.Tensor) -> list:
    """Returns raw logits [logit_real, logit_ai]."""
    out = model(tensor)          # [1, 2]
    return out[0].tolist()


# ---------------------------------------------------------------------------
# Manifest parsing
# ---------------------------------------------------------------------------

def parse_manifest(path: str) -> list:
    with open(path, "rb") as f:
        raw = f.read()
    data = json.loads(raw)
    entries = data.get("images", data) if isinstance(data, dict) else data
    if not isinstance(entries, list) or len(entries) == 0:
        raise ValueError("Manifest must contain a non-empty images array")
    parsed = []
    for i, entry in enumerate(entries):
        fn = entry.get("filename")
        label = entry.get("label")
        if not fn or label not in ("ai", "real"):
            raise ValueError(f"Entry {i}: filename and label (ai|real) are required")
        parsed.append({
            "filename": fn,
            "path": fn if os.path.isabs(fn) else os.path.join(os.path.dirname(path), fn),
            "label": label,
            "category": entry.get("category", "ungrouped"),
            "generator": entry.get("generator", "unknown"),
            "source": entry.get("source", "unspecified"),
            "provenance": entry.get("provenance", "unspecified"),
            "license": entry.get("license", "unspecified"),
            "originalImageGroup": entry.get("originalImageGroup", f"file:{fn}"),
        })
    return parsed, raw


# ---------------------------------------------------------------------------
# Summary metrics
# ---------------------------------------------------------------------------

def compute_metrics(rows, threshold_key, label_filter=None):
    subset = [r for r in rows if r["variant"] == "no-tta"]
    if label_filter:
        subset = [r for r in subset if r["label"] in label_filter]
    ai_rows = [r for r in subset if r["label"] == "ai"]
    real_rows = [r for r in subset if r["label"] == "real"]
    thr = THRESHOLDS[threshold_key]

    def pos(r): return r["probability_ai"] >= thr

    tp = sum(1 for r in ai_rows if pos(r))
    fn = len(ai_rows) - tp
    fp = sum(1 for r in real_rows if pos(r))
    tn = len(real_rows) - fp

    recall = tp / len(ai_rows) if ai_rows else None
    fpr = fp / len(real_rows) if real_rows else None
    balanced = (recall + (1 - fpr)) / 2 if recall is not None and fpr is not None else None
    precision = tp / (tp + fp) if (tp + fp) > 0 else None
    accuracy = (tp + tn) / len(subset) if subset else None

    return {
        "threshold": thr,
        "samples": len(subset),
        "ai": len(ai_rows),
        "real": len(real_rows),
        "confusion_matrix": {"tp": tp, "fp": fp, "tn": tn, "fn": fn},
        "ai_recall": recall,
        "genuine_fpr": fpr,
        "balanced_accuracy": balanced,
        "precision": precision,
        "accuracy": accuracy,
    }


def per_category_metrics(rows, threshold_key):
    cats = {}
    for r in rows:
        if r["variant"] != "no-tta":
            continue
        c = r["category"]
        if c not in cats:
            cats[c] = []
        cats[c].append(r)
    result = {}
    for cat, cat_rows in sorted(cats.items()):
        real_rows = [r for r in cat_rows if r["label"] == "real"]
        if not real_rows:
            continue
        thr = THRESHOLDS[threshold_key]
        fp = sum(1 for r in real_rows if r["probability_ai"] >= thr)
        result[cat] = {
            "n": len(real_rows),
            "fp": fp,
            "fpr": fp / len(real_rows),
        }
    return result


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

def main():
    parser = argparse.ArgumentParser(description="Imager-1-Pro benchmark runner")
    parser.add_argument("--checkpoint", required=True)
    parser.add_argument("--manifest", required=True)
    parser.add_argument("--output", required=True)
    args = parser.parse_args()

    checkpoint_path = os.path.expanduser(args.checkpoint)
    manifest_path = os.path.expanduser(args.manifest)
    output_path = os.path.expanduser(args.output)

    # ----------------------------------------------------------------
    # Load model
    # ----------------------------------------------------------------
    print("Loading model...", flush=True)
    t0 = time.perf_counter()
    model, ck = load_model(checkpoint_path)
    load_ms = (time.perf_counter() - t0) * 1000
    print(f"  model loaded in {load_ms:.0f} ms")

    # Warmup
    warmup_t = torch.zeros(1, 3, CROP_SIZE, CROP_SIZE)
    t0 = time.perf_counter()
    infer_single(model, warmup_t)
    warmup_ms = (time.perf_counter() - t0) * 1000
    print(f"  warmup: {warmup_ms:.0f} ms")

    # ----------------------------------------------------------------
    # Parse manifest
    # ----------------------------------------------------------------
    print("Parsing manifest...", flush=True)
    entries, manifest_raw = parse_manifest(manifest_path)
    manifest_sha256 = sha256_bytes(manifest_raw)
    print(f"  {len(entries)} images, manifest SHA-256: {manifest_sha256[:16]}...")

    # Verify no duplicate image content
    seen_hashes = {}
    for entry in entries:
        if not os.path.exists(entry["path"]):
            sys.exit(f"Missing image: {entry['path']}")
        with open(entry["path"], "rb") as f:
            raw = f.read()
        h = sha256_bytes(raw)
        if h in seen_hashes:
            sys.exit(f"Duplicate image content: {entry['filename']} == {seen_hashes[h]}")
        seen_hashes[h] = entry["filename"]
        entry["file_sha256"] = h
        entry["file_bytes"] = len(raw)

    # ----------------------------------------------------------------
    # Inference
    # ----------------------------------------------------------------
    rows = []
    t_total_start = time.perf_counter()

    for i, entry in enumerate(entries):
        if (i + 1) % 10 == 0:
            elapsed = time.perf_counter() - t_total_start
            print(f"  {i+1}/{len(entries)} ({elapsed:.0f}s elapsed)", flush=True)

        img_path = entry["path"]
        with Image.open(img_path) as img_probe:
            width, height = img_probe.size

        # ---- no-tta variant (primary) ----
        t_infer = time.perf_counter()
        tensor = preprocess_center_crop(img_path)
        logits = infer_single(model, tensor)
        infer_ms = (time.perf_counter() - t_infer) * 1000
        probs = softmax(logits)
        p_ai = probs[AI_CLASS_INDEX]

        rows.append({
            "filename": entry["filename"],
            "category": entry["category"],
            "label": entry["label"],
            "generator": entry["generator"],
            "source": entry["source"],
            "provenance": entry["provenance"],
            "license": entry["license"],
            "originalImageGroup": entry["originalImageGroup"],
            "sha256": entry["file_sha256"],
            "variant": "no-tta",
            "width": width,
            "height": height,
            "inference_ms": round(infer_ms, 1),
            "logit_real": logits[0],
            "logit_ai": logits[1],
            "probability_real": probs[0],
            "probability_ai": p_ai,
            # Threshold columns
            "assessment_t050": assess(p_ai, THRESHOLDS["t050"]),
            "assessment_t064": assess(p_ai, THRESHOLDS["t064"]),
        })

        # ---- hflip-mean variant (exploratory/speculative TTA) ----
        t_tta = time.perf_counter()
        t1, t2 = preprocess_hflip_mean(img_path)
        logits1 = infer_single(model, t1)
        logits2 = infer_single(model, t2)
        tta_ms = (time.perf_counter() - t_tta) * 1000
        logits_mean = [(logits1[0] + logits2[0]) / 2, (logits1[1] + logits2[1]) / 2]
        probs_tta = softmax(logits_mean)
        p_ai_tta = probs_tta[AI_CLASS_INDEX]

        rows.append({
            "filename": entry["filename"],
            "category": entry["category"],
            "label": entry["label"],
            "generator": entry["generator"],
            "source": entry["source"],
            "provenance": entry["provenance"],
            "license": entry["license"],
            "originalImageGroup": entry["originalImageGroup"],
            "sha256": entry["file_sha256"],
            "variant": "hflip-mean",
            "width": width,
            "height": height,
            "inference_ms": round(tta_ms, 1),
            "logit_real": logits_mean[0],
            "logit_ai": logits_mean[1],
            "logits_original": logits1,
            "logits_flipped": logits2,
            "probability_real": probs_tta[0],
            "probability_ai": p_ai_tta,
            "assessment_t050": assess(p_ai_tta, THRESHOLDS["t050"]),
            "assessment_t064": assess(p_ai_tta, THRESHOLDS["t064"]),
        })

    total_ms = (time.perf_counter() - t_total_start) * 1000
    print(f"Inference complete: {len(entries)} images in {total_ms:.0f} ms")

    # ----------------------------------------------------------------
    # Metrics
    # ----------------------------------------------------------------
    ai_count = sum(1 for e in entries if e["label"] == "ai")
    real_count = sum(1 for e in entries if e["label"] == "real")

    # Collect per-image scores for per-category misclassification
    misclassified = {}
    for threshold_key in THRESHOLDS:
        thr = THRESHOLDS[threshold_key]
        errors = []
        for r in rows:
            if r["variant"] != "no-tta":
                continue
            predicted_ai = r["probability_ai"] >= thr
            if (r["label"] == "ai" and not predicted_ai) or (r["label"] == "real" and predicted_ai):
                errors.append({
                    "filename": r["filename"],
                    "category": r["category"],
                    "label": r["label"],
                    "probability_ai": r["probability_ai"],
                    "error_type": "false_negative" if r["label"] == "ai" else "false_positive",
                })
        misclassified[threshold_key] = errors

    metrics = {}
    for threshold_key in THRESHOLDS:
        metrics[threshold_key] = compute_metrics(rows, threshold_key)
    category_metrics = {}
    for threshold_key in THRESHOLDS:
        category_metrics[threshold_key] = per_category_metrics(rows, threshold_key)

    # Latency stats (no-tta only)
    nottta = [r for r in rows if r["variant"] == "no-tta"]
    latencies = sorted(r["inference_ms"] for r in nottta)
    n_lat = len(latencies)
    lat_mean = sum(latencies) / n_lat if n_lat else None
    lat_median = (
        latencies[n_lat // 2] if n_lat % 2 == 1
        else (latencies[n_lat // 2 - 1] + latencies[n_lat // 2]) / 2
    ) if n_lat else None
    lat_max = latencies[-1] if latencies else None

    # Memory
    process_rss_mb = None
    try:
        import resource
        rss = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
        # macOS returns bytes, Linux returns kilobytes
        process_rss_mb = round(rss / (1024 * 1024) if sys.platform == "darwin" else rss / 1024, 1)
    except Exception:
        pass

    # ----------------------------------------------------------------
    # Build output document
    # ----------------------------------------------------------------
    report = {
        "model": {
            "id": "imager-1-pro",
            "arch": "convnext_base",
            "repository": "Imagers/imager-1-pro",
            "artifact": "imager-1-pro.bin",
            "sha256": CHECKPOINT_SHA256,
            "bytes": CHECKPOINT_BYTES,
            "num_classes": 2,
            "label_map": LABEL_MAP,
            "checkpoint_threshold": ck.get("threshold"),
            "checkpoint_tta": ck.get("tta"),
            "checkpoint_metrics": ck.get("metrics"),
            "checkpoint_sources": ck.get("sources"),
        },
        "preprocessing": {
            "note": "Standard ConvNeXt eval: RGB, shortest-side resize to 256 (bilinear), center crop 224, ImageNet mean/std. Resize edge=256 follows standard torchvision ConvNeXt-Base eval pipeline as the checkpoint records image_size=224 (the crop target, not the resize edge).",
            "resize_edge": RESIZE_EDGE,
            "crop_size": CROP_SIZE,
            "mean": MEAN,
            "std": STD,
            "divisor": 255,
            "interpolation": "bilinear",
        },
        "tta": {
            "note": "TTA ambiguity: checkpoint records tta=True but the publisher has not documented what TTA means. Primary results use NO TTA (variant='no-tta'). An exploratory horizontal-flip+mean variant ('hflip-mean') is included but clearly labelled speculative.",
            "primary_variant": "no-tta",
            "exploratory_variants": ["hflip-mean"],
        },
        "thresholds_evaluated": THRESHOLDS,
        "manifest": {
            "path": manifest_path,
            "sha256": manifest_sha256,
            "total": len(entries),
            "ai": ai_count,
            "real": real_count,
        },
        "runtime": {
            "python": sys.version,
            "torch": torch.__version__,
            "torchvision": torchvision.__version__,
            "platform": sys.platform,
            "arch": platform.machine(),
            "execution": "cpu",
            "model_load_ms": round(load_ms),
            "warmup_ms": round(warmup_ms),
            "total_inference_ms": round(total_ms),
            "memory_rss_mb": process_rss_mb,
        },
        "latency": {
            "variant": "no-tta",
            "mean_ms": round(lat_mean, 1) if lat_mean is not None else None,
            "median_ms": round(lat_median, 1) if lat_median is not None else None,
            "max_ms": round(lat_max, 1) if lat_max is not None else None,
        },
        "metrics": metrics,
        "category_metrics": category_metrics,
        "misclassified": misclassified,
        "rows": rows,
    }

    # ----------------------------------------------------------------
    # Write JSON
    # ----------------------------------------------------------------
    os.makedirs(os.path.dirname(output_path) or ".", exist_ok=True)
    with open(output_path, "w") as f:
        json.dump(report, f, indent=2)
    print(f"JSON written: {output_path}")

    # ----------------------------------------------------------------
    # Write CSV (sibling file)
    # ----------------------------------------------------------------
    csv_path = output_path.replace(".json", ".csv")
    fieldnames = [
        "filename", "category", "label", "generator",
        "variant", "sha256", "width", "height",
        "inference_ms", "logit_real", "logit_ai",
        "probability_real", "probability_ai",
        "assessment_t050", "assessment_t064",
    ]
    with open(csv_path, "w", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames, extrasaction="ignore")
        writer.writeheader()
        writer.writerows(rows)
    print(f"CSV written:  {csv_path}")

    # ----------------------------------------------------------------
    # Print summary table
    # ----------------------------------------------------------------
    print()
    print("=" * 72)
    print("IMAGER-1-PRO BENCHMARK SUMMARY")
    print("=" * 72)
    for tk in ["t050", "t064"]:
        m = metrics[tk]
        cm = m["confusion_matrix"]
        print(f"\nThreshold {m['threshold']:.2f}  (no-tta variant)")
        print(f"  AI:  TP={cm['tp']}, FN={cm['fn']}  recall={m['ai_recall']:.1%}" if m['ai_recall'] is not None else "  AI: n/a")
        print(f"  Real: FP={cm['fp']}, TN={cm['tn']}  FPR={m['genuine_fpr']:.1%}" if m['genuine_fpr'] is not None else "  Real: n/a")
        print(f"  Balanced acc={m['balanced_accuracy']:.1%}" if m['balanced_accuracy'] is not None else "")
        print(f"  Category FPR ({tk}):")
        for cat, cm2 in category_metrics[tk].items():
            print(f"    {cat}: {cm2['fp']}/{cm2['n']} = {cm2['fpr']:.1%}")
    print()
    print(f"Latency (no-tta): mean={lat_mean:.0f} ms, median={lat_median:.0f} ms, max={lat_max:.0f} ms")
    if process_rss_mb:
        print(f"Memory (RSS): {process_rss_mb} MB")
    print("=" * 72)


if __name__ == "__main__":
    main()
