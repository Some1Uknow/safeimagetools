#!/usr/bin/env node
/**
 * Reproducible AI-detector benchmark.
 *
 * Model identity, preprocessing, calibration, thresholds and experimental
 * crop policies all come from an explicit profile. The harness refuses to run
 * when the model bytes, SHA-256 or ONNX contract do not match the profile.
 *
 * Usage:
 *   node --experimental-strip-types scripts/benchmark-ai-detector.mjs \
 *     --profile scripts/detector-profiles/detectra-v3-vits16-384.json \
 *     --manifest <manifest.json> \
 *     --model <model.onnx> \
 *     --output <results.json>
 */
import { readFile, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, relative, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import * as ort from "onnxruntime-node";
import {
  aggregateRegionLogits,
  assessProbability,
  buildRunMetadata,
  buildVariantTensors,
  calibrateLogit,
  parseManifest,
  profileHash,
  sha256Hex,
  sigmoid,
  summarizePredictions,
  validateDetectorProfile,
  verifyModelArtifact,
} from "../lib/ai-detector-benchmark.ts";

const DEFAULT_PROFILE = fileURLToPath(
  new URL("./detector-profiles/detectra-v3-vits16-384.json", import.meta.url),
);
const usage =
  "Usage: pnpm benchmark:ai-detector -- --profile <profile.json> --manifest <manifest.json> --model <model.onnx> --output <results.json>";

function argument(name, fallback) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : fallback;
}

function requireArgument(name) {
  const value = argument(name);
  if (!value) throw new Error(`${usage}\nMissing ${name}.`);
  return value;
}

function displayPath(path) {
  const relativePath = relative(process.cwd(), path);
  return relativePath.startsWith("..") || isAbsolute(relativePath) ? path : relativePath;
}

function contractShape(metadata) {
  return metadata.shape.map(dimension => (typeof dimension === "number" ? dimension : -1));
}

function verifyOnnxContract(session, profile) {
  const inputName = profile.onnx.inputName ?? session.inputNames[0];
  const outputName = profile.onnx.outputName ?? session.outputNames[0];
  if (!session.inputNames.includes(inputName)) {
    throw new Error(`ONNX input ${inputName} is missing; model exposes ${session.inputNames.join(", ")}.`);
  }
  if (!session.outputNames.includes(outputName)) {
    throw new Error(`ONNX output ${outputName} is missing; model exposes ${session.outputNames.join(", ")}.`);
  }
  const input = session.inputMetadata.find(metadata => metadata.name === inputName);
  const output = session.outputMetadata.find(metadata => metadata.name === outputName);
  if (!input?.isTensor || !output?.isTensor) throw new Error("ONNX input and output must be tensors.");
  if (input.type !== profile.onnx.inputType) {
    throw new Error(`ONNX input type ${input.type} does not match ${profile.onnx.inputType}.`);
  }
  if (output.type !== profile.onnx.outputType) {
    throw new Error(`ONNX output type ${output.type} does not match ${profile.onnx.outputType}.`);
  }
  const inputShape = contractShape(input);
  const expectedInput = profile.onnx.inputShape.map(dimension =>
    typeof dimension === "number" ? dimension : -1,
  );
  for (let index = 0; index < expectedInput.length; index += 1) {
    if (inputShape[index] === -1) continue;
    if (inputShape[index] !== expectedInput[index]) {
      throw new Error(
        `ONNX input shape ${JSON.stringify(inputShape)} does not match ${JSON.stringify(expectedInput)}.`,
      );
    }
  }
  const outputShape = contractShape(output);
  const expectedOutput = profile.onnx.outputShape.map(dimension =>
    typeof dimension === "number" ? dimension : -1,
  );
  for (let index = 0; index < expectedOutput.length; index += 1) {
    if (outputShape[index] === -1) continue;
    if (outputShape[index] !== expectedOutput[index]) {
      throw new Error(
        `ONNX output shape ${JSON.stringify(outputShape)} does not match ${JSON.stringify(expectedOutput)}.`,
      );
    }
  }
  return { inputName, outputName, inputShape, outputShape };
}

async function decodeImage(path) {
  const { data, info } = await sharp(path).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, info };
}

async function main() {
  const profilePath = resolve(argument("--profile", DEFAULT_PROFILE));
  const manifestPath = resolve(requireArgument("--manifest"));
  const modelPath = resolve(requireArgument("--model"));
  const outputPath = resolve(argument("--output", "reports/release-2026-10-28/ai-detector-benchmark.json"));

  const profileBytes = await readFile(profilePath);
  const profile = validateDetectorProfile(JSON.parse(profileBytes.toString("utf8")));
  const configHash = profileHash(profile);

  // Report the versions actually pinned in package.json rather than literals
  // that can silently drift from the installed dependencies.
  const packageJson = JSON.parse(
    await readFile(new URL("../package.json", import.meta.url), "utf8"),
  );
  const runtimeVersions = {
    onnxruntime: packageJson.dependencies?.["onnxruntime-node"] ?? "unknown",
    sharp: packageJson.devDependencies?.sharp ?? packageJson.dependencies?.sharp ?? "unknown",
  };

  const manifestBytes = await readFile(manifestPath);
  const manifest = parseManifest(
    JSON.parse(manifestBytes.toString("utf8")),
    path => (isAbsolute(path) ? path : resolve(dirname(manifestPath), path)),
  );
  const incomplete = manifest.filter(entry => entry.missingAuditFields.length > 0);
  if (incomplete.length > 0) {
    const fields = [...new Set(incomplete.flatMap(entry => entry.missingAuditFields))].sort();
    console.warn(
      `Manifest audit: ${incomplete.length}/${manifest.length} entries lack ${fields.join(", ")}; ` +
        "recorded as unspecified in the results metadata.",
    );
  }
  const manifestHash = sha256Hex(manifestBytes);

  const modelBytes = await readFile(modelPath);
  verifyModelArtifact(modelBytes, profile);

  const sessionStartedAt = performance.now();
  const session = await ort.InferenceSession.create(modelBytes, {
    executionProviders: ["cpu"],
    graphOptimizationLevel: "all",
  });
  const sessionCreateMs = Math.round(performance.now() - sessionStartedAt);
  const contract = verifyOnnxContract(session, profile);

  const inputSize = profile.preprocessing.crop.size;
  const warmupStartedAt = performance.now();
  const warmupInput = new ort.Tensor(
    "float32",
    new Float32Array(3 * inputSize * inputSize),
    [1, 3, inputSize, inputSize],
  );
  await session.run({ [contract.inputName]: warmupInput });
  const warmupMs = Math.round(performance.now() - warmupStartedAt);

  const rows = [];
  const seenHashes = new Map();
  for (const entry of manifest) {
    const bytes = await readFile(entry.path);
    const fileHash = sha256Hex(bytes);
    if (seenHashes.has(fileHash)) {
      throw new Error(`Duplicate image content: ${entry.filename} and ${seenHashes.get(fileHash)}`);
    }
    seenHashes.set(fileHash, entry.filename);
    const decoded = await decodeImage(entry.path);
    for (const variant of profile.variants) {
      const plan = buildVariantTensors(decoded.data, decoded.info.width, decoded.info.height, variant, profile);
      const started = performance.now();
      const logits = [];
      for (const tensorData of plan.tensors) {
        const tensor = new ort.Tensor("float32", tensorData, [1, 3, inputSize, inputSize]);
        const output = await session.run({ [contract.inputName]: tensor });
        logits.push(Number(output[contract.outputName].data[0]));
      }
      const inferenceMs = Math.round(performance.now() - started);
      const rawLogit = aggregateRegionLogits(logits, plan.aggregation);
      const probabilityRaw = sigmoid(rawLogit);
      const probabilityCalibrated = calibrateLogit(rawLogit, profile.calibration);
      rows.push({
        filename: entry.filename,
        category: entry.category,
        source: entry.source,
        provenance: entry.provenance,
        license: entry.license,
        originalImageGroup: entry.originalImageGroup,
        label: entry.label,
        generator: entry.generator,
        sha256: fileHash,
        variant: variant.name,
        width: decoded.info.width,
        height: decoded.info.height,
        inferenceMs,
        aggregation: plan.aggregation,
        ...(plan.tensors.length > 1 ? { regionLogits: logits, regions: plan.regions } : {}),
        rawLogit,
        probabilityRaw,
        probabilityCalibrated,
        assessment: assessProbability(probabilityCalibrated, profile.thresholds),
      });
    }
  }

  const variantConfigs = Object.fromEntries(
    profile.variants.map(variant => [
      variant.name,
      {
        policy: variant.policy,
        aggregation: variant.aggregation,
        ...(variant.experiment
          ? { experiment: variant.experiment, geometry: profile.experiments?.[variant.experiment] }
          : {}),
      },
    ]),
  );

  const metadata = buildRunMetadata({
    profile,
    profilePath: displayPath(profilePath),
    profileSha256: configHash,
    manifestPath,
    manifestSha256: manifestHash,
    manifest,
    runtime: {
      node: process.version,
      platform: process.platform,
      arch: process.arch,
      onnxruntime: runtimeVersions.onnxruntime,
      sharp: runtimeVersions.sharp,
      executionProvider: "cpu",
      graphOptimizationLevel: "all",
    },
    timing: {
      sessionCreateMs,
      sessionWarmupMs: warmupMs,
      coldStartupMs: sessionCreateMs + warmupMs,
    },
    variantConfigs,
  });

  const report = {
    ...metadata,
    onnxContract: contract,
    variants: Object.fromEntries(
      profile.variants.map(variant => [
        variant.name,
        {
          config: variantConfigs[variant.name],
          summary: summarizePredictions(
            rows.filter(row => row.variant === variant.name),
            profile.thresholds,
          ),
          rows: rows.filter(row => row.variant === variant.name),
        },
      ]),
    ),
    limitations: [
      ...(manifest.some(entry => entry.label === "real")
        ? []
        : ["No genuine-image entries were supplied; false-positive rate and balanced accuracy are unavailable."]),
      ...(manifest.some(entry => entry.label === "ai")
        ? []
        : ["No AI-generated entries were supplied; AI recall and balanced accuracy are unavailable."]),
      "Decoding and resizing use Node sharp bilinear sampling, a deterministic approximation of browser Canvas 2D; cross-runtime drift must be measured before treating it as model drift.",
    ],
  };

  await writeFile(outputPath, `${JSON.stringify(report, null, 2)}\n`);

  const csvPath = outputPath.replace(/\.json$/i, ".csv");
  const csvHeader = [
    "filename",
    "category",
    "label",
    "generator",
    "variant",
    "sha256",
    "rawLogit",
    "probabilityRaw",
    "probabilityCalibrated",
    "assessment",
    "inferenceMs",
  ].join(",");
  const csvRows = rows.map(row =>
    [
      JSON.stringify(relative(dirname(outputPath), row.filename)),
      row.category,
      row.label,
      row.generator,
      row.variant,
      row.sha256,
      row.rawLogit,
      row.probabilityRaw,
      row.probabilityCalibrated,
      row.assessment,
      row.inferenceMs,
    ].join(","),
  );
  await writeFile(csvPath, `${csvHeader}\n${csvRows.join("\n")}\n`);

  console.log(
    JSON.stringify(
      {
        output: outputPath,
        csv: csvPath,
        profile: { id: profile.id, path: displayPath(profilePath), sha256: configHash },
        model: { sha256: profile.model.sha256, bytes: profile.model.bytes, revision: profile.model.revision },
        manifest: { sha256: manifestHash, samples: manifest.length },
        variants: profile.variants.map(variant => variant.name),
        sessionCreateMs,
        warmupMs,
        summaries: Object.fromEntries(
          profile.variants.map(variant => [
            variant.name,
            report.variants[variant.name].summary,
          ]),
        ),
        limitations: report.limitations,
      },
      null,
      2,
    ),
  );
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
