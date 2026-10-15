// Run the real worker for a bounded staging session, then stop its process group.
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

if (process.env.PREMIUM_DEPLOYMENT_ENVIRONMENT !== "staging") {
  throw new Error("This launcher is only for staging.");
}
const seconds = Number(process.env.STAGING_WORKER_SECONDS ?? 1800);
if (!Number.isInteger(seconds) || seconds < 60 || seconds > 3600) {
  throw new Error("Staging sessions must last 60–3600 seconds.");
}
const worker = spawn(process.execPath, ["--experimental-strip-types", fileURLToPath(new URL("../background-service/index.mjs", import.meta.url))], {
  env: process.env,
  stdio: "inherit",
  detached: true,
});
let stopping = false;
let forceTimer;
function signalGroup(signal) {
  if (!worker.pid) return;
  try { process.kill(-worker.pid, signal); } catch (error) {
    if (error.code !== "ESRCH") throw error;
  }
}
function stop() {
  if (stopping) return;
  stopping = true;
  signalGroup("SIGTERM");
  forceTimer = setTimeout(() => signalGroup("SIGKILL"), 5000);
}
const sessionTimer = setTimeout(stop, seconds * 1000);
process.once("SIGTERM", stop);
process.once("SIGINT", stop);
worker.once("error", () => {
  clearTimeout(sessionTimer);
  process.exitCode = 1;
});
worker.once("exit", (code) => {
  // A crashed parent can leave its native child behind; stop that group too.
  signalGroup("SIGKILL");
  clearTimeout(sessionTimer);
  clearTimeout(forceTimer);
  process.exitCode = stopping ? 0 : (code ?? 1);
});
