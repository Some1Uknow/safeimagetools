import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readdir, copyFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import pg from 'pg';
import { applyMigrations, defaultMigrationsDirectory } from '../../scripts/migrations.mjs';
import { requireImageTestDatabase } from '../support/image-premium-test.mjs';
import { getPremiumBillingConfig } from '../../api/_lib/billing.ts';
import { getAccessSnapshot } from '../../api/_lib/entitlements.ts';
import { configurePremiumTestEnvironment } from '../support/premium-server.mjs';
import { processClaimedImageWork } from '../../background-service/image-worker.mjs';
import { reserveAiCredit } from '../../api/_lib/credits.ts';
import { LIVE_SUBSCRIPTION_PRODUCT_IDS, PREMIUM_PLANS } from '../../lib/premium-pricing.ts';

const liveEnv = {DODO_PAYMENTS_ENVIRONMENT:'live_mode',DODO_BUSINESS_ID:'biz_fixture',PREMIUM_SITE_ORIGIN:'https://safeimagetools.com',DODO_PREMIUM_MONTHLY_PRODUCT_ID:LIVE_SUBSCRIPTION_PRODUCT_IDS.monthly,DODO_PREMIUM_YEARLY_PRODUCT_ID:LIVE_SUBSCRIPTION_PRODUCT_IDS.yearly};
test('LIVE config preserves exact original product IDs; TEST must use separate IDs',()=>{
 const config=getPremiumBillingConfig(liveEnv);
 assert.equal(config.monthlyProductId,'pdt_0NpoLbvINZxc7lS4PrBvN');assert.equal(config.yearlyProductId,'pdt_0NpoLbx5OfAvS12SNPj1g');
 assert.equal(PREMIUM_PLANS.monthly.amountCents,199);assert.equal(PREMIUM_PLANS.yearly.amountCents,1999);
 assert.throws(()=>getPremiumBillingConfig({...liveEnv,DODO_PREMIUM_MONTHLY_PRODUCT_ID:'pdt_replacement'}),e=>e.code==='billing_contract_configuration_mismatch');
 assert.throws(()=>getPremiumBillingConfig({...liveEnv,DODO_PAYMENTS_ENVIRONMENT:'test_mode'}),e=>e.code==='billing_environment_mismatch');
 const sandbox=getPremiumBillingConfig({...liveEnv,DODO_PAYMENTS_ENVIRONMENT:'test_mode',DODO_PREMIUM_MONTHLY_PRODUCT_ID:'pdt_0NpUN0LkMTAFRCvaOUgxz',DODO_PREMIUM_YEARLY_PRODUCT_ID:'pdt_0NpUNDYLcfCsmUc9y5rGs'});
 assert.equal(sandbox.environment,'test_mode');
});

test('production-shaped customer and in-flight legacy jobs survive additive migrations without reset or double debit',async()=>{
 const pool=new pg.Pool({connectionString:requireImageTestDatabase(),max:2});
 try {
  const oldDirectory=await mkdtemp(path.join(tmpdir(),'sit-old-schema-test-'));
  for(const name of await readdir(defaultMigrationsDirectory))if(/^00[1-7]-/.test(name))await copyFile(path.join(defaultMigrationsDirectory,name),path.join(oldDirectory,name));
  await applyMigrations(pool,oldDirectory);
  const userId=randomUUID(),customerId='cus_synthetic_first_customer',subscriptionId='sub_synthetic_first_customer';
  const anchor=new Date('2026-10-22T08:44:00Z'),paidThrough=new Date('2026-11-22T08:44:00Z');
  await pool.query('INSERT INTO "user"(id,name,email,"emailVerified") VALUES($1,$2,$3,true)',[userId,'Synthetic first customer','first-customer-fixture@example.test']);
  const historicalBatchOperationId=randomUUID();
  await pool.query(`INSERT INTO batch_credit_operations(id,user_id,task,fingerprint,request_hash,max_credits,reserved_credits,state,expires_at)
    VALUES($1,$2,'resize',$3,$4,1,1,'reserved',now()+interval '1 hour')`,[historicalBatchOperationId,userId,'c'.repeat(64),'d'.repeat(64)]);
  await pool.query("INSERT INTO billing_customers(user_id,customer_id,creation_state,billing_cycle_anchor_at) VALUES($1,$2,'ready',$3)",[userId,customerId,anchor]);
  await pool.query(`INSERT INTO billing_subscriptions(provider_subscription_id,user_id,customer_id,product_id,plan,currency,provider_status,last_confirmed_paid_from,last_confirmed_paid_through,last_verified_at)
   VALUES($1,$2,$3,$4,'monthly','USD','active',$5,$6,$5)`,[subscriptionId,userId,customerId,LIVE_SUBSCRIPTION_PRODUCT_IDS.monthly,anchor,paidThrough]);
  await pool.query('INSERT INTO entitlement_periods(user_id,period_index,period_start,period_end,consumed,reserved,attempt_count) VALUES($1,0,$2,$3,7,2,9)',[userId,anchor,paidThrough]);
  const createLegacyJob=async(state,reservationState)=>{
   const id=randomUUID();await pool.query(`INSERT INTO image_jobs(id,owner_key,user_id,action,state,create_idempotency_key,create_body_hash,upload_key,upload_expires_at,awaiting_upload_expires_at,financial_reservation_micro_usd,budget_day,budget_month,job_expires_at,ready_at,preview_key)
    VALUES($1,$2,$3,'remove-background',$4,$5,$6,$7,$8,$8,10000,current_date,current_date,$9,$10,$11)`,[id,`u:${userId}`,userId,state,randomUUID(),'a'.repeat(64),`${id}/upload`,paidThrough,paidThrough,state==='ready'?anchor:null,state==='ready'?`${id}/preview`:null]);
   await pool.query('INSERT INTO usage_reservations(id,job_id,owner_key,user_id,period_index,state,reserved_micro_usd) VALUES($1,$2,$3,$4,0,$5,10000)',[randomUUID(),id,`u:${userId}`,userId,reservationState]);return id;
  };
  const completed=await createLegacyJob('ready','consumed');const pending=await createLegacyJob('queued','reserved');
  const before=(await pool.query('SELECT * FROM entitlement_periods WHERE user_id=$1',[userId])).rows[0];
  // Also exercise the already-consolidated staging schema (008/009) and a
  // historical pack balance before the compatibility migration is applied.
  for(const name of await readdir(defaultMigrationsDirectory))if(/^00[89]-/.test(name))await copyFile(path.join(defaultMigrationsDirectory,name),path.join(oldDirectory,name));
  await applyMigrations(pool,oldDirectory);
  await pool.query("INSERT INTO purchased_credit_grants(payment_id,user_id,product_id,credits,consumed,reserved,provider_event_at) VALUES('pay_historical_fixture',$1,'pdt_pack_fixture',10,3,1,$2)",[userId,anchor]);
  // A previously misclassified 100-credit staging subscriber is upgraded without
  // clearing consumption; expired history must not be rewritten.
  const revisedUser=randomUUID();await pool.query('INSERT INTO "user"(id,name,email,"emailVerified") VALUES($1,$1,$2,true)',[revisedUser,`${revisedUser}@example.test`]);
  await pool.query("INSERT INTO billing_customers(user_id,customer_id,creation_state,billing_cycle_anchor_at) VALUES($1,$2,'ready',now())",[revisedUser,`cus_${revisedUser}`]);
  await pool.query(`INSERT INTO billing_subscriptions(provider_subscription_id,user_id,customer_id,product_id,plan,currency,provider_status,monthly_credit_allowance,last_verified_at)
    VALUES($1,$2,$3,$4,'monthly','USD','active',100,now())`,[`sub_${revisedUser}`,revisedUser,`cus_${revisedUser}`,LIVE_SUBSCRIPTION_PRODUCT_IDS.monthly]);
  await pool.query(`INSERT INTO entitlement_periods(user_id,period_index,period_start,period_end,quota,consumed,reserved)
    VALUES($1,0,now()-interval '60 days',now()-interval '30 days',100,4,0),($1,1,now()-interval '1 day',now()+interval '29 days',100,17,3)`,[revisedUser]);
  const outcomes=await applyMigrations(pool);assert.deepEqual(outcomes.filter(x=>x.status==='applied').map(x=>x.name),['010-pricing-compatibility.sql','011-batch-credit-tasks.sql']);
  assert.deepEqual((await pool.query('SELECT id,task,fingerprint,request_hash,max_credits,reserved_credits,state FROM batch_credit_operations WHERE id=$1',[historicalBatchOperationId])).rows[0],{
   id:historicalBatchOperationId,task:'resize',fingerprint:'c'.repeat(64),request_hash:'d'.repeat(64),max_credits:1,reserved_credits:1,state:'reserved'
  });
  const taskConstraint=(await pool.query(`SELECT pg_get_constraintdef(oid) AS definition FROM pg_constraint WHERE conrelid='batch_credit_operations'::regclass AND conname='batch_credit_operations_task_check'`)).rows[0].definition;
  for(const task of ['resize','compress','convert','crop','watermark'])assert.match(taskConstraint,new RegExp(`'${task}'`));
  assert.deepEqual((await pool.query('SELECT quota,consumed,reserved FROM entitlement_periods WHERE user_id=$1 ORDER BY period_index',[revisedUser])).rows,[{quota:100,consumed:4,reserved:0},{quota:200,consumed:17,reserved:3}]);
  assert.deepEqual((await pool.query("SELECT credits,consumed,reserved,blocked FROM purchased_credit_grants WHERE payment_id='pay_historical_fixture'")).rows[0],{credits:10,consumed:3,reserved:1,blocked:false});
  assert.deepEqual((await pool.query('SELECT * FROM entitlement_periods WHERE user_id=$1',[userId])).rows[0],before);
  let access=await getAccessSnapshot(pool,userId,new Date('2026-10-23T08:00:00Z'));
  assert.equal(access.premiumActive,true);assert.equal(access.usage.total,200);assert.equal(access.usage.remaining,191);assert.equal(access.paidThrough,paidThrough.toISOString());
  const contract=(await pool.query('SELECT * FROM billing_subscriptions WHERE provider_subscription_id=$1',[subscriptionId])).rows[0];
  assert.equal(contract.product_id,LIVE_SUBSCRIPTION_PRODUCT_IDS.monthly);assert.equal(contract.monthly_credit_allowance,200);
  assert.equal((await pool.query('SELECT billing_cycle_anchor_at FROM billing_customers WHERE user_id=$1',[userId])).rows[0].billing_cycle_anchor_at.toISOString(),anchor.toISOString());
  assert.equal((await pool.query('SELECT credit_consumed FROM image_jobs WHERE id=$1',[completed])).rows[0].credit_consumed,true);
  assert.equal((await pool.query('SELECT credit_consumed FROM image_jobs WHERE id=$1',[pending])).rows[0].credit_consumed,false);
  assert.equal((await pool.query('SELECT state FROM usage_reservations WHERE job_id=$1',[pending])).rows[0].state,'reserved');
  const renderId=randomUUID();await pool.query(`INSERT INTO image_renders(id,job_id,owner_key,strength,settings_hash,state,budget_reserved_micro_usd,budget_day,budget_month) VALUES($1,$2,$3,0,$4,'queued',10000,current_date,current_date)`,[renderId,completed,`u:${userId}`,'b'.repeat(64)]);
  const c=await pool.connect();try{await c.query('BEGIN');assert.equal(await reserveAiCredit(c,userId,renderId,new Date('2026-10-23')),true);await c.query('COMMIT');}finally{c.release();}
  assert.equal((await pool.query('SELECT count(*) FROM ai_credit_reservations WHERE render_id=$1',[renderId])).rows[0].count,'0');
  configurePremiumTestEnvironment();
  const leaseToken=randomUUID();
  await pool.query("UPDATE image_jobs SET state='processing',lease_token=$2,lease_until=now()+interval '3 minutes' WHERE id=$1",[pending,leaseToken]);
  const input=Buffer.from('fixture-image');
  const processor={process:async()=>({canonical:input,fullMask:input,previewSource:input,previewMask:input,previewOutput:input,inputBytes:input.length,width:10,height:10,previewWidth:10,previewHeight:10,cpuSeconds:0.01})};
  const storage={head:async()=>({bytes:input.length,contentType:'image/png'}),get:async()=>input,put:async()=>{}};
  assert.equal((await processClaimedImageWork({pool,storage,processor,work:{kind:'job',id:pending,leaseToken}})).ok,true);
  assert.equal((await pool.query('SELECT credit_consumed FROM image_jobs WHERE id=$1',[pending])).rows[0].credit_consumed,true);
  assert.equal((await pool.query('SELECT state FROM usage_reservations WHERE job_id=$1',[pending])).rows[0].state,'consumed');
  assert.ok((await applyMigrations(pool)).every(x=>x.status==='unchanged'));
  access=await getAccessSnapshot(pool,userId,new Date('2026-10-23'));assert.equal(access.usage.remaining,191,'finishing an old reservation moves reserved to consumed without changing available credits');
 } finally {await pool.end();}
});
