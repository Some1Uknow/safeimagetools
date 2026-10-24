import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import sharp from "sharp";
import {
  apiRequest,
  createGuestJob,
  createVerifiedTestUser,
  grantTestPremium,
  prepareImagePremiumTest,
  processNextImageWork,
  uploadAndSubmit,
} from "../support/image-premium-test.mjs";

const fixtures = new URL("../../reports/background-quality-2026-10-10/fixtures/", import.meta.url);
let setup;
let runtime;
let pool;
let baseURL;
let processor;
let imageJobs;
let imageMaintenance;
let imageConfig;

setup = await prepareImagePremiumTest();
({ runtime, pool, baseURL, imageProcessor: processor } = setup);
imageJobs = await import("../../api/_lib/image-jobs.ts");
imageMaintenance = await import("../../background-service/image-maintenance.mjs");
imageConfig = await import("../../api/_lib/image-config.ts");

async function json(response) {
  return response.json().catch(() => null);
}

async function completeJob({ action = "remove-background", cookie, bytes, contentType = "image/jpeg" } = {}) {
  const job = await createGuestJob({ baseURL, action, cookie });
  assert.equal(job.response.status, 201, JSON.stringify(job.body));
  const uploaded = await uploadAndSubmit({ baseURL, runtime, job, bytes, contentType, cookie: job.cookie });
  assert.equal(uploaded.uploaded.status, 204);
  assert.equal(uploaded.submitted.status, 200, await uploaded.submitted.text());
  const processed = await processNextImageWork({ pool, runtime, imageProcessor: processor, jobId: job.body.data.jobId });
  assert.equal(processed.work?.kind, "job");
  const statusResponse = await apiRequest(baseURL, `/api/images/status?jobId=${job.body.data.jobId}`, { method: "GET", cookie: job.cookie });
  const status = await json(statusResponse);
  return { job, uploaded, processed, statusResponse, status, cookie: job.cookie };
}

async function testFixture(name) {
  return readFile(new URL(name, fixtures));
}

async function issueSignedPreview(jobId, cookie) {
  const response = await apiRequest(baseURL, "/api/images/download", { body: { jobId, kind: "preview" }, cookie });
  const body = await json(response);
  assert.equal(response.status, 200, JSON.stringify(body));
  return body.data;
}

async function imageOutput(data) {
  const response = await fetch(data.downloadUrl);
  assert.equal(response.status, 200);
  const bytes = Buffer.from(await response.arrayBuffer());
  const metadata = await sharp(bytes).metadata();
  assert.equal(metadata.format, "png");
  assert.ok(metadata.width > 0 && metadata.height > 0);
  return { bytes, metadata };
}

test("Premium specification 03 image-processing gate", async (t) => {
  try {
    await t.test("I01 readiness, reservation-before-signing, and budget caps", async () => {
      await pool.query("UPDATE service_health SET image_ready = false, parent_heartbeat_at = now() WHERE singleton = true");
      const before = await pool.query("SELECT count(*)::int AS count FROM image_jobs");
      const refused = await apiRequest(baseURL, "/api/images/create", { body: { action: "remove-background" }, idempotencyKey: randomUUID() });
      assert.equal(refused.status, 503);
      assert.equal((await pool.query("SELECT count(*)::int AS count FROM image_jobs")).rows[0].count, before.rows[0].count);
      await pool.query("UPDATE service_health SET image_ready = true, parent_heartbeat_at = now() WHERE singleton = true");

      const ownerHash = createHash("sha256").update(randomUUID()).digest("hex");
      let sawCommittedReservation = false;
      const storage = {
        async createUpload(key) {
          const row = await pool.query("SELECT state, financial_reservation_micro_usd FROM image_jobs WHERE upload_key = $1", [key]);
          const budget = await pool.query("SELECT reserved_micro_usd FROM image_budget_periods WHERE scope = 'all' AND period_kind = 'day' AND period_start = (now() AT TIME ZONE 'UTC')::date");
          sawCommittedReservation = row.rows[0]?.state === "awaiting_upload" && Number(budget.rows[0]?.reserved_micro_usd) > 0;
          return { url: "https://storage.test.invalid/post", fields: { key } };
        },
      };
      const created = await imageJobs.createImageJob({
        owner: { ownerKey: `g:${ownerHash}`, userId: null, guestOwnerHash: ownerHash, guestProofHash: ownerHash, emailVerified: false },
        action: "remove-background", idempotencyKey: randomUUID(), pool, storage,
      });
      assert.equal(sawCommittedReservation, true);
      await imageJobs.cancelImageJob({
        owner: { ownerKey: `g:${ownerHash}`, userId: null, guestOwnerHash: ownerHash, guestProofHash: ownerHash, emailVerified: false },
        jobId: created.jobId, idempotencyKey: randomUUID(), pool,
      });

      const cap = imageConfig.IMAGE_LIMITS.allVariableDailyUsdMicro;
      await pool.query("UPDATE image_budget_periods SET spent_micro_usd = $1 WHERE scope = 'all' AND period_kind = 'day' AND period_start = (now() AT TIME ZONE 'UTC')::date", [cap]);
      const cappedBefore = await pool.query("SELECT count(*)::int AS count FROM image_jobs");
      const capped = await apiRequest(baseURL, "/api/images/create", { body: { action: "blur-background" }, idempotencyKey: randomUUID() });
      assert.equal(capped.status, 429);
      assert.equal((await pool.query("SELECT count(*)::int AS count FROM image_jobs")).rows[0].count, cappedBefore.rows[0].count);
      await pool.query("UPDATE image_budget_periods SET spent_micro_usd = 0 WHERE scope = 'all' AND period_kind = 'day' AND period_start = (now() AT TIME ZONE 'UTC')::date");
    });

    await t.test("I02 bounded direct upload and reusable permit semantics", async () => {
      const created = await createGuestJob({ baseURL });
      assert.equal(created.response.status, 201);
      const token = new URL(created.body.data.upload.url).pathname.split("/").at(-1);
      const maximum = Buffer.alloc(10 * 1024 * 1024, 4);
      const accepted = await runtime.imageStorage.acceptUpload(token, { fields: created.body.data.upload.fields, contentType: "image/png", bytes: maximum });
      assert.equal(accepted, true);
      const replay = await runtime.imageStorage.acceptUpload(token, { fields: created.body.data.upload.fields, contentType: "image/png", bytes: Buffer.from("replay") });
      assert.equal(replay, true, "a presigned POST remains reusable until it expires");
      const wrongKey = await runtime.imageStorage.acceptUpload(token, { fields: { key: "image-jobs/foreign/upload" }, contentType: "image/png", bytes: Buffer.from("x") });
      assert.equal(wrongKey, false);
      const oversized = await runtime.imageStorage.acceptUpload(token, { fields: created.body.data.upload.fields, contentType: "image/png", bytes: Buffer.alloc(10 * 1024 * 1024 + 1) });
      assert.equal(oversized, false);
      const cancelled = await apiRequest(baseURL, "/api/images/cancel", { body: { jobId: created.body.data.jobId }, cookie: created.cookie, idempotencyKey: randomUUID() });
      assert.equal(cancelled.status, 200);
    });

    await t.test("I03 worker snapshots the immutable canonical input", async () => {
      const source = await testFixture("01-clear-portrait.jpg");
      const result = await completeJob({ bytes: source });
      assert.equal(result.statusResponse.status, 200);
      assert.equal(result.status.data.state, "ready");
      assert.equal(result.status.data.previewUrl, null);
      assert.equal("canonicalKey" in result.status.data, false);
      const first = await imageOutput(await issueSignedPreview(result.job.body.data.jobId, result.cookie));
      const uploadKey = (await pool.query("SELECT upload_key FROM image_jobs WHERE id = $1", [result.job.body.data.jobId])).rows[0].upload_key;
      runtime.imageStorage.objects.set(uploadKey, { bytes: Buffer.from("replacement source"), contentType: "image/jpeg", lastModified: new Date() });
      const second = await imageOutput(await issueSignedPreview(result.job.body.data.jobId, result.cookie));
      assert.deepEqual(second.bytes, first.bytes);
      assert.equal(result.status.data.previewDimensions.width, first.metadata.width);
      assert.equal(result.status.data.previewDimensions.height, first.metadata.height);
    });

    await t.test("I04 model rejects corrupt/no-subject inputs and emits a decoded preview", async () => {
      const corrupt = await completeJob({ bytes: Buffer.from("not a JPEG") });
      assert.equal(corrupt.status.data.state, "failed");
      assert.equal(corrupt.status.data.errorCode, "invalid_image");
      const blank = await sharp({ create: { width: 48, height: 48, channels: 3, background: "white" } }).jpeg().toBuffer();
      const noSubject = await completeJob({ bytes: blank });
      assert.equal(noSubject.status.data.state, "failed");
      assert.equal(noSubject.status.data.errorCode, "no_clear_subject");
      assert.equal(noSubject.processed.result.ok, false);
    });

    await t.test("I05 EXIF-normalized dimensions and original-resolution HD", async () => {
      const photo = await testFixture("01-clear-portrait.jpg");
      const original = await sharp(photo).metadata();
      const oriented = await sharp(photo).withMetadata({ orientation: 6 }).toBuffer();
      const user = await createVerifiedTestUser({ baseURL, runtime, label: "i05" });
      await grantTestPremium(pool, user.id);
      const job = await createGuestJob({ baseURL, cookie: user.cookie });
      const uploaded = await uploadAndSubmit({ baseURL, runtime, job, bytes: oriented, cookie: user.cookie });
      assert.equal(uploaded.submitted.status, 200);
      await processNextImageWork({ pool, runtime, imageProcessor: processor, jobId: uploaded.jobId });
      const status = await json(await apiRequest(baseURL, `/api/images/status?jobId=${uploaded.jobId}`, { method: "GET", cookie: user.cookie }));
      assert.equal(status.data.state, "ready", JSON.stringify(status));
      assert.deepEqual(status.data.hdDimensions, { width: original.height, height: original.width });
      const previewScale = Math.min(0.65, 900 / Math.max(original.height, original.width));
      assert.deepEqual(status.data.previewDimensions, { width: Math.floor(original.height * previewScale), height: Math.floor(original.width * previewScale) });
      assert.equal(status.data.clientPreview, false);
      const artifacts = await pool.query("SELECT kind FROM image_artifacts WHERE job_id = $1 AND deleted_at IS NULL ORDER BY kind", [uploaded.jobId]);
      assert.deepEqual(artifacts.rows.map(row => row.kind), ["canonical", "full_mask", "preview", "preview_mask", "preview_source", "upload"], "paid previews must not expose full-size source/mask files");
      const local = await issueSignedPreview(uploaded.jobId, user.cookie);
      assert.equal(local.clientPreview, false);
      assert.equal(local.sourceUrl ?? null, null);
      assert.equal(local.maskUrl ?? null, null);
      const previewResponse = await fetch(local.downloadUrl);
      const metadata = await sharp(Buffer.from(await previewResponse.arrayBuffer())).metadata();
      assert.deepEqual({ width: metadata.width, height: metadata.height }, status.data.previewDimensions);
      await pool.query("UPDATE billing_subscriptions SET access_block_reason = 'refunded' WHERE user_id = $1", [user.id]);
      const freePreview = await issueSignedPreview(uploaded.jobId, user.cookie);
      assert.equal(freePreview.clientPreview, false, "a free reduced preview stays available after paid credits are blocked");
      await pool.query("UPDATE billing_subscriptions SET access_block_reason = NULL WHERE user_id = $1", [user.id]);
      const renderResponse = await apiRequest(baseURL, "/api/images/render", { body: { jobId: uploaded.jobId, strength: 0 }, cookie: user.cookie, idempotencyKey: randomUUID() });
      const render = await json(renderResponse);
      assert.equal(renderResponse.status, 202);
      const work = await imageJobs.claimNextImageWork({ pool });
      const { processClaimedImageWork } = await import("../../background-service/image-worker.mjs");
      await processClaimedImageWork({ pool, storage: runtime.imageStorage, processor, work });
      const hd = await apiRequest(baseURL, "/api/images/download", { body: { jobId: uploaded.jobId, kind: "hd", renderId: render.data.renderId }, cookie: user.cookie });
      const fullSize = await imageOutput((await json(hd)).data);
      assert.equal(fullSize.metadata.width, original.height);
      assert.equal(fullSize.metadata.height, original.width);
      assert.equal(fullSize.metadata.channels, 4, "HD background removal keeps an alpha channel");
      const fullSizeAlpha = (await sharp(fullSize.bytes).stats()).channels[3];
      assert.equal(fullSizeAlpha.min, 0, "HD background includes transparent pixels");
      assert.ok(fullSizeAlpha.max > 16, "HD cutout keeps a visible subject");
    });

    await t.test("I06 preview stays reduced and foreign owners cannot inspect or download", async () => {
      const source = await testFixture("03-dog.jpg");
      const result = await completeJob({ bytes: source });
      const status = result.status.data;
      assert.equal(status.hdDimensions.width > status.previewDimensions.width, true);
      assert.equal(status.previewUrl, null);
      const foreign = await createGuestJob({ baseURL });
      const foreignStatus = await apiRequest(baseURL, `/api/images/status?jobId=${result.job.body.data.jobId}`, { method: "GET", cookie: foreign.cookie });
      assert.equal(foreignStatus.status, 404);
      const foreignDownload = await apiRequest(baseURL, "/api/images/download", { body: { jobId: result.job.body.data.jobId, kind: "preview" }, cookie: foreign.cookie });
      assert.equal(foreignDownload.status, 404);
      assert.equal("fullMaskKey" in status, false);
      assert.equal("canonicalKey" in status, false);
      const privateRead = await fetch(new URL("/__test-storage/download/not-a-token", baseURL));
      assert.equal(privateRead.status, 403);
      const cancelled = await apiRequest(baseURL, "/api/images/cancel", { body: { jobId: foreign.body.data.jobId }, cookie: foreign.cookie, idempotencyKey: randomUUID() });
      assert.equal(cancelled.status, 200);
    });

    await t.test("I07 concurrent preview admissions leave credits untouched", async () => {
      const user = await createVerifiedTestUser({ baseURL, runtime, label: "i07" });
      await grantTestPremium(pool, user.id);
      await pool.query("UPDATE entitlement_periods SET consumed = 199, reserved = 0, attempt_count = 0 WHERE user_id = $1 AND period_index = 0", [user.id]);
      const owner = { ownerKey: `u:${user.id}`, userId: user.id, guestOwnerHash: null, guestProofHash: null, emailVerified: true };
      const attempts = await Promise.allSettled(Array.from({ length: 20 }, () => imageJobs.createImageJob({
        owner, action: "remove-background", idempotencyKey: randomUUID(), pool,
      })));
      const accepted = attempts.filter((response) => response.status === "fulfilled");
      assert.equal(accepted.length, 1);
      const period = await pool.query("SELECT consumed, reserved FROM entitlement_periods WHERE user_id = $1 AND period_index = 0", [user.id]);
      assert.equal(Number(period.rows[0].consumed), 199);
      assert.equal(Number(period.rows[0].reserved), 0);
      assert.equal(Number((await pool.query("SELECT pending_count FROM image_admission_state WHERE singleton = true")).rows[0].pending_count), 1);
      const created = accepted[0].value;
      await imageJobs.cancelImageJob({ owner, jobId: created.jobId, idempotencyKey: randomUUID(), pool });
      assert.equal((await pool.query("SELECT reserved FROM entitlement_periods WHERE user_id = $1 AND period_index = 0", [user.id])).rows[0].reserved, 0);
      assert.equal(Number((await pool.query("SELECT pending_count FROM image_admission_state WHERE singleton = true")).rows[0].pending_count), 0);
      assert.ok(created.upload.url);
    });

    await t.test("I07c purchased credits allow paid admission after the free daily limit", async () => {
      const user = await createVerifiedTestUser({ baseURL, runtime, label: "pack-admission" });
      await pool.query(`INSERT INTO purchased_credit_grants(payment_id,user_id,product_id,credits,provider_event_at) VALUES($1,$2,'pdt_max_test',75,now())`,[`pay_${randomUUID()}`,user.id]);
      await pool.query(`INSERT INTO image_owner_limits(owner_key,window_start,image_attempts,create_attempts) VALUES($1,current_date,3,3) ON CONFLICT(owner_key) DO UPDATE SET image_attempts=3`,[`u:${user.id}`]);
      const owner = { ownerKey: `u:${user.id}`, userId: user.id, guestOwnerHash: null, guestProofHash: null, emailVerified: true };
      const job = await imageJobs.createImageJob({ owner, action: "remove-background", idempotencyKey: randomUUID(), pool });
      const saved = (await pool.query('SELECT free_budget FROM image_jobs WHERE id=$1',[job.jobId])).rows[0];
      assert.equal(saved.free_budget,false,"credit buyers use the paid queue and budget");
      await imageJobs.cancelImageJob({ owner,jobId:job.jobId,idempotencyKey:randomUUID(),pool });
      assert.equal((await pool.query('SELECT consumed,reserved FROM purchased_credit_grants WHERE user_id=$1',[user.id])).rows[0].consumed,0,"preview admission does not consume a credit");
    });

    await t.test("I07b cancellation and worker claim have one database winner", async () => {
      const source = await testFixture("04-shoe.jpg");
      assert.equal(Number((await pool.query("SELECT pending_count FROM image_admission_state WHERE singleton = true")).rows[0].pending_count), 0);
      const job = await createGuestJob({ baseURL });
      assert.equal(job.response.status, 201);
      const uploaded = await uploadAndSubmit({ baseURL, runtime, job, bytes: source, cookie: job.cookie });
      assert.equal(uploaded.submitted.status, 200);
      const [cancelResponse, claim] = await Promise.all([
        apiRequest(baseURL, "/api/images/cancel", { body: { jobId: uploaded.jobId }, cookie: job.cookie, idempotencyKey: randomUUID() }),
        imageJobs.claimNextImageWork({ pool }),
      ]);
      const cancel = await json(cancelResponse);
      const row = await pool.query("SELECT state, lease_token FROM image_jobs WHERE id = $1", [uploaded.jobId]);
      if (claim) {
        assert.equal(claim.id, uploaded.jobId);
        assert.equal(cancelResponse.status, 409);
        assert.equal(row.rows[0].state, "processing");
        assert.equal(await imageJobs.failImageLease({ kind: "job", id: claim.id, leaseToken: claim.leaseToken, safeCode: "cancel_race_test", pool }), true);
      } else {
        assert.equal(cancelResponse.status, 200, JSON.stringify(cancel));
        assert.equal(row.rows[0].state, "failed");
      }
      assert.equal(Number((await pool.query("SELECT pending_count FROM image_admission_state WHERE singleton = true")).rows[0].pending_count), 0);
    });

    await t.test("I08 stale leases are terminally fenced and cannot finalize twice", async () => {
      const source = await testFixture("05-plant.jpg");
      const job = await createGuestJob({ baseURL });
      const uploaded = await uploadAndSubmit({ baseURL, runtime, job, bytes: source, cookie: job.cookie });
      const work = await imageJobs.claimNextImageWork({ pool });
      assert.equal(work.kind, "job");
      const recovered = await imageJobs.expireStaleImageLeases({ pool, now: new Date(Date.now() + imageConfig.IMAGE_LIMITS.leaseMs + 1) });
      assert.equal(recovered.failed, 1);
      assert.equal(await imageJobs.failImageLease({ kind: "job", id: work.id, leaseToken: work.leaseToken, safeCode: "stale_worker_lease", pool }), false);
      const status = await json(await apiRequest(baseURL, `/api/images/status?jobId=${uploaded.jobId}`, { method: "GET", cookie: job.cookie }));
      assert.equal(status.data.state, "failed");
      assert.equal(Number((await pool.query("SELECT attempts FROM image_jobs WHERE id = $1", [uploaded.jobId])).rows[0].attempts), 1);
    });

    await t.test("I09 failed processing spends its bounded reservation without refunding CPU admission", async () => {
      const job = await createGuestJob({ baseURL });
      const uploaded = await uploadAndSubmit({ baseURL, runtime, job, bytes: Buffer.from("not an image"), cookie: job.cookie });
      assert.equal(uploaded.uploaded.status, 204);
      assert.equal(uploaded.submitted.status, 200);
      await processNextImageWork({ pool, runtime, imageProcessor: processor, jobId: uploaded.jobId });
      const row = await pool.query("SELECT state, attempts, financial_actual_micro_usd FROM image_jobs WHERE id = $1", [uploaded.jobId]);
      assert.equal(row.rows[0].state, "failed");
      assert.equal(Number(row.rows[0].attempts), 1);
      assert.ok(Number(row.rows[0].financial_actual_micro_usd) > 0);
      assert.equal(await imageJobs.claimNextImageWork({ pool }), null, "deterministic invalid work is not retried");
    });

    await t.test("I10 local preview has no render calls; HD variants dedupe and cap at three", async () => {
      const user = await createVerifiedTestUser({ baseURL, runtime, label: "i10" });
      await grantTestPremium(pool, user.id);
      const source = await testFixture("06-bicycle.jpg");
      const job = await createGuestJob({ baseURL, action: "blur-background", cookie: user.cookie });
      assert.equal(job.response.status, 201);
      const uploaded = await uploadAndSubmit({ baseURL, runtime, job, bytes: source, cookie: user.cookie });
      assert.equal(uploaded.submitted.status, 200);
      await processNextImageWork({ pool, runtime, imageProcessor: processor, jobId: uploaded.jobId });
      const createdResponse = await apiRequest(baseURL, "/api/images/render", { body: { jobId: uploaded.jobId, strength: 10 }, cookie: user.cookie, idempotencyKey: randomUUID() });
      const created = await json(createdResponse);
      assert.equal(createdResponse.status, 202);
      assert.equal(created.data.state, "queued");
      const variantIds = [created.data.renderId];
      for (const strength of [20, 30]) {
        const response = await apiRequest(baseURL, "/api/images/render", { body: { jobId: uploaded.jobId, strength }, cookie: user.cookie, idempotencyKey: randomUUID() });
        const body = await json(response);
        assert.equal(response.status, 202);
        variantIds.push(body.data.renderId);
      }
      const duplicate = await json(await apiRequest(baseURL, "/api/images/render", { body: { jobId: uploaded.jobId, strength: 20 }, cookie: user.cookie, idempotencyKey: randomUUID() }));
      assert.equal(duplicate.data.reused, true);
      assert.equal(duplicate.data.renderId, variantIds[1]);
      const capped = await apiRequest(baseURL, "/api/images/render", { body: { jobId: uploaded.jobId, strength: 40 }, cookie: user.cookie, idempotencyKey: randomUUID() });
      assert.equal(capped.status, 429);
      for (const renderId of variantIds) {
        const work = await imageJobs.claimNextImageWork({ pool });
        assert.equal(work.kind, "render");
        const { processClaimedImageWork } = await import("../../background-service/image-worker.mjs");
        const result = await processClaimedImageWork({ pool, storage: runtime.imageStorage, processor, work });
        assert.equal(result.ready, true);
        const status = await json(await apiRequest(baseURL, `/api/images/status?jobId=${uploaded.jobId}&renderId=${renderId}`, { method: "GET", cookie: user.cookie }));
        assert.equal(status.data.render.state, "ready");
      }
      const hd = await apiRequest(baseURL, "/api/images/download", { body: { jobId: uploaded.jobId, kind: "hd", renderId: variantIds[0] }, cookie: user.cookie });
      const downloaded = await imageOutput((await json(hd)).data);
      const status = await json(await apiRequest(baseURL, `/api/images/status?jobId=${uploaded.jobId}`, { method: "GET", cookie: user.cookie }));
      assert.deepEqual({ width: downloaded.metadata.width, height: downloaded.metadata.height }, status.data.hdDimensions);
    });

    await t.test("I11 guest claim requires the original proof and does not charge a second AI unit", async () => {
      const source = await testFixture("08-product-flatlay.jpg");
      const job = await completeJob({ bytes: source });
      const user = await createVerifiedTestUser({ baseURL, runtime, label: "i11" });
      const claimed = await apiRequest(baseURL, "/api/images/claim", { body: { jobId: job.job.body.data.jobId }, cookie: `${user.cookie}; ${job.cookie}`, idempotencyKey: randomUUID() });
      assert.equal(claimed.status, 200, await claimed.text());
      const foreign = await createVerifiedTestUser({ baseURL, runtime, label: "i11-foreign" });
      const denied = await apiRequest(baseURL, "/api/images/claim", { body: { jobId: job.job.body.data.jobId }, cookie: foreign.cookie, idempotencyKey: randomUUID() });
      const wrongProof = await createGuestJob({ baseURL });
      const wrongProofDenied = await apiRequest(baseURL, "/api/images/claim", { body: { jobId: job.job.body.data.jobId }, cookie: `${foreign.cookie}; ${wrongProof.cookie}`, idempotencyKey: randomUUID() });
      assert.equal(denied.status, 401);
      assert.equal(wrongProofDenied.status, 404);
      await apiRequest(baseURL, "/api/images/cancel", { body: { jobId: wrongProof.body.data.jobId }, cookie: wrongProof.cookie, idempotencyKey: randomUUID() });
      const owner = await apiRequest(baseURL, `/api/images/status?jobId=${job.job.body.data.jobId}`, { method: "GET", cookie: user.cookie });
      assert.equal(owner.status, 200);
      assert.equal((await pool.query("SELECT count(*)::int AS count FROM usage_reservations WHERE job_id = $1", [job.job.body.data.jobId])).rows[0].count, 0);
    });

    await t.test("I12 expiry retains failed object-deletion references and releases capacity only after deletion", async () => {
      await imageMaintenance.processImageDeleteQueue({ pool, storage: runtime.imageStorage, limit: 100 });
      const created = await createGuestJob({ baseURL });
      const jobId = created.body.data.jobId;
      const uploadKey = (await pool.query("SELECT upload_key FROM image_jobs WHERE id = $1", [jobId])).rows[0].upload_key;
      runtime.imageStorage.objects.set(uploadKey, { bytes: Buffer.from("source"), contentType: "image/jpeg", lastModified: new Date() });
      const now = new Date();
      const retainedBefore = Number((await pool.query("SELECT retained_count FROM image_admission_state WHERE singleton = true")).rows[0].retained_count);
      await pool.query("UPDATE image_delete_queue SET due_at = $2 WHERE object_key <> $1", [uploadKey, new Date(now.getTime() + 24 * 60 * 60_000)]);
      await pool.query("UPDATE image_jobs SET awaiting_upload_expires_at = $2, upload_expires_at = $2 WHERE id = $1", [jobId, new Date(now.getTime() - 1_000)]);
      await pool.query("UPDATE image_artifacts SET delete_after = $2 WHERE object_key = $1", [uploadKey, new Date(now.getTime() - 1_000)]);
      const expired = await imageMaintenance.expireImageJobs({ pool, now, limit: 10 });
      assert.equal(expired.jobs, 1);
      const originalDelete = runtime.imageStorage.delete.bind(runtime.imageStorage);
      let failedOnce = false;
      runtime.imageStorage.delete = async (key) => {
        if (!failedOnce) { failedOnce = true; throw new Error("image_storage_unavailable"); }
        return originalDelete(key);
      };
      const first = await imageMaintenance.processImageDeleteQueue({ pool, storage: runtime.imageStorage, now, limit: 1 });
      assert.equal(first.retried, 1);
      assert.equal((await pool.query("SELECT count(*)::int AS count FROM image_delete_queue WHERE object_key = $1", [uploadKey])).rows[0].count, 1);
      const second = await imageMaintenance.processImageDeleteQueue({ pool, storage: runtime.imageStorage, now: new Date(now.getTime() + 61_000), limit: 1 });
      assert.equal(second.deleted, 1);
      assert.equal(runtime.imageStorage.objects.has(uploadKey), false);
      assert.equal(Number((await pool.query("SELECT retained_count FROM image_admission_state WHERE singleton = true")).rows[0].retained_count), retainedBefore - 1);
      runtime.imageStorage.delete = originalDelete;
      await imageMaintenance.pruneImageRows({ pool, now: new Date(now.getTime() + 8 * 24 * 60 * 60_000), limit: 100 });
      assert.equal((await pool.query("SELECT count(*)::int AS count FROM image_jobs WHERE id = $1", [jobId])).rows[0].count, 0);
      assert.equal((await pool.query("SELECT count(*)::int AS count FROM image_job_financial_audit WHERE job_id = $1", [jobId])).rows[0].count, 1);
    });

    await t.test("I13 locked global budgets stop a concurrent guest identity race before URLs", async () => {
      await pool.query("UPDATE image_budget_periods SET reserved_micro_usd = 0, spent_micro_usd = 0 WHERE scope = 'free' AND ((period_kind = 'day' AND period_start = (now() AT TIME ZONE 'UTC')::date) OR (period_kind = 'month' AND period_start = date_trunc('month', (now() AT TIME ZONE 'UTC')::date)::date))");
      const config = { ...imageConfig.getImageRuntimeConfig(), reservationMicroUsd: imageConfig.IMAGE_LIMITS.freeVariableDailyUsdMicro };
      const owners = Array.from({ length: 10 }, () => {
        const hash = createHash("sha256").update(randomUUID()).digest("hex");
        return { ownerKey: `g:${hash}`, userId: null, guestOwnerHash: hash, guestProofHash: hash, emailVerified: false };
      });
      let uploadPermits = 0;
      const storage = { createUpload: async (key) => { uploadPermits += 1; return { url: `https://storage.test.invalid/${key}`, fields: { key } }; } };
      const settled = await Promise.allSettled(owners.map((owner) => imageJobs.createImageJob({ owner, action: "remove-background", idempotencyKey: randomUUID(), pool, storage, config })));
      assert.equal(settled.filter((item) => item.status === "fulfilled").length, 1);
      assert.equal(uploadPermits, 1);
      const budget = await pool.query("SELECT reserved_micro_usd FROM image_budget_periods WHERE scope = 'free' AND period_kind = 'day' AND period_start = (now() AT TIME ZONE 'UTC')::date");
      assert.equal(Number(budget.rows[0].reserved_micro_usd), imageConfig.IMAGE_LIMITS.freeVariableDailyUsdMicro);
      const winner = settled.find((item) => item.status === "fulfilled").value;
      const job = await pool.query("SELECT owner_key FROM image_jobs WHERE id = $1", [winner.jobId]);
      const { cancelImageJob } = imageJobs;
      const winnerOwner = owners.find((owner) => owner.ownerKey === job.rows[0].owner_key);
      await cancelImageJob({ owner: winnerOwner, jobId: winner.jobId, idempotencyKey: randomUUID(), pool });
    });

    await t.test("I14 indexed idle claims return no work and do not reload the warm native model", async () => {
      assert.equal(await imageJobs.claimNextImageWork({ pool }), null);
      assert.equal(processor.model.revision, "Heliosoph/u2net-onnx@7fc34de");
      const indexes = await pool.query("SELECT indexname FROM pg_indexes WHERE tablename IN ('image_jobs', 'image_renders', 'image_delete_queue')");
      const names = new Set(indexes.rows.map((row) => row.indexname));
      assert.ok(names.has("image_jobs_queue_idx"));
      assert.ok(names.has("image_renders_queue_idx"));
      assert.ok(names.has("image_delete_queue_due_idx"));
    });
  } finally {
    await setup.close();
  }
});
