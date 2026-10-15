import pg from "pg";
import { databasePoolOptions } from "../api/_lib/db.ts";
import { createImageStorage } from "../api/_lib/image-storage.ts";
import { createNativeImageProcessor } from "./image-processor.mjs";
import { processClaimedImageWork } from "./image-worker.mjs";

const connectionString = process.env.DATABASE_UNPOOLED_URL ?? process.env.DATABASE_URL;
if (!connectionString) throw new Error("image_database_unavailable");
const { Pool } = pg;
const pool = new Pool(databasePoolOptions(connectionString, 1));
pool.on("error", () => undefined);

let storage;
let processor;
let busy = false;
let closing = false;

try {
  storage = createImageStorage();
  processor = await createNativeImageProcessor();
  process.send?.({ type: "ready", modelRevision: processor.model.revision, modelSha256: processor.model.sha256, modelBytes: processor.model.bytes });
} catch {
  process.send?.({ type: "startup_failed", safeCode: "image_model_unavailable" });
  await pool.end().catch(() => undefined);
  process.exit(1);
}

process.on("message", (message) => {
  if (closing || busy || !message || typeof message !== "object" || message.type !== "process" ||
      !["job", "render"].includes(message.kind) || typeof message.id !== "string" || typeof message.leaseToken !== "string") return;
  busy = true;
  void processClaimedImageWork({ pool, storage, processor, work: { kind: message.kind, id: message.id, leaseToken: message.leaseToken } })
    .then((result) => {
      process.send?.({ type: "work_finished", kind: message.kind, id: message.id, leaseToken: message.leaseToken, ok: result.ok === true, errorCode: result.errorCode ?? null });
    })
    .catch(() => {
      process.send?.({ type: "work_finished", kind: message.kind, id: message.id, leaseToken: message.leaseToken, ok: false, errorCode: "image_processing_failed" });
    })
    .finally(() => { busy = false; });
});

async function close() {
  if (closing) return;
  closing = true;
  await processor?.release().catch(() => undefined);
  await pool.end().catch(() => undefined);
}

process.once("SIGTERM", () => void close().finally(() => process.exit(0)));
process.once("SIGINT", () => void close().finally(() => process.exit(0)));
