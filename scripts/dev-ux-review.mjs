// Local-only UI review: isolated test database, in-memory files and native image processing.
import { prepareImagePremiumTest } from "../tests/support/image-premium-test.mjs";

const port = Number(process.env.PREMIUM_TEST_PORT ?? 48379);
const test = await prepareImagePremiumTest({ port, autoProcessImages: true });
let closing = false;
let pendingHeartbeat;

async function heartbeat() {
  if (closing || pendingHeartbeat) return;
  pendingHeartbeat = (async () => {
    const workerError = test.runtime.automaticWorkerError();
    await test.pool.query(
      "UPDATE service_health SET parent_heartbeat_at = now(), image_ready = $1 WHERE singleton = true AND safe_version = 'premium-image-test'",
      [workerError === null],
    );
    if (workerError) console.error("Local image worker failed:", workerError);
  })();
  try { await pendingHeartbeat; }
  catch (error) { console.error("Local image worker heartbeat failed:", error.message); }
  finally { pendingHeartbeat = undefined; }
}

await heartbeat();
const timer = setInterval(() => void heartbeat(), 15_000);
async function close() {
  if (closing) return;
  closing = true;
  clearInterval(timer);
  await pendingHeartbeat?.catch(() => {});
  await test.close();
  process.exit(0);
}
process.once("SIGINT", () => void close());
process.once("SIGTERM", () => void close());
console.log(`Local-only UX review: ${test.baseURL}/background-remover`);
console.log("Files and test sessions reset when this review server restarts.");
await new Promise(() => {});
