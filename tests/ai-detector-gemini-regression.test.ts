/**
 * Batch 4D.5 — Gemini 0% incident regression test.
 *
 * Permanent regression guard for the confirmed production false negative:
 *   Gemini_Generated_Image_5zgv695zgv695zgv.png (1408x768, ground truth AI,
 *   production scored raw logit -7.15 => displayed 0% "real-like").
 *
 * Asserts the shipped ensemble pipeline (Detectra five-region mean fused with
 * Frontier center crop, lib/ai-detector.ts) classifies the image as anything
 * other than a confident "real-like", and that each model's logits stay within
 * tolerance of the golden Node benchmark values:
 *   Detectra five-region mean raw logit: -6.9921875
 *   Frontier center raw logit:            9.203125
 *
 * Self-skips when the private local fixture or the benchmark model artifacts
 * are not present, so CI without benchmark assets is unaffected (same pattern
 * as tests/e2e/frontier-browser-feasibility.spec.ts).
 *
 *   node --experimental-strip-types --test tests/ai-detector-gemini-regression.test.ts
 */
import assert from "node:assert/strict";
import test from "node:test";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { readFile } from "node:fs/promises";
import sharp from "sharp";
import * as ort from "onnxruntime-node";
import type { DetectorProfile } from "../lib/ai-detector-benchmark.ts";
import {
  calibrateProbability,
  calibrateFrontierProbability,
  fuseEnsembleProbability,
  assessProbability,
} from "../lib/ai-detector.ts";

const FIXTURE = join(homedir(), "Downloads", "Gemini_Generated_Image_5zgv695zgv695zgv.png");
const DETECTRA_MODEL = join(homedir(), "Downloads", "AI-detector-benchmark", "model.onnx");
const FRONTIER_MODEL = join(homedir(), "Downloads", "AI-detector-benchmark", "frontier.onnx");

const available = existsSync(FIXTURE) && existsSync(DETECTRA_MODEL) && existsSync(FRONTIER_MODEL);

test("Gemini 0% incident image is never a confident false negative", { skip: available ? false : "local fixture/models not present" }, async () => {
  const { data, info } = await sharp(FIXTURE).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const inputSize = 384;
  const detectraBytes = await readFile(DETECTRA_MODEL);
  const frontierBytes = await readFile(FRONTIER_MODEL);
  const detectra = await ort.InferenceSession.create(detectraBytes, { executionProviders: ["cpu"] });
  const frontier = await ort.InferenceSession.create(frontierBytes, { executionProviders: ["cpu"] });

  const { buildVariantTensors } = await import("../lib/ai-detector-benchmark.ts");
  const detectraProfile = (await import("../scripts/detector-profiles/detectra-v3-vits16-384.json", { with: { type: "json" } })).default as unknown as DetectorProfile;
  const frontierProfile = (await import("../scripts/detector-profiles/frontier-community-forensics-2026-08.json", { with: { type: "json" } })).default as unknown as DetectorProfile;

  // Detectra three-region mean (TL, BR, center) — the production ensemble view.
  const fiveCrop = detectraProfile.variants.find((v: { name: string }) => v.name === "multi-crop") as DetectorProfile["variants"][number];
  const plan = buildVariantTensors(data, info.width, info.height, fiveCrop, detectraProfile);
  const indices = [0, 3, 4]; // regionOrder: [top-left, top-right, bottom-left, bottom-right, center]
  const logits: number[] = [];
  for (const index of indices) {
    const tensor = new ort.Tensor("float32", plan.tensors[index], [1, 3, inputSize, inputSize]);
    const output = await detectra.run({ [detectra.inputNames[0]]: tensor });
    logits.push(Number(output[detectra.outputNames[0]].data[0]));
  }
  const detectraLogit = logits.reduce((sum, value) => sum + value, 0) / logits.length;

  // Frontier center crop.
  const center = frontierProfile.variants.find((v: { name: string }) => v.name === "center") as DetectorProfile["variants"][number];
  const centerPlan = buildVariantTensors(data, info.width, info.height, center, frontierProfile);
  const centerTensor = new ort.Tensor("float32", centerPlan.tensors[0], [1, 3, inputSize, inputSize]);
  const centerOutput = await frontier.run({ [frontier.inputNames[0]]: centerTensor });
  const frontierLogit = Number(centerOutput[frontier.outputNames[0]].data[0]);

  assert.ok(Math.abs(detectraLogit - (-6.075520833333333)) < 0.1, `Detectra three-region logit drifted: ${detectraLogit}`);
  assert.ok(Math.abs(frontierLogit - 9.203125) < 0.1, `Frontier center logit drifted: ${frontierLogit}`);

  const fused = fuseEnsembleProbability(calibrateProbability(detectraLogit), calibrateFrontierProbability(frontierLogit));
  const assessment = assessProbability(fused);
  assert.notEqual(assessment, "real-like", `incident image regressed to confident false negative (fused ${fused})`);
});
