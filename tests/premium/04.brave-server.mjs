import { prepareImagePremiumTest } from "../support/image-premium-test.mjs";

const test = await prepareImagePremiumTest({ port: 4345, autoProcessImages: true });
const heartbeat = setInterval(() => {
  void test.pool.query("UPDATE service_health SET parent_heartbeat_at = now(), updated_at = now() WHERE singleton = true")
    .catch((error) => console.error("Local Brave smoke heartbeat failed:", error.message));
}, 30_000);
heartbeat.unref();
let closing = false;

async function stop(signal) {
  if (closing) return;
  closing = true;
  clearInterval(heartbeat);
  console.log(`Closing the local Brave smoke runtime after ${signal}.`);
  await test.close();
}

process.once("SIGINT", () => void stop("SIGINT").finally(() => process.exit(0)));
process.once("SIGTERM", () => void stop("SIGTERM").finally(() => process.exit(0)));
console.log(`Test-only image runtime ready for a visible Brave smoke at ${test.baseURL}.`);
await new Promise(() => {});
