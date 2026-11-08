import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { copyFile, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import pg from "pg";
import { applyMigrations, defaultMigrationsDirectory } from "../../scripts/migrations.mjs";
import { requireImageTestDatabase } from "../support/image-premium-test.mjs";

test("011 extends batch task support on a schema migrated through 009 and preserves existing rows", async () => {
  const connectionString = requireImageTestDatabase();
  const schema = `batch_task_migration_${randomUUID().replaceAll("-", "")}`;
  const admin = new pg.Pool({ connectionString, max: 1, connectionTimeoutMillis: 3_000 });
  const migrationsThrough009 = await mkdtemp(path.join(tmpdir(), "batch-tasks-through-009-"));
  let schemaCreated = false;
  let isolated;
  try {
    await admin.query(`CREATE SCHEMA "${schema}"`);
    schemaCreated = true;
    isolated = new pg.Pool({
      connectionString,
      max: 1,
      connectionTimeoutMillis: 3_000,
      statement_timeout: 5_000,
      options: `-c search_path=${schema}`,
    });

    for (const name of await readdir(defaultMigrationsDirectory)) {
      if (/^00[1-9]-[a-z0-9-]+\.sql$/.test(name)) {
        await copyFile(path.join(defaultMigrationsDirectory, name), path.join(migrationsThrough009, name));
      }
    }
    const initial = await applyMigrations(isolated, migrationsThrough009);
    assert.equal(initial.at(-1)?.name, "009-batch-credit-wallet.sql");
    assert.equal(initial.at(-1)?.status, "applied");
    assert.deepEqual((await isolated.query("SELECT name FROM premium_schema_migrations ORDER BY name")).rows.map((row) => row.name).slice(-1), ["009-batch-credit-wallet.sql"]);

    const oldConstraint = (await isolated.query(`
      SELECT pg_get_constraintdef(oid) AS definition
      FROM pg_constraint
      WHERE conrelid = 'batch_credit_operations'::regclass AND conname = 'batch_credit_operations_task_check'
    `)).rows[0].definition;
    assert.match(oldConstraint, /'resize'/);
    assert.doesNotMatch(oldConstraint, /'crop'|'watermark'/);

    const userId = randomUUID();
    await isolated.query('INSERT INTO "user"(id,name,email,"emailVerified") VALUES($1,$1,$2,true)', [userId, `${userId}@example.test`]);
    const existingOperationId = randomUUID();
    const existingFingerprint = "a".repeat(64);
    const existingRequestHash = "b".repeat(64);
    await isolated.query(`
      INSERT INTO batch_credit_operations(id,user_id,task,fingerprint,request_hash,max_credits,reserved_credits,state,expires_at)
      VALUES($1,$2,'resize',$3,$4,1,1,'reserved',now()+interval '1 hour')
    `, [existingOperationId, userId, existingFingerprint, existingRequestHash]);

    const upgraded = await applyMigrations(isolated);
    assert.deepEqual(upgraded.filter((migration) => migration.status === "applied").map((migration) => migration.name), [
      "010-pricing-compatibility.sql",
      "011-batch-credit-tasks.sql",
      "012-sponsorship.sql",
      "013-sponsor-payment-routing.sql",
      "014-sponsor-http-traffic.sql",
      "015-sponsor-listing-details.sql",
    ]);
    assert.ok(upgraded.filter((migration) => migration.name.startsWith("00") && Number(migration.name.slice(0, 3)) <= 9).every((migration) => migration.status === "unchanged"));

    assert.deepEqual((await isolated.query(`
      SELECT id,task,fingerprint,request_hash,max_credits,reserved_credits,state
      FROM batch_credit_operations WHERE id=$1
    `, [existingOperationId])).rows[0], {
      id: existingOperationId,
      task: "resize",
      fingerprint: existingFingerprint,
      request_hash: existingRequestHash,
      max_credits: 1,
      reserved_credits: 1,
      state: "reserved",
    });

    for (const task of ["resize", "compress", "convert", "crop", "watermark"]) {
      await isolated.query(`
        INSERT INTO batch_credit_operations(id,user_id,task,fingerprint,request_hash,max_credits,reserved_credits,state,expires_at)
        VALUES($1,$2,$3,$4,$5,1,1,'reserved',now()+interval '1 hour')
      `, [randomUUID(), userId, task, randomUUID().replaceAll("-", "").padEnd(64, "0"), randomUUID().replaceAll("-", "").padEnd(64, "0")]);
    }
    await assert.rejects(
      isolated.query(`
        INSERT INTO batch_credit_operations(id,user_id,task,fingerprint,request_hash,max_credits,reserved_credits,state,expires_at)
        VALUES($1,$2,'circle-crop',$3,$4,1,1,'reserved',now()+interval '1 hour')
      `, [randomUUID(), userId, "c".repeat(64), "d".repeat(64)]),
      (error) => error.code === "23514",
    );
  } finally {
    await isolated?.end();
    if (schemaCreated) await admin.query(`DROP SCHEMA "${schema}" CASCADE`);
    await admin.end();
    await rm(migrationsThrough009, { recursive: true, force: true });
  }
});
