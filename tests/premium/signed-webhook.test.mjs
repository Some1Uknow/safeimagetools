import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import pg from 'pg';
import DodoPayments from 'dodopayments';
import { applyMigrations } from '../../scripts/migrations.mjs';
import { requireImageTestDatabase } from '../support/image-premium-test.mjs';
import { configurePremiumTestEnvironment, startPremiumServer } from '../support/premium-server.mjs';
import { setBillingProviderForTests } from '../../api/_lib/billing.ts';
import { getAccessSnapshot } from '../../api/_lib/entitlements.ts';
import { closeDatabasePool } from '../../api/_lib/db.ts';
import { processBillingInbox } from '../../background-service/maintenance.mjs';

// Anchor the historical event sequence to this run's wall clock. PostgreSQL
// queue due_at and checkout verification use real time; fixed dates would expire.
const scenarioOffsetMs = Date.now() - Date.UTC(2026, 9, 15);
function scenarioIso(value) { return new Date(Date.parse(value) + scenarioOffsetMs).toISOString(); }

const databaseUrl=requireImageTestDatabase();
const origin='http://127.0.0.1:4352';
configurePremiumTestEnvironment({origin});
const secret=randomBytes(32); // Ephemeral fixture secret; never printed or saved.
Object.assign(process.env,{DODO_PAYMENTS_ENVIRONMENT:'test_mode',DODO_PAYMENTS_API_KEY:'test-fixture-not-a-real-key',DODO_BUSINESS_ID:'biz_signed_fixture',DODO_PREMIUM_MONTHLY_PRODUCT_ID:'pdt_fixture_month',DODO_PREMIUM_YEARLY_PRODUCT_ID:'pdt_fixture_year',DODO_STARTER_PRODUCT_ID:'pdt_fixture_starter',DODO_MAX_PRODUCT_ID:'pdt_fixture_max',PREMIUM_SITE_ORIGIN:origin});
const pool=new pg.Pool({connectionString:databaseUrl,max:3});
const sdk=new DodoPayments({bearerToken:'test-fixture-not-a-real-key',environment:'test_mode',webhookKey:`whsec_${secret.toString('base64')}`,fetch:async()=>{throw new Error('External provider access forbidden in fixtures');}});
const payments=new Map();
const subscriptions=new Map();
const customers=new Map();
const provider={webhooks:sdk.webhooks,payments:{retrieve:async id=>{assert.ok(payments.has(id));return structuredClone(payments.get(id));},list:({subscription_id})=>({async *[Symbol.asyncIterator](){for(const p of payments.values())if(p.subscription_id===subscription_id)yield structuredClone(p);}})},subscriptions:{retrieve:async id=>structuredClone(subscriptions.get(id))},customers:{retrieve:async id=>structuredClone(customers.get(id))},refunds:{retrieve:async()=>{throw new Error('Unexpected provider call');}},disputes:{retrieve:async()=>{throw new Error('Unexpected provider call');}}};
const config={businessId:'biz_signed_fixture',environment:'test_mode',monthlyProductId:'pdt_fixture_month',yearlyProductId:'pdt_fixture_year',starterProductId:'pdt_fixture_starter',maxProductId:'pdt_fixture_max',siteOrigin:origin,checkoutEnabled:false,checkoutAccountAllowlist:[]};
async function deliver(event,{id=`wh_${randomUUID()}`,timestamp=Math.floor(Date.now()/1000),tamper=false,wrongKey=false}={}){
 const body=JSON.stringify(event);
 const signature=createHmac('sha256',wrongKey?Buffer.alloc(32,1):secret).update(`${id}.${timestamp}.${body}`).digest('base64');
 const response=await fetch(`${origin}/api/dodo-webhook`,{method:'POST',headers:{'Content-Type':'application/json','webhook-id':id,'webhook-timestamp':String(timestamp),'webhook-signature':`v1,${signature}`},body:tamper?body+' ':body});
 return {status:response.status,body:await response.json(),id};
}
async function drain(now){
 // PostgreSQL schedules due_at with microsecond precision; JS Date truncates to
 // milliseconds. Read the database clock and round upward before claiming, so
 // a just-committed receipt cannot remain pending while the provider fixture changes.
 now ??= (await pool.query("SELECT clock_timestamp() + interval '1 millisecond' AS now")).rows[0].now;
 const result=await processBillingInbox({pool,provider,config,now});assert.equal(result.retried,0);assert.equal(result.dead,0);assert.equal((await pool.query("SELECT count(*)::int AS n FROM billing_events WHERE state <> 'done'")).rows[0].n,0,'all receipts must finish before changing provider state');return result;}

test('real SDK signature validation, durable inbox and pack reconciliation with TEST fixtures',async t=>{
 let runtime;
 try{
  await applyMigrations(pool);runtime=await startPremiumServer({port:4352});setBillingProviderForTests(provider);
  const uid=randomUUID(),cid=`cus_${randomUUID()}`,attempt=randomUUID(),session=`cks_${randomUUID()}`,paymentId=`pay_${randomUUID()}`;
  await pool.query('INSERT INTO "user"(id,name,email,"emailVerified") VALUES($1,$1,$2,true)',[uid,`${uid}@example.test`]);
  await pool.query("INSERT INTO billing_customers(user_id,customer_id,creation_state) VALUES($1,$2,'ready')",[uid,cid]);
  await pool.query(`INSERT INTO checkout_attempts(id,user_id,plan,request_body_hash,idempotency_key,status,provider_session_id,checkout_url,expires_at) VALUES($1,$2,'starter',$3,$4,'pending',$5,'https://test.checkout.dodopayments.com/fixture',now()+interval '1 day')`,[attempt,uid,'a'.repeat(64),randomUUID(),session]);
  const payment={payment_id:paymentId,business_id:config.businessId,status:'succeeded',currency:'USD',total_amount:99,tax:0,product_cart:[{product_id:config.starterProductId,quantity:1}],customer:{customer_id:cid},checkout_session_id:session,metadata:{iloveimg_user_id:uid,iloveimg_attempt_id:attempt},disputes:[],refund_status:null};payments.set(paymentId,payment);
  const event=(type='payment.succeeded',date=scenarioIso('2026-10-01T12:00:00Z'))=>({business_id:config.businessId,type,timestamp:date,data:{payment_id:paymentId}});
  await t.test('tampered payload, wrong signing key and stale delivery timestamp are rejected before inbox writes',async()=>{
   for(const options of [{tamper:true},{wrongKey:true},{timestamp:Math.floor(Date.now()/1000)-3600}])assert.equal((await deliver(event(),options)).status,401);
   assert.equal((await pool.query('SELECT count(*) FROM billing_events')).rows[0].count,'0');
  });
  await t.test('signed delayed event grants once; duplicate delivery and separate payment events cannot grant twice',async()=>{
   const first=await deliver(event());assert.equal(first.status,200);assert.equal(first.body.queued,true);
   assert.equal((await deliver(event(),{id:first.id})).status,200);
   assert.equal((await pool.query('SELECT count(*) FROM billing_events')).rows[0].count,'1');
   await drain();assert.equal((await getAccessSnapshot(pool,uid)).purchasedCredits,10);
   await deliver(event());await drain();assert.equal((await getAccessSnapshot(pool,uid)).purchasedCredits,10);
   assert.equal((await pool.query('SELECT count(*) FROM purchased_credit_grants')).rows[0].count,'1');
  });
  await t.test('signed later refund blocks the grant; delayed/out-of-order success cannot restore it',async()=>{
   payment.refund_status='full';await deliver(event('refund.succeeded',scenarioIso('2026-10-03T12:00:00Z')));await drain();
   assert.equal((await getAccessSnapshot(pool,uid)).purchasedCredits,0);
   payment.refund_status=null;await deliver(event('payment.succeeded',scenarioIso('2026-10-02T12:00:00Z')));await drain();
   assert.equal((await getAccessSnapshot(pool,uid)).purchasedCredits,0);
   assert.equal((await pool.query("SELECT count(*) FROM ai_credit_ledger WHERE kind='purchase'")).rows[0].count,'1');
  });
  await t.test('refund watermark rejects duplicate, older and equal-time success without ledger restoration',async()=>{
   const before=(await pool.query('SELECT blocked,provider_event_at FROM purchased_credit_grants WHERE payment_id=$1',[paymentId])).rows[0];
   assert.equal(before.blocked,true);assert.equal(before.provider_event_at.toISOString(),scenarioIso('2026-10-03T12:00:00.000Z'));
   const receipt=await deliver(event('payment.succeeded',scenarioIso('2026-10-02T12:00:00Z')));
   await deliver(event('payment.succeeded',scenarioIso('2026-10-02T12:00:00Z')),{id:receipt.id});
   await deliver(event('payment.succeeded',scenarioIso('2026-10-03T12:00:00Z')));await drain();
   assert.equal((await getAccessSnapshot(pool,uid)).purchasedCredits,0);
   assert.equal((await pool.query("SELECT count(*)::int AS n FROM ai_credit_ledger WHERE payment_id=$1 AND kind='restore'",[paymentId])).rows[0].n,0);
   assert.equal((await pool.query('SELECT provider_event_at FROM purchased_credit_grants WHERE payment_id=$1',[paymentId])).rows[0].provider_event_at.toISOString(),before.provider_event_at.toISOString());
  });
  await t.test('newer provider corrections restore only unspent credits and later disputes block them again',async()=>{
   await pool.query('UPDATE purchased_credit_grants SET consumed=2,reserved=1 WHERE payment_id=$1',[paymentId]);
   const correction=event('payment.succeeded',scenarioIso('2026-10-04T12:00:00Z'));
   const restored=await deliver(correction);await drain();
   assert.equal((await getAccessSnapshot(pool,uid)).purchasedCredits,7);
   await deliver(correction,{id:restored.id});await deliver(correction);await drain();
   assert.equal((await pool.query("SELECT count(*)::int AS n FROM ai_credit_ledger WHERE payment_id=$1 AND kind='restore'",[paymentId])).rows[0].n,1);
   payment.disputes=[{dispute_status:'dispute_opened'}];
   await deliver(event('dispute.opened',scenarioIso('2026-10-05T12:00:00Z')));await drain();
   assert.equal((await getAccessSnapshot(pool,uid)).purchasedCredits,0);
   payment.disputes=[{dispute_status:'dispute_won'}];
   await deliver(correction);await drain();assert.equal((await getAccessSnapshot(pool,uid)).purchasedCredits,0);
   await deliver(event('dispute.won',scenarioIso('2026-10-06T12:00:00Z')));await drain();
   assert.equal((await getAccessSnapshot(pool,uid)).purchasedCredits,7);
   const grant=(await pool.query('SELECT consumed,reserved,blocked FROM purchased_credit_grants WHERE payment_id=$1',[paymentId])).rows[0];
   assert.deepEqual(grant,{consumed:2,reserved:1,blocked:false});
   assert.equal((await pool.query("SELECT count(*)::int AS n FROM ai_credit_ledger WHERE payment_id=$1 AND kind='purchase'",[paymentId])).rows[0].n,1);
  });
  await t.test('signed subscription activation and renewal preserve usage, mapping and 200-credit monthly refresh',async()=>{
   const sid=`sub_${randomUUID()}`;
   customers.set(cid,{customer_id:cid,business_id:config.businessId,metadata:{iloveimg_user_id:uid}});
   const subscription={subscription_id:sid,customer:{customer_id:cid},product_id:config.monthlyProductId,payment_frequency_interval:'Month',payment_frequency_count:1,currency:'USD',quantity:1,trial_period_days:0,on_demand:false,subscription_period_count:10,subscription_period_interval:'Year',status:'active',previous_billing_date:scenarioIso('2026-10-22T12:00:00Z'),next_billing_date:scenarioIso('2026-11-22T12:00:00Z'),created_at:scenarioIso('2026-10-22T12:00:00Z'),recurring_pre_tax_amount:199};
   subscriptions.set(sid,subscription);
   const settled={payment_id:`pay_${randomUUID()}`,subscription_id:sid,business_id:config.businessId,currency:'USD',status:'succeeded',created_at:subscription.previous_billing_date,disputes:[],refund_status:null};payments.set(settled.payment_id,settled);
   const subscriptionEvent=(type,date)=>({business_id:config.businessId,type,timestamp:date,data:{subscription_id:sid}});
   const activate=subscriptionEvent('subscription.active',scenarioIso('2026-10-22T12:00:00Z'));
   const first=await deliver(activate);assert.equal(first.status,200);const activationDrain=await drain(new Date(scenarioIso('2026-10-23T12:00:00Z')));assert.ok(activationDrain.processed>=1,'signed activation must actually be claimed and processed');assert.equal((await pool.query('SELECT state FROM billing_events WHERE webhook_id=$1',[first.id])).rows[0].state,'done');
   assert.equal((await getAccessSnapshot(pool,uid,new Date(scenarioIso('2026-10-23T12:00:00Z')))).usage.total,200);
   await pool.query('UPDATE entitlement_periods SET consumed=13,reserved=2 WHERE user_id=$1',[uid]);
   await deliver(activate,{id:first.id});await deliver(activate);await drain(new Date(scenarioIso('2026-10-23T12:00:00Z')));
   assert.equal((await getAccessSnapshot(pool,uid,new Date(scenarioIso('2026-10-23T12:00:00Z')))).usage.remaining,185);
   subscription.previous_billing_date=scenarioIso('2026-11-22T12:00:00Z');subscription.next_billing_date=scenarioIso('2026-12-22T12:00:00Z');
   const renewal={...settled,payment_id:`pay_${randomUUID()}`,created_at:subscription.previous_billing_date};payments.set(renewal.payment_id,renewal);
   await deliver(subscriptionEvent('subscription.renewed',scenarioIso('2026-11-22T12:00:00Z')));await drain(new Date(scenarioIso('2026-11-22T12:00:00Z')));
   await deliver(activate);await drain(new Date(scenarioIso('2026-11-22T12:00:00Z')));
   const access=await getAccessSnapshot(pool,uid,new Date(scenarioIso('2026-11-22T12:00:00Z')));assert.equal(access.usage.total,200);assert.equal(access.usage.remaining,200);
   assert.equal((await pool.query('SELECT count(*) FROM billing_subscriptions WHERE user_id=$1',[uid])).rows[0].count,'1');
   assert.equal((await pool.query('SELECT billing_cycle_anchor_at FROM billing_customers WHERE user_id=$1',[uid])).rows[0].billing_cycle_anchor_at.toISOString(),scenarioIso('2026-10-22T12:00:00.000Z'));
  });
  await t.test('valid signature from the wrong business is acknowledged without grant or inbox insertion',async()=>{
   const before=(await pool.query('SELECT count(*) FROM billing_events')).rows[0].count;
   assert.equal((await deliver({...event(),business_id:'biz_unrelated'})).status,200);
   assert.equal((await pool.query('SELECT count(*) FROM billing_events')).rows[0].count,before);
  });
 }finally{setBillingProviderForTests(undefined);if(runtime)await runtime.close();await closeDatabasePool();await pool.end();}
});
