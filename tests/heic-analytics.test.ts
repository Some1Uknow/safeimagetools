import assert from "node:assert/strict";
import test from "node:test";
import { HeicAnalyticsFlow } from "../lib/heic-analytics.ts";
import type { AnalyticsEvent, AnalyticsProperties } from "../lib/analytics.ts";

const context = {
  tool_id: "heic-to-jpg",
  canonical_slug: "/heic-to-jpg",
  family: "conversion",
  operation: "heic-to-jpeg",
};

const diagnostics = {
  browser_reported_mime_type: "image/heic" as const,
  normalized_extension: "heic" as const,
  heif_container_brand: "heic" as const,
  validation_stage: "container_signature" as const,
  normalized_error_code: "none" as const,
};

function makeFlow() {
  const events: Array<{ event: AnalyticsEvent; properties: AnalyticsProperties; immediate: boolean }> = [];
  const flow = new HeicAnalyticsFlow({
    context,
    taskAttemptId: "attempt-123",
    exportId: "export-456",
    diagnostics,
    track: (event, properties, immediate = false) => events.push({ event, properties, immediate }),
  });
  return { flow, events };
}

test("HEIC success emits each lifecycle stage once with stable IDs and immediate terminal delivery", () => {
  const { flow, events } = makeFlow();
  flow.start();
  flow.start();
  flow.imageDecoded("native_browser");
  flow.imageDecoded("libheif_worker");
  flow.jpegEncodingStarted("native_browser");
  flow.jpegEncodingStarted("libheif_worker");
  flow.succeed({ decoderPath: "native_browser", outputBytes: 1500, outputWidth: 1200, outputHeight: 800 });
  flow.succeed({ decoderPath: "native_browser", outputBytes: 1500, outputWidth: 1200, outputHeight: 800 });
  flow.download();
  flow.download();

  assert.deepEqual(events.map((entry) => entry.event), [
    "upload_started",
    "image_loaded",
    "export_started",
    "export_completed",
    "result_viewed",
    "download_clicked",
    "download_clicked",
  ]);
  for (const { properties } of events) {
    assert.equal(properties.task_attempt_id, "attempt-123");
    assert.equal(properties.export_id, "export-456");
    assert.equal(properties.browser_reported_mime_type, "image/heic");
    assert.equal("filename" in properties, false);
  }
  assert.equal(events[3].properties.decoder_path, "native_browser");
  assert.equal(events[3].properties.conversion_outcome, "success");
  assert.equal(events[3].properties.normalized_error_code, "none");
  assert.equal(events[0].immediate, true);
  assert.equal(events[1].immediate, true);
  assert.equal(events[2].immediate, true);
  assert.equal(events[3].immediate, true);
  assert.equal(events[4].immediate, true);
  assert.equal(events[5].properties.download_click_index, 1);
  assert.equal(events[6].properties.download_click_index, 2);
  assert.equal(events[5].immediate, true);
});

test("HEIC validation failure emits one failure event and preserves its normalized rejection stage", () => {
  const { flow, events } = makeFlow();
  flow.start();
  flow.fail("upload_failed", "unsupported_format", {
    ...diagnostics,
    heif_container_brand: "other",
    validation_stage: "container_signature",
    normalized_error_code: "unsupported_container",
  });
  flow.fail("upload_failed", "unsupported_format", diagnostics);

  assert.deepEqual(events.map((entry) => entry.event), ["upload_started", "upload_failed"]);
  assert.equal(events[1].properties.failure_category, "unsupported_format");
  assert.equal(events[1].properties.validation_stage, "container_signature");
  assert.equal(events[1].properties.normalized_error_code, "unsupported_container");
  assert.equal(events[1].properties.conversion_outcome, "failure");
  assert.equal(events[1].immediate, true);
});

test("HEIC cancellation is distinct from a conversion failure and blocks later success events", () => {
  const { flow, events } = makeFlow();
  flow.start();
  flow.cancel();
  flow.succeed({ decoderPath: "native_browser", outputBytes: 1500, outputWidth: 1200, outputHeight: 800 });

  assert.deepEqual(events.map((entry) => entry.event), ["upload_started", "upload_failed"]);
  assert.equal(events[1].properties.conversion_outcome, "cancelled");
  assert.equal(events[1].properties.normalized_error_code, "cancelled");
});
