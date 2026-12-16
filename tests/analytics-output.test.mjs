import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { verifyAnalyticsOutput } from "../scripts/verify-analytics-output.mjs";

test("production analytics rejects a missing token", async () => {
  await assert.rejects(verifyAnalyticsOutput({ token: " " }), /PUBLIC_MIXPANEL_TOKEN/);
});

test("production analytics rejects compiled-out capture and accepts configured capture", async t => {
  const directory = await mkdtemp(join(tmpdir(), "analytics-output-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await writeFile(join(directory, "analytics.js"), "function capture(event, properties){}");
  await assert.rejects(verifyAnalyticsOutput({ token: "fixture-token", directory }), /missing configured/);
  await writeFile(join(directory, "analytics.js"), 'init("fixture-token"); function capture(event) { client.track(event, {is_internal: true}); }');
  await verifyAnalyticsOutput({ token: "fixture-token", directory });
  await assert.rejects(verifyAnalyticsOutput({ token: "wrong-project-token", directory }), /missing configured/);
});

test("analytics excludes file details and exact editor inputs", async () => {
  const { allowedAnalyticsKey } = await import("../lib/analytics-privacy.ts");
  for (const key of ["filename", "image_data", "output_bytes", "batch_output_bytes", "resize_width", "resize_height", "output_width", "output_height", "target_kb", "control_value"]) {
    assert.equal(allowedAnalyticsKey(key), false, key);
  }
  for (const key of ["output_size_bucket", "success", "error_category"]) {
    assert.equal(allowedAnalyticsKey(key), true, key);
  }
});
