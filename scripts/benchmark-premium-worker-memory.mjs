import { execFileSync } from "node:child_process";
import { fork } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { applyMigrations } from "./migrations.mjs";
import { requireImageTestDatabase } from "../tests/support/image-premium-test.mjs";
import { configurePremiumTestEnvironment } from "../tests/support/premium-server.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const evidencePath = resolve(root, "specs/premium/evidence/03-benchmark.json");
const databaseUrl = requireImageTestDatabase();
configurePremiumTestEnvironment();
process.env.DATABASE_URL = databaseUrl;
process.env.PREMIUM_WORKER_HEALTH_HOST = "127.0.0.1";
process.env.PREMIUM_WORKER_HEALTH_PORT = String(43_400 + Math.floor(Math.random() * 100));
process.env.PREMIUM_BUILD_VERSION = "premium-memory-test";

const database = new pg.Pool({ connectionString: databaseUrl, max: 2, connectionTimeoutMillis: 3_000, statement_timeout: 5_000 });
const workerPort = Number(process.env.PREMIUM_WORKER_HEALTH_PORT);
const appId = randomUUID();
let parent;
try {
  await applyMigrations(database);
  await database.query(`
    TRUNCATE image_job_financial_audit, image_jobs, image_rate_counters, image_owner_limits,
      image_budget_periods, image_worker_crashes RESTART IDENTITY CASCADE
  `);
  await database.query("UPDATE image_admission_state SET pending_count = 0, retained_count = 0, cost_breach = false WHERE singleton = true");
  await database.query("UPDATE service_health SET parent_heartbeat_at = now(), image_ready = false, image_circuit_open = false, safe_version = $1 WHERE singleton = true", [appId]);

  parent = fork(resolve(root, "background-service/index.mjs"), [], {
    execArgv: ["--experimental-strip-types"],
    stdio: ["ignore", "inherit", "inherit", "ipc"],
    env: { ...process.env, DATABASE_URL: databaseUrl, NODE_ENV: "test", PREMIUM_TEST_MODE: "1" },
  });
  const samples = [];
  const sample = () => {
    const entries = execFileSync("ps", ["-axo", "pid=,ppid=,rss="], { encoding: "utf8" })
      .split(/\r?\n/)
      .map((line) => line.trim().split(/\s+/).map(Number))
      .filter((values) => values.length >= 3 && values.every(Number.isFinite));
    const parentRow = entries.find(([pid]) => pid === parent.pid);
    const childRows = entries.filter(([, ppid]) => ppid === parent.pid);
    if (!parentRow) return;
    samples.push({
      parentRssMb: Number((parentRow[2] / 1024).toFixed(1)),
      childRssMb: Number((childRows.reduce((sum, row) => sum + row[2], 0) / 1024).toFixed(1)),
      processCount: 1 + childRows.length,
    });
  };
  const startedAt = Date.now();
  let ready = false;
  while (Date.now() - startedAt < 30_000) {
    sample();
    const health = await database.query("SELECT image_ready FROM service_health WHERE singleton = true");
    if (health.rows[0]?.image_ready === true) {
      ready = true;
      break;
    }
    if (parent.exitCode !== null) throw new Error(`premium_parent_exited_${parent.exitCode}`);
    await new Promise((resolveWait) => setTimeout(resolveWait, 200));
  }
  if (!ready) throw new Error("premium_image_child_did_not_become_ready");

  for (let index = 0; index < 20; index += 1) {
    sample();
    await new Promise((resolveWait) => setTimeout(resolveWait, 200));
  }
  const metrics = {
    measuredWith: "ps RSS sampling of local Railway parent-equivalent + forked image-child processes after child readiness",
    healthHost: "127.0.0.1",
    healthPort: workerPort,
    warmReadyMs: Date.now() - startedAt,
    sampleCount: samples.length,
    parentWarmRssMb: Math.max(...samples.map((item) => item.parentRssMb)),
    childWarmRssMb: Math.max(...samples.map((item) => item.childRssMb)),
    combinedWarmRssMb: Math.max(...samples.map((item) => item.parentRssMb + item.childRssMb)),
    processCount: Math.max(...samples.map((item) => item.processCount)),
    note: "This local idle-process sample includes the forked native model after warmup. The 8 MP peak in 03-benchmark.json was measured in the separate model process; their sum is a conservative cross-run estimate, not a simultaneous production-container peak.",
  };
  const current = JSON.parse(await readFile(evidencePath, "utf8"));
  current.fullParentChildIdleMemory = metrics;
  current.combinedIdlePlus8MpPeakEstimateMb = Number((metrics.combinedWarmRssMb + current.host.peakProcessRssMb).toFixed(1));
  await writeFile(evidencePath, `${JSON.stringify(current, null, 2)}\n`);
  console.log(JSON.stringify(metrics, null, 2));
} finally {
  if (parent && parent.exitCode === null) {
    parent.kill("SIGTERM");
    await new Promise((resolveExit) => parent.once("exit", resolveExit));
  }
  await database.end();
}
