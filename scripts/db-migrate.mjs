import pg from "pg";
import { databasePoolOptions } from "../api/_lib/db.ts";
import { applyMigrations } from "./migrations.mjs";

const connectionVariable = process.env.DATABASE_UNPOOLED_URL ? "DATABASE_UNPOOLED_URL" : "DATABASE_URL";
const connectionString = process.env[connectionVariable];
if (!connectionString) {
  throw new Error("Set DATABASE_UNPOOLED_URL or DATABASE_URL explicitly before applying database migrations.");
}

const pool = new pg.Pool(databasePoolOptions(connectionString, 1));
try {
  const outcomes = await applyMigrations(pool);
  for (const outcome of outcomes) {
    process.stdout.write(`${outcome.status} ${outcome.name} sha256:${outcome.checksum}\n`);
  }
} finally {
  await pool.end();
}
