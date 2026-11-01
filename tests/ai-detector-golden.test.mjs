import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import test from "node:test";

const execFileAsync = promisify(execFile);
const manifestPath = process.env.AI_DETECTOR_GOLDEN_MANIFEST;
const modelPath = process.env.AI_DETECTOR_MODEL_PATH;

test("matches pinned Detectra CPU golden logits when labelled fixtures are configured", { skip: !manifestPath || !modelPath ? "Set AI_DETECTOR_GOLDEN_MANIFEST and AI_DETECTOR_MODEL_PATH for real-fixture golden testing." : false }, async () => {
  const directory = await mkdtemp(join(tmpdir(), "safeimagetools-ai-detector-"));
  const outputPath = join(directory, "golden.json");
  try {
    await execFileAsync("node", [
      "--experimental-strip-types",
      "scripts/benchmark-ai-detector.mjs",
      "--manifest",
      manifestPath,
      "--model",
      modelPath,
      "--output",
      outputPath,
    ]);
    const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
    const entries = Array.isArray(manifest) ? manifest : manifest.images;
    const expected = entries.filter(entry => entry.expectedCenterRawLogit !== undefined);
    assert.ok(expected.length > 0, "Golden manifest must include expectedCenterRawLogit values.");
    for (const requiredCase of ["orientation-6", "color-profile-srgb", "transparent-alpha"]) {
      assert.ok(entries.some(entry => entry.fixtureCase === requiredCase), `Golden manifest must include a ${requiredCase} fixture.`);
    }
    const report = JSON.parse(await readFile(outputPath, "utf8"));
    const rows = new Map(report.variants.center.rows.map(row => [row.filename, row]));
    for (const entry of expected) {
      const row = rows.get(entry.filename);
      assert.ok(row, `Missing center result for ${entry.filename}`);
      assert.ok(Math.abs(row.rawLogit - entry.expectedCenterRawLogit) <= (entry.logitTolerance ?? 0.001), `${entry.filename} raw logit drifted: ${row.rawLogit}`);
      if (entry.expectedCenterProbabilityCalibrated !== undefined) {
        assert.ok(Math.abs(row.probabilityCalibrated - entry.expectedCenterProbabilityCalibrated) <= (entry.probabilityTolerance ?? 0.0001), `${entry.filename} calibrated score drifted.`);
      }
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
