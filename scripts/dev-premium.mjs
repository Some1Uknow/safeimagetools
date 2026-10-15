import { stat } from "node:fs/promises";
import { resolve } from "node:path";
import { startLocalPremiumServer } from "../tests/support/premium-server.mjs";

process.env.PREMIUM_DEV_MODE = "1";
process.env.NODE_ENV = "development";
process.env.BETTER_AUTH_URL ??= "http://127.0.0.1:4345";

await stat(resolve("dist/index.html")).catch(() => {
  throw new Error("Build the static site first with `pnpm build` before starting the Premium local runtime.");
});

const runtime = await startLocalPremiumServer();
process.stdout.write(`Premium local development runtime listening at ${runtime.origin}\n`);

let closing = false;
const close = async () => {
  if (closing) return;
  closing = true;
  await runtime.close();
  const database = await import("../api/_lib/db.ts");
  await database.closeDatabasePool();
};

process.once("SIGINT", () => void close().finally(() => process.exit(0)));
process.once("SIGTERM", () => void close().finally(() => process.exit(0)));
