import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { applyMigrations } from '../../scripts/migrations.mjs';
import { requireImageTestDatabase } from '../support/image-premium-test.mjs';
import { configurePremiumTestEnvironment } from '../support/premium-server.mjs';
import { createBillingService, validateCreditProduct } from '../../api/_lib/billing.ts';
import { reconcileBillingEvent, enqueueVerifiedBillingEvent } from '../../api/_lib/billing-events.ts';
import { getAccessSnapshot } from '../../api/_lib/entitlements.ts';
import { admitImageRender, signImageDownload, claimNextImageWork } from '../../api/_lib/image-jobs.ts';
import { processClaimedImageWork } from '../../background-service/image-worker.mjs';
import { reserveAiCredit, settleAiCredit } from '../../api/_lib/credits.ts';
import { finishBatchCreditOperation, reserveBatchCredits, settleBatchCreditItem } from '../../api/_lib/batch-credits.ts';
import { getBatchFileLimit, isBatchItemPremiumLocked } from '../../lib/batch/limits.ts';
import { expireImageJobs } from '../../background-service/image-maintenance.mjs';
import { LIVE_SUBSCRIPTION_PRODUCT_IDS } from '../../lib/premium-pricing.ts';
import { pruneBillingRows } from '../../background-service/maintenance.mjs';
import { parsePremiumFlow } from '../../lib/premium-flow.ts';

configurePremiumTestEnvironment();
const config = {businessId:'biz_test', environment:'test_mode', monthlyProductId:LIVE_SUBSCRIPTION_PRODUCT_IDS.monthly, yearlyProductId:LIVE_SUBSCRIPTION_PRODUCT_IDS.yearly,legacyMonthlyProductId:'pdt_legacy_month_test',legacyYearlyProductId:'pdt_legacy_year_test',starterProductId:'pdt_starter_test',maxProductId:'pdt_max_test',siteOrigin:'http://localhost:4345',checkoutEnabled:true,checkoutAccountAllowlist:['*']};
const pool = new pg.Pool({connectionString:requireImageTestDatabase(), max:6});
const payments = new Map(); const subscriptions = new Map(); const customers = new Map(); const sessions = new Map();
let calls = 0;
const product = id => ({product_id:id,business_id:config.businessId,is_recurring:!id.includes('starter')&&!id.includes('max'),price:id.includes('starter')||id.includes('max') ? {type:'one_time_price',price:id.includes('starter')?99:399,currency:'USD'} : {type:'recurring_price',price:(id===config.monthlyProductId||id===config.legacyMonthlyProductId)?199:1999,currency:'USD',payment_frequency_count:1,payment_frequency_interval:(id===config.monthlyProductId||id===config.legacyMonthlyProductId)?'Month':'Year',subscription_period_count:10,subscription_period_interval:'Year'}});
const provider = {
 products:{retrieve:async id=>product(id)},
 customers:{retrieve:async id=>customers.get(id),list:()=>({async *[Symbol.asyncIterator](){}}),create:async data=>{const row={...data,customer_id:randomUUID(),business_id:config.businessId};customers.set(row.customer_id,row);return row;}},
 checkoutSessions:{create:async body=>{calls++;const session_id=randomUUID();const row={session_id,id:session_id,checkout_url:'https://test.checkout.dodopayments.com/'+session_id,...body};sessions.set(session_id,row);return row;},retrieve:async id=>sessions.get(id)},
 payments:{retrieve:async id=>{assert.ok(payments.has(id),id);return payments.get(id);},list:({subscription_id})=>({async *[Symbol.asyncIterator](){for(const p of payments.values())if(p.subscription_id===subscription_id)yield p;}})},
 subscriptions:{retrieve:async id=>subscriptions.get(id)},refunds:{retrieve:async ()=>({payment_id:'pay_unused'})},disputes:{retrieve:async ()=>({payment_id:'pay_unused'})},
};
async function tx(fn){const c=await pool.connect();try{await c.query('BEGIN');const result=await fn(c);await c.query('COMMIT');return result;}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}}
async function user(){const id=randomUUID();await pool.query('INSERT INTO "user"(id,name,email,"emailVerified") VALUES ($1,$1,$2,true)',[id,`${id}@example.test`]);return {id,name:'Test',email:`${id}@example.test`,emailVerified:true};}
async function mapped(u){const id=randomUUID();customers.set(id,{customer_id:id,business_id:config.businessId,metadata:{iloveimg_user_id:u.id}});await pool.query("INSERT INTO billing_customers(user_id,customer_id,creation_state,billing_cycle_anchor_at) VALUES($1,$2,'ready',$3)",[u.id,id,new Date('2026-01-31T12:00:00Z')]);return id;}
const service=createBillingService({provider,config,pool});
async function purchase(u,offer='max'){
 const result=await service.checkout(u,offer,randomUUID());
 const attempt=(await pool.query('SELECT * FROM checkout_attempts WHERE id=$1',[result.attemptId])).rows[0];
 const p={payment_id:`pay_${randomUUID()}`,business_id:config.businessId,status:'succeeded',currency:'USD',total_amount:offer==='max'?399:99,tax:0,product_cart:[{product_id:offer==='max'?config.maxProductId:config.starterProductId,quantity:1}],customer:{customer_id:(await pool.query('SELECT customer_id FROM billing_customers WHERE user_id=$1',[u.id])).rows[0].customer_id},checkout_session_id:attempt.provider_session_id,metadata:{iloveimg_user_id:u.id,iloveimg_attempt_id:result.attemptId},disputes:[],refund_status:null};
 payments.set(p.payment_id,p);const session=sessions.get(attempt.provider_session_id);session.payment_status='succeeded';session.payment_id=p.payment_id;
 return {p,result};
}
async function event(p,type='payment.succeeded',at=new Date()){await reconcileBillingEvent({event:{event_type:type,provider_event_at:at,resource_type:type.startsWith('refund.')?'refund':type.startsWith('dispute.')?'dispute':'payment',resource_id:p.payment_id,subscription_id:null},provider,config,pool});}
async function readyJob(u){const id=randomUUID();await pool.query(`INSERT INTO image_jobs(id,owner_key,user_id,action,state,create_idempotency_key,create_body_hash,upload_key,upload_expires_at,awaiting_upload_expires_at,financial_reservation_micro_usd,budget_day,budget_month,ready_at,job_expires_at,preview_key,canonical_key,full_mask_key,source_width,source_height)
 VALUES($1,$2,$3,'remove-background','ready',$4,$5,$6,now()+interval '1 hour',now()+interval '1 hour',10000,current_date,current_date,now(),now()+interval '1 day',$7,$8,$9,10,10)`,[id,`u:${u.id}`,u.id,randomUUID(),'a'.repeat(64),`${id}/upload`,`${id}/preview`,`${id}/canonical`,`${id}/mask`]);return id;}
async function bareRender(u){const jobId=await readyJob(u);const id=randomUUID();await pool.query(`INSERT INTO image_renders(id,job_id,owner_key,strength,settings_hash,state,budget_reserved_micro_usd,budget_day,budget_month) VALUES($1,$2,$3,0,$4,'failed',10000,current_date,current_date)`,[id,jobId,`u:${u.id}`,'a'.repeat(64)]);return id;}
async function subscription(u,{annual=false,legacy=false}={}){
 const customerId=await mapped(u);const id=`sub_${randomUUID()}`;const start='2026-01-31T12:00:00Z';const end=annual?'2027-01-31T12:00:00Z':'2026-02-28T12:00:00Z';
 const row={subscription_id:id,customer:{customer_id:customerId},product_id:legacy?(annual?config.legacyYearlyProductId:config.legacyMonthlyProductId):(annual?config.yearlyProductId:config.monthlyProductId),payment_frequency_interval:annual?'Year':'Month',payment_frequency_count:1,currency:'USD',quantity:1,trial_period_days:0,subscription_period_count:10,subscription_period_interval:'Year',status:'active',previous_billing_date:start,next_billing_date:end,created_at:start,recurring_pre_tax_amount:annual?1999:199,metadata:{iloveimg_user_id:u.id}};
 subscriptions.set(id,row);const p={payment_id:`pay_${randomUUID()}`,subscription_id:id,business_id:config.businessId,currency:'USD',status:'succeeded',created_at:start,disputes:[],refund_status:null};payments.set(p.payment_id,p);
 await reconcileBillingEvent({event:{event_type:'subscription.active',provider_event_at:new Date(start),resource_type:'subscription',resource_id:id,subscription_id:id},provider,config,pool,now:new Date(start)});
 return {row,p};
}

test('monetization database, checkout, processing and webhook scenarios',async t=>{
 try{
 await applyMigrations(pool);
 await pool.query('TRUNCATE image_jobs CASCADE');
 await pool.query('UPDATE image_budget_periods SET reserved_micro_usd=0,spent_micro_usd=0');
 await pool.query('UPDATE service_health SET parent_heartbeat_at=now(),image_ready=true,image_circuit_open=false');
 await pool.query('UPDATE image_admission_state SET pending_count=0,retained_count=0,cost_breach=false');
 await t.test('Starter and Max purchases, manual return reconciliation and duplicate payment grants',async()=>{
  for(const [offer,credits] of [['starter',10],['max',75]]){const u=await user();const {p,result}=await purchase(u,offer);assert.equal((await service.checkoutStatus(u.id,result.attemptId)).state,'confirmed');await event(p);await event(p);const access=await getAccessSnapshot(pool,u.id);assert.equal(access.purchasedCredits,credits);assert.equal(access.premiumActive,false);assert.equal((await pool.query("SELECT count(*) FROM ai_credit_ledger WHERE entry_key=$1",[`purchase:${p.payment_id}`])).rows[0].count,'1');}
 });
 await t.test('pack receipts survive checkout cleanup and late refunds/disputes without duplicate grants',async()=>{
  const u=await user();const {p}=await purchase(u,'starter');await event(p);
  await pool.query("UPDATE checkout_attempts SET updated_at=now()-interval '40 days' WHERE id=$1",[p.metadata.iloveimg_attempt_id]);
  await pruneBillingRows(pool,{now:new Date(),limit:1000});
  assert.equal((await pool.query('SELECT count(*) FROM checkout_attempts WHERE id=$1',[p.metadata.iloveimg_attempt_id])).rows[0].count,'1');
  await pool.query('DELETE FROM checkout_attempts WHERE id=$1',[p.metadata.iloveimg_attempt_id]);
  await pool.query('UPDATE purchased_credit_grants SET customer_id=NULL,checkout_session_id=NULL,checkout_attempt_id=NULL WHERE payment_id=$1',[p.payment_id]);
  p.refund_status='partial';await event(p,'refund.succeeded',new Date(Date.now()+1000));
  await event(p,'payment.succeeded',new Date(Date.now()-1000));
  assert.equal((await getAccessSnapshot(pool,u.id)).purchasedCredits,0);
  assert.equal((await pool.query('SELECT count(*) FROM purchased_credit_grants WHERE payment_id=$1',[p.payment_id])).rows[0].count,'1');
 });
 await t.test('all original production and legacy contracts reconcile and renew at 200 without allowance resets',async()=>{
  for(const annual of [false,true])for(const legacy of [false,true]){
   const u=await user();const {row,p}=await subscription(u,{annual,legacy});
   assert.equal((await getAccessSnapshot(pool,u.id,new Date('2026-02-01'))).usage.total,200);
   await pool.query('UPDATE entitlement_periods SET consumed=7,reserved=2 WHERE user_id=$1',[u.id]);
   await reconcileBillingEvent({event:{event_type:'subscription.updated',provider_event_at:new Date('2026-02-02'),resource_type:'subscription',resource_id:row.subscription_id,subscription_id:row.subscription_id},provider,config,pool,now:new Date('2026-02-02')});
   assert.equal((await getAccessSnapshot(pool,u.id,new Date('2026-02-02'))).usage.remaining,191);
   row.previous_billing_date=row.next_billing_date;row.next_billing_date=annual?'2028-01-31T12:00:00Z':'2026-03-31T12:00:00Z';
   const paid={...p,payment_id:`pay_${randomUUID()}`,created_at:row.previous_billing_date};payments.set(paid.payment_id,paid);
   const renewal=new Date(row.previous_billing_date);
   await reconcileBillingEvent({event:{event_type:'subscription.renewed',provider_event_at:renewal,resource_type:'subscription',resource_id:row.subscription_id,subscription_id:row.subscription_id},provider,config,pool,now:renewal});
   const a=await getAccessSnapshot(pool,u.id,renewal);assert.equal(a.usage.total,200);assert.equal(a.usage.remaining,200);
   assert.equal((await pool.query('SELECT billing_cycle_anchor_at FROM billing_customers WHERE user_id=$1',[u.id])).rows[0].billing_cycle_anchor_at.toISOString(),'2026-01-31T12:00:00.000Z');
  }
 });
 await t.test('one successful source image debits once across variants, concurrent settlement, failures and retries',async()=>{
  const u=await user();const {p}=await purchase(u,'starter');await event(p);
  const r1=await bareRender(u);const jobId=(await pool.query('SELECT job_id FROM image_renders WHERE id=$1',[r1])).rows[0].job_id;
  const variant=async(strength)=>{const id=randomUUID();await pool.query(`INSERT INTO image_renders(id,job_id,owner_key,strength,settings_hash,state,budget_reserved_micro_usd,budget_day,budget_month) VALUES($1,$2,$3,$4,$5,'queued',10000,current_date,current_date)`,[id,jobId,`u:${u.id}`,strength,randomUUID().replaceAll('-','').padEnd(64,'0')]);return id;};
  const r2=await variant(10);
  await tx(c=>reserveAiCredit(c,u.id,r1));await tx(c=>reserveAiCredit(c,u.id,r2));
  await Promise.all([tx(c=>settleAiCredit(c,r1,true)),tx(c=>settleAiCredit(c,r2,true))]);
  await tx(c=>settleAiCredit(c,r1,true));
  const r3=await variant(20);await tx(c=>reserveAiCredit(c,u.id,r3));await tx(c=>settleAiCredit(c,r3,true));
  let balance=(await pool.query('SELECT consumed,reserved FROM purchased_credit_grants WHERE payment_id=$1',[p.payment_id])).rows[0];assert.deepEqual(balance,{consumed:1,reserved:0});
  const failed=await bareRender(u);await tx(c=>reserveAiCredit(c,u.id,failed));await tx(c=>settleAiCredit(c,failed,false));await tx(c=>settleAiCredit(c,failed,false));
  balance=(await pool.query('SELECT consumed,reserved FROM purchased_credit_grants WHERE payment_id=$1',[p.payment_id])).rows[0];assert.deepEqual(balance,{consumed:1,reserved:0});
  await pool.query("UPDATE image_renders SET state='failed' WHERE job_id=$1",[jobId]);
 });
 await t.test('checkout retries reuse the same session and changed offer conflicts',async()=>{
  const u=await user(),key=randomUUID(),before=calls;const a=await service.checkout(u,'max',key);assert.deepEqual(await service.checkout(u,'max',key),a);assert.equal(calls,before+1);await assert.rejects(service.checkout(u,'starter',key),e=>e.code==='idempotency_conflict');
 });
 await t.test('signed webhook delivery dedupe is durable and out-of-order refund cannot regrant',async()=>{
  const u=await user();const {p}=await purchase(u);await event(p,'payment.succeeded',new Date('2026-10-01'));p.refund_status='partial';await event(p,'refund.succeeded',new Date('2026-10-01'));await event(p,'refund.succeeded',new Date('2026-10-03'));p.refund_status=null;await event(p,'payment.succeeded',new Date('2026-10-02'));assert.equal((await getAccessSnapshot(pool,u.id)).purchasedCredits,0);
  const input={webhookId:randomUUID(),expectedBusinessId:config.businessId,eventTimestamp:new Date().toISOString(),pool,event:{business_id:config.businessId,type:'payment.succeeded',data:{payment_id:p.payment_id}}};assert.equal((await enqueueVerifiedBillingEvent(input)).duplicate,false);assert.equal((await enqueueVerifiedBillingEvent(input)).duplicate,true);
 });
 await t.test('full refunds and disputes block only their own grant, won disputes restore unspent credits',async()=>{
  const u=await user(),a=await purchase(u);await event(a.p);const b=await purchase(u,'starter');await event(b.p);a.p.refund_status='full';await event(a.p,'refund.succeeded',new Date(Date.now()+100));assert.equal((await getAccessSnapshot(pool,u.id)).purchasedCredits,10);
  b.p.disputes=[{dispute_status:'dispute_opened',dispute_id:'dp_test'}];await event(b.p,'dispute.opened',new Date(Date.now()+200));assert.equal((await getAccessSnapshot(pool,u.id)).purchasedCredits,0);b.p.disputes[0].dispute_status='dispute_won';await event(b.p,'dispute.won',new Date(Date.now()+300));assert.equal((await getAccessSnapshot(pool,u.id)).purchasedCredits,10);
 });
 await t.test('annual plan refreshes 200 monthly with clamped dates, no rollover, purchased balance unchanged',async()=>{
  const u=await user();await subscription(u,{annual:true});const {p}=await purchase(u);await event(p);
  let a=await getAccessSnapshot(pool,u.id,new Date('2026-02-01'));assert.equal(a.usage.total,200);assert.equal(a.usage.resetsAt,'2026-02-28T12:00:00.000Z');await pool.query('UPDATE entitlement_periods SET consumed=99 WHERE user_id=$1',[u.id]);
  a=await getAccessSnapshot(pool,u.id,new Date('2026-02-28T12:00:00Z'));assert.equal(a.usage.remaining,200);assert.equal(a.purchasedCredits,75);assert.equal(a.usage.resetsAt,'2026-03-31T12:00:00.000Z');assert.equal((await getAccessSnapshot(pool,u.id,new Date('2027-01-31T12:00:00Z'))).premiumActive,false);assert.equal((await getAccessSnapshot(pool,u.id,new Date('2036-01-31T12:00:00Z'))).purchasedCredits,75,'one-time credits survive subscription expiry and have no time-based expiry');
 });
 await t.test('monthly renewal and cancellation retain only verified paid access',async()=>{
  const u=await user();const {row,p}=await subscription(u);row.previous_billing_date='2026-02-28T12:00:00Z';row.next_billing_date='2026-03-31T12:00:00Z';const renewal={...p,payment_id:`pay_${randomUUID()}`,created_at:row.previous_billing_date};payments.set(renewal.payment_id,renewal);
  const reconcile=async(at)=>reconcileBillingEvent({event:{event_type:'subscription.renewed',provider_event_at:new Date(at),resource_type:'subscription',resource_id:row.subscription_id,subscription_id:row.subscription_id},provider,config,pool,now:new Date(at)});
  await reconcile('2026-03-01');assert.equal((await getAccessSnapshot(pool,u.id,new Date('2026-03-01'))).usage.total,200);row.status='cancelled';row.cancel_at_next_billing_date=true;await reconcile('2026-03-02');assert.equal((await getAccessSnapshot(pool,u.id,new Date('2026-03-03'))).premiumActive,true);assert.equal((await getAccessSnapshot(pool,u.id,new Date('2026-04-01'))).premiumActive,false);
 });
 await t.test('legacy allowance stays 200 and wallet buyers can use the 100-image batch cap',async()=>{
  const u=await user();await subscription(u,{annual:true,legacy:true});const a=await getAccessSnapshot(pool,u.id,new Date('2026-03-01'));assert.equal(a.usage.total,200);assert.equal(getBatchFileLimit({state:'active',product:'premium-subscription'}),100);assert.equal(getBatchFileLimit({state:'wallet',product:'credit-balance'}),100);assert.equal(getBatchFileLimit({state:'free'}),5);assert.equal(isBatchItemPremiumLocked({format:'heic'},{state:'free'}),true);assert.equal(isBatchItemPremiumLocked({format:'heic'},{state:'wallet',product:'credit-balance'}),false);
 });
 await t.test('batch reservations are idempotent, settle successful items once and release the rest',async()=>{
  const u=await user();const {p}=await purchase(u,'starter');await event(p);const operationId=randomUUID(),fingerprint='a'.repeat(64),itemIds=['batch-one','batch-two','batch-three'];
  const reserved=await tx(c=>reserveBatchCredits(c,u.id,operationId,'resize',fingerprint,itemIds));assert.equal(reserved.reservedCredits,3);assert.equal(reserved.reused,false);
  const duplicate=await tx(c=>reserveBatchCredits(c,u.id,operationId,'resize',fingerprint,itemIds));assert.equal(duplicate.reused,true);assert.equal((await getAccessSnapshot(pool,u.id)).purchasedCredits,7);
  await assert.rejects(tx(c=>reserveBatchCredits(c,u.id,randomUUID(),'resize',fingerprint,['duplicate-tab-item'])),e=>e.code==='batch_already_running');
  const consumed=await tx(c=>settleBatchCreditItem(c,u.id,operationId,itemIds[0],true));assert.equal(consumed.state,'consumed');assert.equal((await tx(c=>settleBatchCreditItem(c,u.id,operationId,itemIds[0],true))).reused,true);
  const failed=await tx(c=>settleBatchCreditItem(c,u.id,operationId,itemIds[1],false));assert.equal(failed.state,'released');
  const finished=await tx(c=>finishBatchCreditOperation(c,u.id,operationId));assert.equal(finished.releasedCredits,1);assert.equal((await tx(c=>finishBatchCreditOperation(c,u.id,operationId))).reused,true);
  assert.equal((await getAccessSnapshot(pool,u.id)).purchasedCredits,9);const ledger=await pool.query("SELECT kind,count(*)::int AS count FROM ai_credit_ledger WHERE batch_operation_id=$1 GROUP BY kind",[operationId]);assert.deepEqual(Object.fromEntries(ledger.rows.map(row=>[row.kind,row.count])),{consume:1,release:2,reserve:3});
 });
 await t.test('bulk crop and watermark use the existing reservation, partial-failure, and cancellation release lifecycle',async()=>{
  const u=await user();const {p}=await purchase(u,'starter');await event(p);
  for(const task of ['crop','watermark']){
   const operationId=randomUUID(),fingerprint=randomUUID().replaceAll('-','').padEnd(64,'0').slice(0,64),itemIds=[`${task}-success`,`${task}-invalid`,`${task}-cancelled`];
   const reserved=await tx(c=>reserveBatchCredits(c,u.id,operationId,task,fingerprint,itemIds));assert.equal(reserved.reservedCredits,3);
   const duplicate=await tx(c=>reserveBatchCredits(c,u.id,operationId,task,fingerprint,itemIds));assert.equal(duplicate.reused,true);assert.equal((await getAccessSnapshot(pool,u.id)).purchasedCredits,task==='crop'?7:6);
   await assert.rejects(tx(c=>reserveBatchCredits(c,u.id,randomUUID(),task,fingerprint,[`${task}-duplicate-tab`])),e=>e.code==='batch_already_running');
   assert.equal((await pool.query('SELECT task FROM batch_credit_operations WHERE id=$1',[operationId])).rows[0].task,task);
   assert.equal((await tx(c=>settleBatchCreditItem(c,u.id,operationId,itemIds[0],true))).state,'consumed');
   assert.equal((await tx(c=>settleBatchCreditItem(c,u.id,operationId,itemIds[0],true))).reused,true);
   assert.equal((await tx(c=>settleBatchCreditItem(c,u.id,operationId,itemIds[1],false))).state,'released');
   const finished=await tx(c=>finishBatchCreditOperation(c,u.id,operationId));assert.equal(finished.releasedCredits,1);
   const states=await pool.query('SELECT item_id,state FROM batch_credit_operation_items WHERE operation_id=$1 ORDER BY item_id',[operationId]);
   assert.deepEqual(Object.fromEntries(states.rows.map(row=>[row.item_id,row.state])),{[itemIds[0]]:'consumed',[itemIds[1]]:'released',[itemIds[2]]:'released'});
   const ledger=await pool.query("SELECT kind,count(*)::int AS count FROM ai_credit_ledger WHERE batch_operation_id=$1 GROUP BY kind",[operationId]);
   assert.deepEqual(Object.fromEntries(ledger.rows.map(row=>[row.kind,row.count])),{consume:1,release:2,reserve:3});
  }
  assert.equal((await getAccessSnapshot(pool,u.id)).purchasedCredits,8,'only successful crop and watermark items consume credits');
 });
 await t.test('concurrent batch jobs cannot overspend a ten-credit wallet',async()=>{
  const u=await user();const {p}=await purchase(u,'starter');await event(p);const operations=Array.from({length:11},()=>({id:randomUUID(),fingerprint:randomUUID().replaceAll('-','').padEnd(64,'0').slice(0,64)}));
  const outcomes=await Promise.all(operations.map(async operation=>{try{return await tx(c=>reserveBatchCredits(c,u.id,operation.id,'convert',operation.fingerprint,[`item-${operation.id}`]));}catch(error){return error;}}));
  const successful=outcomes.filter(value=>!(value instanceof Error));const failed=outcomes.filter(value=>value instanceof Error);assert.equal(successful.length,10);assert.equal(failed.length,1);assert.equal(failed[0].code,'insufficient_credits');assert.equal((await getAccessSnapshot(pool,u.id)).purchasedCredits,0);
  await Promise.all(successful.map(value=>tx(c=>finishBatchCreditOperation(c,u.id,value.operationId))));assert.equal((await getAccessSnapshot(pool,u.id)).purchasedCredits,10);
 });
 await t.test('zero balance rejects reservations without writing an operation',async()=>{
  const u=await user();const {p}=await purchase(u,'starter');await event(p);await pool.query('UPDATE purchased_credit_grants SET consumed=credits WHERE payment_id=$1',[p.payment_id]);const operationId=randomUUID();
  await assert.rejects(tx(c=>reserveBatchCredits(c,u.id,operationId,'resize','b'.repeat(64),['item'])),e=>e.code==='insufficient_credits');assert.equal((await pool.query('SELECT 1 FROM batch_credit_operations WHERE id=$1',[operationId])).rowCount,0);
 });
 await t.test('batch consumes Premium monthly credits before purchased credits and preserves legacy quotas',async()=>{
  const u=await user();await subscription(u,{annual:true});await pool.query('UPDATE billing_subscriptions SET last_verified_at=now() WHERE user_id=$1',[u.id]);const {p}=await purchase(u,'max');await event(p);const operationId=randomUUID();
  await tx(c=>reserveBatchCredits(c,u.id,operationId,'resize','c'.repeat(64),['monthly-one','monthly-two']));let access=await getAccessSnapshot(pool,u.id);assert.equal(access.usage.reserved,2);assert.equal(access.purchasedCredits,75);
  await tx(c=>settleBatchCreditItem(c,u.id,operationId,'monthly-one',true));await tx(c=>finishBatchCreditOperation(c,u.id,operationId));access=await getAccessSnapshot(pool,u.id);assert.equal(access.usage.used,1);assert.equal(access.usage.remaining,199);assert.equal(access.purchasedCredits,75);
 });
 await t.test('refund blocks a reserved batch grant and releases rather than consumes it',async()=>{
  const u=await user();const {p}=await purchase(u,'starter');await event(p);const operationId=randomUUID();await tx(c=>reserveBatchCredits(c,u.id,operationId,'convert','d'.repeat(64),['item']));
  p.refund_status='full';await event(p,'refund.succeeded',new Date(Date.now()+100));const receipt=await tx(c=>settleBatchCreditItem(c,u.id,operationId,'item',true));assert.equal(receipt.state,'released');assert.equal(receipt.blocked,true);assert.equal((await getAccessSnapshot(pool,u.id)).purchasedCredits,0);
 });
 await t.test('monthly credits spend before purchased credits; exhaustion is atomic; failure releases reservation',async()=>{
  const u=await user();await subscription(u,{annual:true});await pool.query('UPDATE billing_subscriptions SET last_verified_at=now() WHERE user_id=$1',[u.id]);const {p}=await purchase(u,'starter');await event(p);const period=await getAccessSnapshot(pool,u.id);await pool.query('UPDATE entitlement_periods SET consumed=199 WHERE user_id=$1 AND period_end=$2',[u.id,period.usage.resetsAt]);const r=await bareRender(u);assert.equal(await tx(c=>reserveAiCredit(c,u.id,r)),true);await tx(c=>settleAiCredit(c,r,true));await tx(c=>settleAiCredit(c,r,true));assert.equal((await getAccessSnapshot(pool,u.id)).purchasedCredits,10);
  const r2=await bareRender(u);assert.equal(await tx(c=>reserveAiCredit(c,u.id,r2)),true);await tx(c=>settleAiCredit(c,r2,false));assert.equal((await getAccessSnapshot(pool,u.id)).purchasedCredits,10);
  await pool.query('UPDATE purchased_credit_grants SET consumed=9 WHERE user_id=$1',[u.id]);const renders=await Promise.all(Array.from({length:8},()=>bareRender(u)));const results=await Promise.all(renders.map(id=>tx(c=>reserveAiCredit(c,u.id,id))));assert.equal(results.filter(Boolean).length,1);
 });
 await t.test('actual HD worker consumes once, duplicate render and repeat downloads cost zero; failed worker releases',async()=>{
  const u=await user();const {p}=await purchase(u,'starter');await event(p);const jobId=await readyJob(u);const owner={ownerKey:`u:${u.id}`,userId:u.id,emailVerified:true};const key=randomUUID();const render=await admitImageRender({owner,jobId,strength:0,idempotencyKey:key,pool});const duplicate=await admitImageRender({owner,jobId,strength:0,idempotencyKey:randomUUID(),pool});assert.equal(render.renderId,duplicate.renderId);
  const work=await claimNextImageWork({pool});assert.equal(work.id,render.renderId);const storage={get:async()=>Buffer.from('input'),put:async()=>{},signDownload:async()=>({url:'https://example.test/output',expiresAt:new Date(Date.now()+60000)})};const processor={render:async()=>({output:Buffer.from('output')})};assert.equal((await processClaimedImageWork({pool,storage,processor,work})).ok,true);assert.equal((await getAccessSnapshot(pool,u.id)).purchasedCredits,9);
  await pool.query('UPDATE purchased_credit_grants SET consumed=credits WHERE payment_id=$1',[p.payment_id]);
  await admitImageRender({owner,jobId,strength:0,idempotencyKey:key,pool});await signImageDownload({owner,jobId,kind:'hd',renderId:render.renderId,pool,storage});await signImageDownload({owner,jobId,kind:'hd',renderId:render.renderId,pool,storage});assert.equal((await getAccessSnapshot(pool,u.id)).purchasedCredits,0,'an existing HD result downloads with an exhausted balance');
  await pool.query('UPDATE purchased_credit_grants SET consumed=1 WHERE payment_id=$1',[p.payment_id]);
  const job2=await readyJob(u);const r2=await admitImageRender({owner,jobId:job2,strength:0,idempotencyKey:randomUUID(),pool});const work2=await claimNextImageWork({pool});assert.equal(work2.id,r2.renderId);assert.equal((await processClaimedImageWork({pool,storage,processor:{render:async()=>{throw new Error('test_failure');}},work:work2})).ok,false);assert.equal((await getAccessSnapshot(pool,u.id)).purchasedCredits,9);
 });
 await t.test('queued HD expiry releases its credit and retention can delete render reservations',async()=>{
  const u=await user();const {p}=await purchase(u,'starter');await event(p);const jobId=await readyJob(u);const owner={ownerKey:`u:${u.id}`,userId:u.id,emailVerified:true};const render=await admitImageRender({owner,jobId,strength:0,idempotencyKey:randomUUID(),pool});
  await pool.query("UPDATE image_jobs SET job_expires_at=now()-interval '1 minute' WHERE id=$1",[jobId]);await expireImageJobs({pool});assert.equal((await getAccessSnapshot(pool,u.id)).purchasedCredits,10);
  await pool.query('DELETE FROM image_jobs WHERE id=$1',[jobId]);assert.equal((await pool.query('SELECT 1 FROM ai_credit_reservations WHERE render_id=$1',[render.renderId])).rowCount,0);assert.equal((await pool.query('SELECT 1 FROM ai_credit_ledger WHERE render_id=$1',[render.renderId])).rowCount,2);
 });
 await t.test('refund while queued prevents successful debit; invalid product configuration fails closed; flows preserve offer',async()=>{
  const u=await user();const {p}=await purchase(u,'starter');await event(p);const r=await bareRender(u);await tx(c=>reserveAiCredit(c,u.id,r));p.refund_status='full';await event(p,'refund.succeeded',new Date(Date.now()+100));await assert.rejects(tx(c=>settleAiCredit(c,r,true)),/credit_payment_blocked/);await tx(c=>settleAiCredit(c,r,false));assert.equal((await pool.query('SELECT consumed,reserved FROM purchased_credit_grants WHERE payment_id=$1',[p.payment_id])).rows[0].consumed,0);
  assert.throws(()=>validateCreditProduct(product(config.maxProductId),'nonexistent',config.businessId,'max'));
  for(const plan of ['starter','max','monthly','yearly'])assert.equal(parsePremiumFlow(JSON.stringify({id:randomUUID(),plan,source:'portrait_hd',createdAt:Date.now()})).plan,plan);
 });
 }finally{await pool.end();}
});
