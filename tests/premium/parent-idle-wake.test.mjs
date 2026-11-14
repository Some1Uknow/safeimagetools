import assert from "node:assert/strict";
import test from "node:test";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

// The parent must keep serving /health from process memory alone. A health endpoint that
// queries PostgreSQL would itself keep Neon compute permanently awake, and the parent must
// survive a temporarily unreachable database (it retries via wake cycles, not by crashing).
test("parent health endpoint stays database-free and the parent survives a dead database", async () => {
  const port = 4600 + Math.floor(Math.random() * 400);
  const child = spawn(process.execPath, ["--experimental-strip-types", fileURLToPath(new URL("../../background-service/index.mjs", import.meta.url))], {
    cwd: fileURLToPath(new URL("../../", import.meta.url)),
    env: {
      ...process.env,
      NODE_ENV: "test",
      PORT: String(port),
      // Port 1 on loopback refuses connections immediately; no local database is required.
      DATABASE_UNPOOLED_URL: `postgresql://postgres:postgres@127.0.0.1:1/safeimagetools_test?application_name=premium-test`,
      PREMIUM_WORKER_HEALTH_PORT: String(port),
      SPONSOR_RUNTIME_ENABLED: "",
      PREMIUM_IMAGE_IDLE_SLEEP_MS: "",
      PREMIUM_IDLE_SWEEP_MS: "",
      RAILWAY_API_ENABLED: "",
      PREMIUM_RESOURCE_METRICS: "",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  child.stdout.on("data", (chunk) => { output += chunk; });
  child.stderr.on("data", (chunk) => { output += chunk; });
  const unexpectedExit = new Promise((_, reject) => {
    child.once("exit", (code, signal) => reject(new Error(`parent exited early (code=${code} signal=${signal}): ${output.slice(-800)}`)));
  });
  unexpectedExit.catch(() => undefined);
  try {
    const deadline = Date.now() + 30_000;
    while (!output.includes("Premium parent health endpoint listening")) {
      if (Date.now() > deadline) throw new Error(`parent never announced its health endpoint: ${output.slice(-800)}`);
      await Promise.race([new Promise((resolve) => setTimeout(resolve, 250)), unexpectedExit]);
    }
    // Give the startup heartbeat and first poll a moment to fail against the dead database.
    await new Promise((resolve) => setTimeout(resolve, 1_500));
    const response = await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(5_000) });
    assert.equal(response.status, 200, "health must not depend on the database");
    const body = await response.json();
    assert.equal(body.ok, true);
    assert.equal(body.parent, "ready");
    assert.equal(typeof body.release, "object");
    assert.equal(body.imageReady, false);
    assert.equal(typeof body.imageCircuitOpen, "boolean");
    assert.equal(body.lastDbOkAgoMs, null, "no successful database round trip happened");
    assert.ok(Number.isInteger(body.idleSweepMs));
    const other = await fetch(`http://127.0.0.1:${port}/nope`, { signal: AbortSignal.timeout(5_000) });
    assert.equal(other.status, 404);
  } finally {
    child.kill("SIGTERM");
    await new Promise((resolve) => child.once("exit", resolve));
  }
}, 60_000);
