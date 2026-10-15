import pg from "pg";
import { databasePoolOptions } from "../api/_lib/db.ts";
import { getPremiumBillingConfig } from "../api/_lib/billing.ts";
import { createDodoClient } from "../api/_lib/dodo-client.ts";
import { createImageStorage } from "../api/_lib/image-storage.ts";
import { processBillingInbox, reconcileStaleSubscriptions } from "../background-service/maintenance.mjs";
import { runImageMaintenance } from "../background-service/image-maintenance.mjs";

const command = process.argv[2];
if (!new Set(["inbox", "reconcile", "cleanup"]).has(command)) {
  process.stderr.write("Usage: pnpm premium:maintenance <inbox|reconcile|cleanup>\n");
  process.exitCode = 2;
} else {
  const connectionString = process.env.DATABASE_UNPOOLED_URL ?? process.env.DATABASE_URL;
  if (!connectionString) throw new Error("Set DATABASE_UNPOOLED_URL or DATABASE_URL for bounded Premium maintenance.");
  const pool = new pg.Pool(databasePoolOptions(connectionString, 2));
  try {
    let result;
    if (command === "inbox") {
      result = await processBillingInbox({
        pool,
        provider: createDodoClient(process.env),
        config: getPremiumBillingConfig(process.env),
        limit: 10,
      });
    } else if (command === "reconcile") {
      result = await reconcileStaleSubscriptions({
        pool,
        provider: createDodoClient(process.env),
        config: getPremiumBillingConfig(process.env),
        limit: 50,
      });
    } else {
      result = await runImageMaintenance({ pool, storage: createImageStorage(), limit: 100 });
    }
    process.stdout.write(`${JSON.stringify({ command, result })}\n`);
  } finally {
    await pool.end();
  }
}
