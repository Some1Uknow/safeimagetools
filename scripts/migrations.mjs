import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const defaultMigrationsDirectory = path.resolve(here, "../database/migrations");

export async function applyMigrations(pool, migrationsDirectory = defaultMigrationsDirectory) {
  const files = (await readdir(migrationsDirectory))
    .filter((name) => /^\d{3}-[a-z0-9-]+\.sql$/.test(name))
    .sort();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL statement_timeout = '5s'");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", ["iloveimg-premium-migrations"]);
    await client.query(`
      CREATE TABLE IF NOT EXISTS premium_schema_migrations (
        name text PRIMARY KEY,
        checksum text NOT NULL,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `);

    const applied = new Map(
      (await client.query("SELECT name, checksum FROM premium_schema_migrations")).rows.map((row) => [row.name, row.checksum]),
    );
    const outcomes = [];
    for (const name of files) {
      const sql = await readFile(path.join(migrationsDirectory, name), "utf8");
      const checksum = createHash("sha256").update(sql).digest("hex");
      const recorded = applied.get(name);
      if (recorded && recorded !== checksum) {
        throw new Error(`Migration checksum mismatch: ${name}`);
      }
      if (recorded) {
        outcomes.push({ name, status: "unchanged", checksum });
        continue;
      }
      await client.query(sql);
      await client.query(
        "INSERT INTO premium_schema_migrations (name, checksum) VALUES ($1, $2)",
        [name, checksum],
      );
      outcomes.push({ name, status: "applied", checksum });
    }
    await client.query("COMMIT");
    return outcomes;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
