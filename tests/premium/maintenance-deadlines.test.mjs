import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { applyMigrations } from "../../scripts/migrations.mjs";
import { requireImageTestDatabase } from "../support/image-premium-test.mjs";
import { nextMaintenanceDelay } from "../../background-service/maintenance-deadlines.mjs";

test("durable maintenance deadlines use real rows and the database clock", async t => {
  const url = new URL(requireImageTestDatabase());
  const admin = new pg.Pool({ connectionString: url.href });
  const name = `safeimagetools_deadlines_${randomUUID().replaceAll("-", "")}_test`;
  await admin.query(`CREATE DATABASE "${name}"`);
  url.pathname = "/" + name;
  const pool = new pg.Pool({ connectionString: url.href });
  t.after(async () => { await pool.end(); await admin.query(`DROP DATABASE "${name}"`); await admin.end(); });
  await applyMigrations(pool);
  const within = (value, ms) => assert.ok(value > ms - 2_000 && value <= ms + 1_000, `${value} should be near ${ms}`);
  await t.test("empty queues have no periodic deadline", async () => assert.equal(await nextMaintenanceDelay(pool), null));
  await t.test("a new process reconstructs a fifteen-second billing retry", async () => {
    await pool.query("INSERT INTO billing_events(webhook_id,business_id,event_type,resource_type,resource_id,state,due_at) VALUES('wh_deadline','biz_test','payment.succeeded','payment','pay_test','pending',now()+interval '15 seconds')");
    within(await nextMaintenanceDelay(pool), 15_000);
    await pool.query("UPDATE billing_events SET state='processing',lease_token=$1,lease_until=now()+interval '30 seconds' WHERE webhook_id='wh_deadline'", [randomUUID()]);
    within(await nextMaintenanceDelay(pool), 30_000);
    await pool.query("DELETE FROM billing_events");
  });
  const id = randomUUID();
  await pool.query(`INSERT INTO image_jobs(id,owner_key,guest_owner_hash,action,state,create_idempotency_key,create_body_hash,upload_key,upload_expires_at,awaiting_upload_expires_at,financial_reservation_micro_usd,budget_day,budget_month)
    VALUES($1,'guest:test',$2,'remove-background','awaiting_upload',$3,$2,'test/upload',now()+interval '1 minute',now()+interval '10 minutes',10000,current_date,date_trunc('month',now())::date)`, [id, "a".repeat(64), randomUUID()]);
  await t.test("upload expiry survives idle and cleanup keeps its existing pacing", async () => {
    within(await nextMaintenanceDelay(pool), 600_000);
    await pool.query("UPDATE image_jobs SET awaiting_upload_expires_at=now()-interval '1 second' WHERE id=$1", [id]);
    within(await nextMaintenanceDelay(pool, { cleanupNotBefore: Date.now() + 60_000 }), 60_000);
  });
  await t.test("future queued work has a wake before its expiry", async () => {
    await pool.query("UPDATE image_jobs SET state='queued',due_at=now()+interval '20 seconds' WHERE id=$1", [id]);
    within(await nextMaintenanceDelay(pool), 20_000);
  });
  await t.test("object deletion retries retain their own deadline", async () => {
    await pool.query("UPDATE image_jobs SET state='failed' WHERE id=$1", [id]);
    await pool.query("INSERT INTO image_artifacts(object_key,job_id,kind,bytes,delete_after) VALUES('test/upload',$1,'upload',100,now())", [id]);
    await pool.query("INSERT INTO image_delete_queue(object_key,job_id,due_at) VALUES('test/upload',$1,now()+interval '45 seconds')", [id]);
    within(await nextMaintenanceDelay(pool), 45_000);
    await pool.query("DELETE FROM image_jobs WHERE id=$1", [id]);
  });
  await t.test("daily sponsorship work is a real deadline, not the empty minute job", async () => {
    await pool.query("UPDATE sponsor_jobs SET next_run_at=now()+interval '1 day' WHERE name IN ('traffic','http-traffic')");
    await pool.query("UPDATE sponsor_jobs SET next_run_at=now() WHERE name='maintenance'");
    within(await nextMaintenanceDelay(pool, { sponsorshipEnabled: true }), 86_400_000);
    await pool.query("INSERT INTO sponsor_events(webhook_id,subscription_id,due_at) VALUES('wh_sponsor_deadline','sub_test',now()+interval '15 minutes')");
    within(await nextMaintenanceDelay(pool, { sponsorshipEnabled: true }), 900_000);
    assert.equal(await nextMaintenanceDelay(pool, { sponsorshipEnabled: true, sponsorInFlight: true }), null);
  });
});
