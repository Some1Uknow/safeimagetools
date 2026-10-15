import os from "node:os";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve, dirname, join } from "node:path";
import sharp from "sharp";
import { createNativeImageProcessor } from "../background-service/image-processor.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const fixtureDirectory = join(root, "reports/background-quality-2026-10-10/fixtures");
const outputFile = process.argv[2] ? resolve(process.argv[2]) : join(root, "specs/premium/evidence/03-benchmark.json");
const fixtureNames = [
  "01-clear-portrait.jpg",
  "02-curly-hair-portrait.jpg",
  "03-dog.jpg",
  "04-shoe.jpg",
  "06-bicycle.jpg",
  "07-glass.jpg",
  "08-product-flatlay.jpg",
  "09-group.jpg",
  "10-busy-scene.jpg",
  "11-cats.jpg",
];

function percentile(values, fraction) {
  const sorted = [...values].sort((left, right) => left - right);
  return sorted[Math.max(0, Math.ceil(sorted.length * fraction) - 1)];
}

function memoryMb() {
  return Number((process.memoryUsage().rss / 1024 / 1024).toFixed(1));
}

function systemMaxRssMb() {
  const usage = process.resourceUsage().maxRSS;
  return Number((usage / 1024).toFixed(1));
}

async function benchmark(processor, name, bytes, contentType = "image/jpeg") {
  const started = process.hrtime.bigint();
  const cpuStarted = process.cpuUsage();
  const output = await processor.process(bytes, contentType, "remove-background");
  const elapsedMs = Number(process.hrtime.bigint() - started) / 1e6;
  const cpu = process.cpuUsage(cpuStarted);
  const metadata = await sharp(output.previewOutput).metadata();
  assertOutput(output, metadata);
  return {
    fixture: name,
    width: output.width,
    height: output.height,
    previewWidth: output.previewWidth,
    previewHeight: output.previewHeight,
    inputBytes: bytes.byteLength,
    canonicalBytes: output.canonical.byteLength,
    fullMaskBytes: output.fullMask.byteLength,
    previewBytes: output.previewOutput.byteLength,
    totalRetainedArtifactBytes: output.outputBytes,
    wallMs: Math.round(elapsedMs),
    nodeProcessCpuSeconds: Number(((cpu.user + cpu.system) / 1e6).toFixed(3)),
    processorReportedElapsedSeconds: Number(output.cpuSeconds.toFixed(3)),
    rssAfterMb: memoryMb(),
  };
}

function assertOutput(output, metadata) {
  if (!metadata.width || !metadata.height || metadata.format !== "png") throw new Error("benchmark_output_invalid");
  if (metadata.width !== output.previewWidth || metadata.height !== output.previewHeight) throw new Error("benchmark_preview_dimensions_invalid");
  if (output.width * output.height > 8_000_000) throw new Error("benchmark_exceeded_supported_input_pixels");
}

const packageInfo = JSON.parse(await readFile(join(root, "node_modules/onnxruntime-node/package.json"), "utf8"));
const rssBeforeLoadMb = memoryMb();
const loadStarted = performance.now();
const processor = await createNativeImageProcessor();
const modelLoadAndWarmupMs = Math.round(performance.now() - loadStarted);
const rssAfterLoadMb = memoryMb();
const rows = [];
const perFixture = new Map();
try {
  for (const name of fixtureNames) {
    const bytes = await readFile(join(fixtureDirectory, name));
    const row = await benchmark(processor, name, bytes);
    rows.push(row);
    perFixture.set(name, bytes);
  }

  for (let index = 0; index < 30; index += 1) {
    const name = fixtureNames[index % fixtureNames.length];
    rows.push(await benchmark(processor, `warm-${String(index + 1).padStart(2, "0")}-${name}`, perFixture.get(name)));
  }

  const eightMegapixelSource = await sharp(perFixture.get("03-dog.jpg"))
    .rotate()
    .resize(4_000, 2_000, { fit: "cover", kernel: sharp.kernel.lanczos3 })
    .jpeg({ quality: 85 })
    .toBuffer();
  rows.push(await benchmark(processor, "8mp-dog-stress", eightMegapixelSource));
} finally {
  await processor.release();
}

const fixtureRows = rows.filter((row) => !row.fixture.startsWith("warm-") && row.fixture !== "8mp-dog-stress");
const warmRows = rows.filter((row) => row.fixture.startsWith("warm-"));
const wallValues = warmRows.map((row) => row.wallMs);
const cpuValues = warmRows.map((row) => row.nodeProcessCpuSeconds);
const aggregateRetainedBytes = fixtureRows.reduce((sum, row) => sum + row.totalRetainedArtifactBytes, 0);
const result = {
  localVerdict: "measured; production cost decision deferred",
  generatedAt: new Date().toISOString(),
  model: processor.model,
  runtime: { node: process.version, onnxruntimeNode: packageInfo.version, sharp: sharp.versions.sharp },
  host: {
    platform: `${os.platform()} ${os.release()}`,
    architecture: os.arch(),
    logicalCpuCount: os.cpus().length,
    totalMemoryMb: Math.round(os.totalmem() / 1024 / 1024),
    rssBeforeModelLoadMb: rssBeforeLoadMb,
    rssAfterModelLoadAndWarmupMb: rssAfterLoadMb,
    peakProcessRssMb: systemMaxRssMb(),
    note: "This local benchmark runs the native model in one Node process; it does not measure the production parent-plus-child Railway container or a provider invoice.",
  },
  modelLoadAndWarmupMs,
  fixtureCount: fixtureRows.length,
  warmSampleCount: warmRows.length,
  warmProcessing: {
    wallMsP50: percentile(wallValues, 0.5),
    wallMsP95: percentile(wallValues, 0.95),
    nodeProcessCpuSecondsP50: percentile(cpuValues, 0.5),
    nodeProcessCpuSecondsP95: percentile(cpuValues, 0.95),
  },
  maximumSupportedImage: rows.find((row) => row.fixture === "8mp-dog-stress"),
  aggregateRetainedArtifactBytesForTenFixtures: aggregateRetainedBytes,
  measurements: rows,
  costDecision: {
    actualRailwayCpuPrice: null,
    actualStorageWriteAndRetentionPrice: null,
    actualEgressPrice: null,
    actualDodoFeesAndTaxBase: null,
    actualDodoPayoutAndFxCosts: null,
    verdict: "deferred until current provider plans, private-bucket billing, and Dodo account fees are verified; no local placeholder rate is presented as a production estimate",
    requiredBeforeCheckout: "Populate the release cost decision from verified platform scope and unit rates, then reconcile worst-case monthly allowance liability against funded capacity.",
  },
};
await mkdir(dirname(outputFile), { recursive: true });
await writeFile(outputFile, `${JSON.stringify(result, null, 2)}\n`);
console.log(JSON.stringify({
  outputFile,
  model: result.model,
  warmWallMsP50: result.warmProcessing.wallMsP50,
  warmWallMsP95: result.warmProcessing.wallMsP95,
  warmNodeCpuSecondsP50: result.warmProcessing.nodeProcessCpuSecondsP50,
  warmNodeCpuSecondsP95: result.warmProcessing.nodeProcessCpuSecondsP95,
  peakProcessRssMb: result.host.peakProcessRssMb,
  eightMegapixelWallMs: result.maximumSupportedImage.wallMs,
  costDecision: result.costDecision.verdict,
}, null, 2));
