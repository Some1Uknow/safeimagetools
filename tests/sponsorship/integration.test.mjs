import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,createHmac} from 'node:crypto';
import {Readable} from 'node:stream';
import pg from 'pg';
import sharp from 'sharp';
import {createImageMemoryStorage} from '../support/image-memory-storage.mjs';
import {ImageStorageError,setImageStorageForTest} from '../../api/_lib/image-storage.ts';
import {applyMigrations} from '../../scripts/migrations.mjs';
import {requireImageTestDatabase} from '../support/image-premium-test.mjs';
import {configurePremiumTestEnvironment} from '../support/premium-server.mjs';
import {reserveSlot,issueAd,issueHomeAds,issueHomeSlots,recordEvent,digest} from '../../api/_lib/sponsorship/store.ts';
import {reviewCampaign,joinWaitlist,notifyWaitlist,submitCampaign,moderatePending} from '../../api/_lib/sponsorship/service.ts';
import {reconcileSubscription,enqueueSponsorEvent,billingMaintenance,startCheckout} from '../../api/_lib/sponsorship/billing.ts';
import {ingestHttpTraffic,httpTrafficSnapshot} from '../../api/_lib/sponsorship/http-traffic.ts';
import {sponsorTick} from '../../api/_lib/sponsorship/maintenance.ts';
import {trafficSnapshot,ingestTraffic} from '../../api/_lib/sponsorship/traffic.ts';
import {screeningRequest} from '../../api/_lib/sponsorship/moderation.ts';
configurePremiumTestEnvironment();
Object.assign(process.env,{PREMIUM_DEPLOYMENT_ENVIRONMENT:'staging',SPONSOR_RUNTIME_ENABLED:'true',SPONSOR_CHECKOUT_ENABLED:'true',SPONSOR_DODO_PRODUCT_ID:'test_sponsor_product',DODO_BUSINESS_ID:'test_sponsor_business',DODO_PAYMENTS_ENVIRONMENT:'test_mode',DODO_PAYMENTS_API_KEY:'test_key',DODO_PAYMENTS_WEBHOOK_KEY:'whsec_'+Buffer.from('sponsor-test-secret-123456789').toString('base64')});
const pool=new pg.Pool({connectionString:requireImageTestDatabase(),max:20});
async function resetSponsorship(){
 await pool.query('TRUNCATE sponsor_campaigns CASCADE');
 await pool.query('TRUNCATE sponsor_slots');await pool.query('INSERT INTO sponsor_slots(position) SELECT generate_series(1,10)');
 await pool.query('UPDATE sponsor_settings SET checkout_enabled=true,delivery_enabled=true');
}
async function campaign(review='approved'){
 const id=randomUUID(),userId=randomUUID();await pool.query('INSERT INTO "user"(id,name,email,"emailVerified") VALUES($1,$2,$3,true)',[userId,'Sponsor',`${userId}@test.invalid`]);
 await pool.query(`INSERT INTO sponsor_campaigns(id,user_id,destination,product_name,original_key,optimized_key,review,findings,screened_at) VALUES($1,$2,'https://good.com/','Safe Sponsor','private/test','approved/test',$3,$4,now())`,[id,userId,review,JSON.stringify({webRisk:'clear',scanner:'clear',urlSecurity:'clear',screenedUrl:'https://good.com/',chain:['https://good.com/']})]);return{id,userId};
}
async function responseOf(handler,req){let status,headers={},body;const res={setHeader(k,v){headers[k.toLowerCase()]=v;},end(b){body=b;},set statusCode(v){status=v;}};await handler(req,res);return{status,headers,body:body?JSON.parse(body):null};}
function request(path,body,headers={},method='POST'){const req=Readable.from(body?[Buffer.from(body)]:[]);Object.assign(req,{url:path,method,headers});return req;}
async function cookieFor(userId){
 const token=randomUUID();await pool.query(`INSERT INTO "session"(id,token,"userId","expiresAt","updatedAt") VALUES($1,$2,$3,now()+interval '1 day',now())`,[randomUUID(),token,userId]);
 const signature=createHmac('sha256',process.env.BETTER_AUTH_SECRET).update(token).digest('base64');
 return `better-auth.session_token=${encodeURIComponent(`${token}.${signature}`)}`;
}
const product={product_id:'test_sponsor_product',business_id:'test_sponsor_business',is_recurring:true,price:{type:'recurring_price',price:2900,currency:'USD',payment_frequency_count:1,payment_frequency_interval:'Month',subscription_period_count:3,subscription_period_interval:'Year',discount:0,discount_bps:0,purchasing_power_parity:false,tax_inclusive:false,trial_period_days:0}};
test('PostgreSQL inventory, portal, moderation, billing and traffic integration',async t=>{
 try{
 await applyMigrations(pool);await pool.query('TRUNCATE sponsor_events,sponsor_waitlist');
 await t.test('concurrent screening workers share a bounded daily provider budget',async()=>{
  await pool.query("DELETE FROM application_rate_limit WHERE scope='sponsor-screening-scanner-submit'");
  let providerCalls=0;
  const outcomes=await Promise.allSettled(Array.from({length:21},()=>screeningRequest('scanner-submit',async()=>{providerCalls++;return true;})));
  assert.equal(providerCalls,20);assert.equal(outcomes.filter(r=>r.status==='fulfilled').length,20);
  assert.equal(outcomes.filter(r=>r.status==='rejected'&&r.reason.message==='screening_daily_limit').length,1);
 });
 await pool.query('TRUNCATE sponsor_campaigns CASCADE');await pool.query('INSERT INTO sponsor_slots(position) SELECT generate_series(1,10)');await pool.query('UPDATE sponsor_settings SET checkout_enabled=true,delivery_enabled=true');
 await t.test('twenty concurrent reservations accept exactly the six public positions and repeats reuse the existing reservation',async()=>{
  const campaigns=await Promise.all(Array.from({length:20},()=>campaign()));
  const results=await Promise.allSettled(campaigns.map(c=>reserveSlot(pool,c.id,randomUUID())));
  assert.equal(results.filter(r=>r.status==='fulfilled').length,6);
  assert.equal((await pool.query('SELECT count(*) FROM sponsor_slots WHERE campaign_id IS NOT NULL')).rows[0].count,'6');
  const first=results.findIndex(r=>r.status==='fulfilled');const repeated=await reserveSlot(pool,campaigns[first].id,randomUUID());assert.equal(repeated.created,false);
  assert.equal((await pool.query('SELECT count(*) FROM sponsor_checkouts')).rows[0].count,'6');
 });
 await pool.query('TRUNCATE sponsor_campaigns CASCADE');await pool.query('INSERT INTO sponsor_slots(position) SELECT generate_series(1,10) ON CONFLICT DO NOTHING');
 await t.test('payment can reserve an unreviewed campaign but cannot publish it',async()=>{
  const c=await campaign('pending');
  const reservation=await reserveSlot(pool,c.id,randomUUID());assert.equal(reservation.created,true);
  await assert.rejects(()=>submitCampaign(pool,c.userId,{destination:'https://changed.com/'}),/checkout_in_progress/);
  await pool.query("UPDATE sponsor_campaigns SET billing_status='active',paid_until=now()+interval '1 month',last_verified_at=now() WHERE id=$1",[c.id]);
  assert.equal(await issueAd(pool,'/guides/test'),null);
  await pool.query('UPDATE sponsor_slots SET campaign_id=NULL,attempt_id=NULL,reserved_until=NULL WHERE campaign_id=$1',[c.id]);
  await pool.query("UPDATE sponsor_campaigns SET review='rejected',billing_status='cancelled' WHERE id=$1",[c.id]);
  for(const review of ['rejected','suspended']){
   const blocked=await campaign(review);await assert.rejects(()=>reserveSlot(pool,blocked.id,randomUUID()),/campaign_not_eligible/);
  }
 });
 await t.test('manual review cannot bypass blocked screening or approve an old revision',async()=>{
  const c=await campaign('pending');process.env.SPONSOR_ADMIN_USER_IDS=c.userId;
  await assert.rejects(()=>reviewCampaign(pool,'intruder',{id:c.id,review:'approved',revision:1,note:'Reviewed website and image',websiteReviewed:true,bannerReviewed:true}),/forbidden/);
  await pool.query("UPDATE sponsor_campaigns SET findings='{}' WHERE id=$1",[c.id]);
  await assert.rejects(()=>reviewCampaign(pool,c.userId,{id:c.id,review:'approved',revision:1,note:'Reviewed website and image',websiteReviewed:true,bannerReviewed:true}),/invalid_review/);
  await assert.rejects(()=>reviewCampaign(pool,c.userId,{id:c.id,review:'rejected',revision:2,note:'Unsafe advertisement'}),/revision_conflict/);
  await reviewCampaign(pool,c.userId,{id:c.id,review:'rejected',revision:1,note:'Unsafe advertisement'});
  assert.equal((await pool.query('SELECT review FROM sponsor_campaigns WHERE id=$1',[c.id])).rows[0].review,'rejected');
  const storage=createImageMemoryStorage();setImageStorageForTest(storage);
  try{
   const bytes=await sharp({create:{width:300,height:300,channels:3,background:'green'}}).png().toBuffer();
   await submitCampaign(pool,c.userId,{destination:'https://good.com/new-revision',productName:'Safe Sponsor Updated',banner:bytes.toString('base64'),mime:'image/png'});
   const manualReject=(await pool.query('SELECT review,reviewed_by,review_note FROM sponsor_campaigns WHERE id=$1',[c.id])).rows[0];
   assert.equal(manualReject.review,'rejected');assert.equal(manualReject.reviewed_by,c.userId);assert.equal(manualReject.review_note,'Unsafe advertisement');
  }finally{setImageStorageForTest(undefined);}
 });
 await t.test('creative updates reset approval, increment revision and keep originals private',async()=>{
  const c=await campaign();const storage=createImageMemoryStorage();setImageStorageForTest(storage);
  try{
   const bytes=await sharp({create:{width:300,height:300,channels:3,background:'blue'}}).png().toBuffer();
   await submitCampaign(pool,c.userId,{destination:'https://good.com/updated',banner:bytes.toString('base64'),mime:'image/png'});
   const row=(await pool.query('SELECT * FROM sponsor_campaigns WHERE id=$1',[c.id])).rows[0];
   assert.equal(row.revision,2);assert.equal(row.review,'pending');assert.equal(row.screened_at,null);assert.match(row.original_key,/^sponsors\/private\//);assert.match(row.optimized_key,/^sponsors\/approved\//);assert.notEqual(row.original_key,row.optimized_key);assert.equal(storage.count(),2);
   await submitCampaign(pool,c.userId,{destination:'https://good.com/url-only'});
   const updated=(await pool.query('SELECT revision,review,optimized_key,findings,screened_at FROM sponsor_campaigns WHERE id=$1',[c.id])).rows[0];assert.equal(updated.revision,2);assert.equal(updated.review,'pending');assert.equal(updated.optimized_key,row.optimized_key);assert.deepEqual(updated.findings,{});assert.equal(updated.screened_at,null);assert.equal(storage.count(),2);
  }finally{setImageStorageForTest(undefined);}
 });
 await t.test('paid pending campaigns retry stale screening failures after the stored backoff',async()=>{
  await resetSponsorship();
  const c=await campaign('pending'),reservation=await reserveSlot(pool,c.id,randomUUID());
  await pool.query("UPDATE sponsor_checkouts SET state='confirmed' WHERE id=$1",[reservation.id]);
  const findings={urlSecurity:'error',webRisk:'clear',scanner:'error',screenedUrl:'https://good.com/',chain:['https://good.com/'],error:'screening_daily_limit',attemptedAt:new Date().toISOString(),nextAttemptAt:new Date(Date.now()+10*60*1000).toISOString(),attempts:1};
  await pool.query("UPDATE sponsor_campaigns SET billing_status='active',paid_until=now()+interval '1 month',last_verified_at=now(),screened_at=now()-interval '25 hours',findings=$2::jsonb WHERE id=$1",[c.id,JSON.stringify(findings)]);
  let calls=0;
  const safe=async(url)=>{calls++;assert.equal(url,'https://good.com/');return{findings:{urlSecurity:'clear',webRisk:'clear',scanner:'clear',screenedUrl:url,chain:[url],error:undefined},blocked:false,ready:true};};
  await moderatePending(pool,safe);
  assert.equal(calls,0,'a persisted retry deadline must prevent early provider requests');
  await pool.query("UPDATE sponsor_campaigns SET findings=jsonb_set(findings,'{nextAttemptAt}',to_jsonb((now()-interval '1 second')::text)) WHERE id=$1",[c.id]);
  await moderatePending(pool,safe);
  assert.equal(calls,1,'paid pending campaigns with an old error must remain eligible for a safe retry');
  const row=(await pool.query('SELECT review,screened_at FROM sponsor_campaigns WHERE id=$1',[c.id])).rows[0];
  assert.equal(row.review,'approved');assert(row.screened_at);assert(await issueAd(pool,'/guides/test'));
 });
 await t.test('a paid new advertiser publishes automatically only after clear screening; failed payment and suspension stay unpublished',async()=>{
  await resetSponsorship();
  const unpaid=await campaign('pending');await pool.query('UPDATE sponsor_campaigns SET screened_at=NULL WHERE id=$1',[unpaid.id]);
  let screeningCalls=0;
  await moderatePending(pool,async()=>{screeningCalls++;return {findings:{webRisk:'clear',scanner:'clear',urlSecurity:'clear',screenedUrl:'https://good.com/',chain:['https://good.com/']},blocked:false,ready:true};});
  assert.equal(screeningCalls,0,'unpaid campaigns must not consume screening quota');
  assert.equal((await pool.query('SELECT review FROM sponsor_campaigns WHERE id=$1',[unpaid.id])).rows[0].review,'pending');
  const failed=await campaign('pending');await pool.query("UPDATE sponsor_campaigns SET billing_status='failed',screened_at=NULL WHERE id=$1",[failed.id]);
  await moderatePending(pool,async()=>{screeningCalls++;throw Error('failed payments must not be screened');});
  assert.equal(screeningCalls,0,'failed payments must not consume screening quota');

  const paid=await campaign('pending');const reservation=await reserveSlot(pool,paid.id,randomUUID());
  await pool.query("UPDATE sponsor_checkouts SET state='confirmed' WHERE id=$1",[reservation.id]);
  await pool.query("UPDATE sponsor_campaigns SET billing_status='active',paid_until=now()+interval '1 month',last_verified_at=now(),screened_at=NULL WHERE id=$1",[paid.id]);
  await moderatePending(pool,async(url,previous)=>({findings:{...previous,webRisk:'clear',scanner:'clear',urlSecurity:'clear',screenedUrl:url,chain:[url]},blocked:false,ready:true}));
  assert.equal((await pool.query('SELECT review FROM sponsor_campaigns WHERE id=$1',[paid.id])).rows[0].review,'approved');
  assert.equal((await pool.query("SELECT actor FROM sponsor_audit WHERE campaign_id=$1 AND action='approved' ORDER BY id DESC LIMIT 1",[paid.id])).rows[0].actor,'system:auto-publication');
  assert(await issueAd(pool,'/guides/test'),'a fully paid and automatically screened campaign can publish without prior admin approval');

  await pool.query("UPDATE sponsor_campaigns SET review='suspended',screened_at=NULL WHERE id=$1",[paid.id]);
  let afterSuspension=0;
  await moderatePending(pool,async()=>{afterSuspension++;throw Error('must not screen a suspended campaign');});
  assert.equal(afterSuspension,0);assert.equal((await pool.query('SELECT review FROM sponsor_campaigns WHERE id=$1',[paid.id])).rows[0].review,'suspended');
 });
 await t.test('confirmed provider payment flows through maintenance to automatic publication without admin approval',async()=>{
  await resetSponsorship();
  const c=await campaign('pending'),reservation=await reserveSlot(pool,c.id,randomUUID()),subId=`sub_${randomUUID()}`;
  await pool.query("UPDATE sponsor_campaigns SET findings='{}',screened_at=NULL WHERE id=$1",[c.id]);
  const start=new Date(Date.now()-60_000),end=new Date(Date.now()+30*86400_000),customerId='cus_auto_publish';
  const subscription={subscription_id:subId,product_id:process.env.SPONSOR_DODO_PRODUCT_ID,currency:'USD',quantity:1,recurring_pre_tax_amount:2900,trial_period_days:0,payment_frequency_interval:'Month',payment_frequency_count:1,subscription_period_count:3,subscription_period_interval:'Year',tax_inclusive:false,status:'active',next_billing_date:end.toISOString(),previous_billing_date:start.toISOString(),customer:{customer_id:customerId},metadata:{sponsor_campaign_id:c.id,sponsor_attempt_id:reservation.id,sponsor_user_id:c.userId},cancel_at_next_billing_date:false};
  const payment={payment_id:`pay_${c.id}`,status:'succeeded',business_id:process.env.DODO_BUSINESS_ID,subscription_id:subId,currency:'USD',customer:{customer_id:customerId},created_at:new Date().toISOString(),disputes:[],refund_status:null};
  const provider={subscriptions:{retrieve:async()=>subscription},payments:{list:async()=>({items:[{payment_id:payment.payment_id}]}),retrieve:async()=>payment}};
  await enqueueSponsorEvent(pool,`wh_auto_${c.id}`,'subscription.active',{subscription_id:subId,metadata:subscription.metadata});
  await pool.query("UPDATE sponsor_jobs SET next_run_at=now()-interval '1 minute' WHERE name='maintenance'");
  await pool.query("UPDATE sponsor_jobs SET next_run_at=now()+interval '1 day' WHERE name IN ('traffic','http-traffic')");
  let screeningCalls=0;
  await sponsorTick(pool,{billing:(p)=>billingMaintenance(p,provider),moderate:(p)=>moderatePending(p,async(url,previous)=>{screeningCalls++;return {findings:{...previous,webRisk:'clear',scanner:'clear',urlSecurity:'clear',screenedUrl:url,chain:[url]},blocked:false,ready:true};}),traffic:async()=>{},httpTraffic:async()=>{}});
  const row=(await pool.query('SELECT review,billing_status,paid_until FROM sponsor_campaigns WHERE id=$1',[c.id])).rows[0];
  assert.equal(row.billing_status,'active');assert(row.paid_until);assert.equal(screeningCalls,1);assert.equal(row.review,'approved');
  assert.equal((await pool.query("SELECT actor FROM sponsor_audit WHERE campaign_id=$1 AND action='approved' ORDER BY id DESC LIMIT 1",[c.id])).rows[0].actor,'system:auto-publication');
  assert(await issueAd(pool,'/guides/test'));
 });
  await t.test('renewed paid campaigns stop at expired evidence, poll one scan, then resume only on a safe verdict',async()=>{
  await resetSponsorship();
  const c=await campaign('approved');const reservation=await reserveSlot(pool,c.id,randomUUID());
  await pool.query("UPDATE sponsor_checkouts SET state='confirmed' WHERE id=$1",[reservation.id]);
  await pool.query("UPDATE sponsor_campaigns SET billing_status='active',paid_until=now()+interval '1 month',last_verified_at=now(),screened_at=now()-interval '23 hours' WHERE id=$1",[c.id]);
  await pool.query('UPDATE sponsor_settings SET delivery_enabled=true');
  const fresh=(await pool.query('SELECT review,findings,screened_at FROM sponsor_campaigns WHERE id=$1',[c.id])).rows[0];
  assert.equal(fresh.review,'approved');assert.equal(fresh.findings.urlSecurity,'clear');assert.equal(fresh.findings.webRisk,'clear');assert.equal(fresh.findings.scanner,'clear');assert.equal(fresh.findings.error,undefined);assert(fresh.screened_at);
  assert(await issueAd(pool,'/guides/test'),'current evidence remains eligible during pre-expiry rescreening');
  let calls=0;
  await moderatePending(pool,async(url,previous)=>{calls++;assert.equal(url,'https://good.com/');assert.equal(previous.scanId,undefined);return {findings:{...previous,scanId:'renewal-scan',scanSubmittedAt:new Date().toISOString(),scanner:'pending',urlSecurity:'pending',webRisk:'clear',screenedUrl:url,chain:[url],nextAttemptAt:new Date(Date.now()+60000).toISOString()},blocked:false,ready:false};});
  assert.equal(calls,1);const inFlight=(await pool.query('SELECT review,findings FROM sponsor_campaigns WHERE id=$1',[c.id])).rows[0];assert.equal(inFlight.review,'approved');assert.equal(inFlight.findings.rescreenState.scanId,'renewal-scan');assert(await issueAd(pool,'/guides/test'),'previous clear evidence remains valid until its 24-hour expiry');
  await moderatePending(pool,async()=>{calls++;throw Error('must honor persisted nextAttemptAt');});
  assert.equal(calls,1,'a repeated maintenance tick must not submit or poll ahead of backoff');
  await pool.query("UPDATE sponsor_campaigns SET screened_at=now()-interval '25 hours' WHERE id=$1",[c.id]);
  assert.equal(await issueAd(pool,'/guides/test'),null,'expired evidence stops delivery even while the scan is pending');
  await pool.query("UPDATE sponsor_campaigns SET findings=jsonb_set(findings,'{rescreenState,nextAttemptAt}',to_jsonb((now()-interval '1 second')::text)) WHERE id=$1",[c.id]);
  await moderatePending(pool,async(url,previous)=>{calls++;assert.equal(previous.scanId,'renewal-scan',JSON.stringify(previous));return {findings:{...previous,scanner:'clear',urlSecurity:'clear',webRisk:'clear',error:undefined,screenedUrl:url,chain:[url],nextAttemptAt:undefined},blocked:false,ready:true};});
  assert.equal(calls,2);const completed=(await pool.query('SELECT review,findings,screened_at FROM sponsor_campaigns WHERE id=$1',[c.id])).rows[0];assert.equal(completed.review,'approved');assert.equal(completed.findings.urlSecurity,'clear',JSON.stringify(completed.findings));assert.equal(completed.findings.scanner,'clear');assert.equal(completed.findings.error,undefined);assert(completed.screened_at);assert(await issueAd(pool,'/guides/test'));
 });
 await t.test('URL-only updates preserve creative approval while stopping delivery until the new destination clears',async()=>{
  await resetSponsorship();
  const c=await campaign('approved');const reservation=await reserveSlot(pool,c.id,randomUUID());await pool.query("UPDATE sponsor_checkouts SET state='confirmed' WHERE id=$1",[reservation.id]);await pool.query("UPDATE sponsor_campaigns SET billing_status='active',paid_until=now()+interval '1 month',last_verified_at=now() WHERE id=$1",[c.id]);
  await pool.query('UPDATE sponsor_settings SET delivery_enabled=true,checkout_enabled=true');
  await submitCampaign(pool,c.userId,{destination:'https://good.com/url-only'});
  const row=(await pool.query('SELECT revision,review,destination,findings,screened_at FROM sponsor_campaigns WHERE id=$1',[c.id])).rows[0];
  assert.equal(row.revision,1);assert.equal(row.review,'approved');assert.equal(row.destination,'https://good.com/url-only');assert.deepEqual(row.findings,{});assert.equal(row.screened_at,null);
  assert.equal(await issueAd(pool,'/guides/test'),null,'a URL-only change must stop delivery until screening clears');
  const clearFindings={webRisk:'clear',scanner:'clear',urlSecurity:'clear',screenedUrl:row.destination,chain:[row.destination]};
  await moderatePending(pool,async(url,previous)=>{assert.equal(url,row.destination);assert.deepEqual(previous,{});return {findings:clearFindings,blocked:false,ready:true};});
  const after=(await pool.query('SELECT review,screened_at FROM sponsor_campaigns WHERE id=$1',[c.id])).rows[0];
  assert.equal(after.review,'approved');assert(after.screened_at);
  assert(await issueAd(pool,'/guides/test'),'delivery resumes without another manual creative review');
 });
 await t.test('screening errors fail closed; confirmed unsafe results reject; paid campaigns publish automatically',async()=>{
  await resetSponsorship();
  const c=await campaign('approved');await pool.query("UPDATE sponsor_campaigns SET billing_status='active',paid_until=now()+interval '1 month',last_verified_at=now(),screened_at=now()-interval '25 hours' WHERE id=$1",[c.id]);
  await moderatePending(pool,async()=>{throw Error('provider down');});
  const errored=(await pool.query('SELECT review,findings FROM sponsor_campaigns WHERE id=$1',[c.id])).rows[0];
  assert.equal(errored.review,'approved');assert.equal(errored.findings.urlSecurity,'error');assert.equal(errored.findings.error,'screening_unavailable');assert(errored.findings.nextAttemptAt);
  assert.equal(await issueAd(pool,'/guides/test'),null);

  const pending=await campaign('pending');await pool.query("UPDATE sponsor_campaigns SET billing_status='active',paid_until=now()+interval '1 month',last_verified_at=now(),screened_at=now()-interval '25 hours' WHERE id=$1",[pending.id]);
  await pool.query("INSERT INTO sponsor_audit(actor,action,campaign_id,revision,note) VALUES('admin:review','approved',$1,1,'Website and banner approved')",[pending.id]);
  await moderatePending(pool,async(url)=>({findings:{webRisk:'clear',scanner:'clear',urlSecurity:'clear',screenedUrl:url,chain:[url]},blocked:false,ready:true}));
  assert.equal((await pool.query('SELECT review FROM sponsor_campaigns WHERE id=$1',[pending.id])).rows[0].review,'approved','a paid campaign publishes automatically after all checks pass');

  const blocked=await campaign('approved');await pool.query("UPDATE sponsor_campaigns SET billing_status='active',paid_until=now()+interval '1 month',last_verified_at=now(),screened_at=now()-interval '25 hours' WHERE id=$1",[blocked.id]);
  await moderatePending(pool,async(url)=>({findings:{webRisk:'clear',scanner:'clear',urlSecurity:'blocked',screenedUrl:url,chain:[url],categories:['Malware']},blocked:true,ready:false}));
  const rejected=(await pool.query('SELECT review,review_note FROM sponsor_campaigns WHERE id=$1',[blocked.id])).rows[0];
  assert.equal(rejected.review,'rejected');assert.equal(rejected.review_note,'Automated URL safety check failed.');
  assert.equal((await pool.query("SELECT count(*) FROM sponsor_audit WHERE campaign_id=$1 AND action='rejected'",[blocked.id])).rows[0].count,'1');

  const suspended=await campaign('suspended');await pool.query("UPDATE sponsor_campaigns SET billing_status='active',paid_until=now()+interval '1 month',last_verified_at=now(),screened_at=NULL WHERE id=$1",[suspended.id]);
  let suspensionCalls=0;
  await moderatePending(pool,async()=>{suspensionCalls++;throw Error('manual suspension must remain final');});
  assert.equal(suspensionCalls,0);
  assert.equal((await pool.query('SELECT review FROM sponsor_campaigns WHERE id=$1',[suspended.id])).rows[0].review,'suspended','automation must never override manual suspension');
 });
 await t.test('listing details are required for new campaigns, validated and kept on update',async()=>{
  const userId=randomUUID();await pool.query(`INSERT INTO "user"(id,name,email,"emailVerified") VALUES($1,'Sponsor',$2,true)`,[userId,`${userId}@test.invalid`]);
  const storage=createImageMemoryStorage();setImageStorageForTest(storage);
  try{
   const bytes=await sharp({create:{width:300,height:300,channels:3,background:'blue'}}).png().toBuffer();const banner={banner:bytes.toString('base64'),mime:'image/png'};
   await assert.rejects(()=>submitCampaign(pool,userId,{destination:'https://good.com/',...banner}),/listing_details_required/);
   await assert.rejects(()=>submitCampaign(pool,userId,{destination:'https://good.com/',productName:'Good Tool',contactName:'Jo',contactEmail:'not-an-email',...banner}),/invalid_listing_details/);
   await submitCampaign(pool,userId,{destination:'https://good.com/',productName:'  Good   Tool ',contactName:'Jo Lee',contactEmail:'JO@Example.COM',...banner});
   let row=(await pool.query('SELECT product_name,contact_name,contact_email FROM sponsor_campaigns WHERE user_id=$1',[userId])).rows[0];
   assert.equal(row.product_name,'Good Tool');assert.equal(row.contact_name,'Jo Lee');assert.equal(row.contact_email,'jo@example.com');
   await submitCampaign(pool,userId,{destination:'https://good.com/pricing'});
   row=(await pool.query('SELECT product_name,contact_name,contact_email FROM sponsor_campaigns WHERE user_id=$1',[userId])).rows[0];
   assert.equal(row.product_name,'Good Tool');assert.equal(row.contact_email,'jo@example.com');
  }finally{setImageStorageForTest(undefined);}
 });
 await t.test('signed webhook is required, receipt is idempotent and reconciles current provider state',async()=>{
  await pool.query('DELETE FROM sponsor_events');
  const c=await campaign();const a=await reserveSlot(pool,c.id,randomUUID());const subId=`sub_${randomUUID()}`;
  const subscription={subscription_id:subId,product_id:process.env.SPONSOR_DODO_PRODUCT_ID,currency:'USD',quantity:1,recurring_pre_tax_amount:2900,trial_period_days:0,payment_frequency_interval:'Month',payment_frequency_count:1,subscription_period_count:3,subscription_period_interval:'Year',tax_inclusive:false,status:'active',next_billing_date:new Date(Date.now()+86400000).toISOString(),previous_billing_date:new Date(Date.now()-60000).toISOString(),customer:{customer_id:'cus_sponsor'},metadata:{sponsor_campaign_id:c.id,sponsor_attempt_id:a.id,sponsor_user_id:c.userId},cancel_at_next_billing_date:false};
  const provider={products:{retrieve:async()=>product},subscriptions:{retrieve:async()=>subscription},payments:{list:async()=>({items:[{payment_id:`pay_${c.id}`}]}),retrieve:async()=>({payment_id:`pay_${c.id}`,status:'succeeded',business_id:process.env.DODO_BUSINESS_ID,subscription_id:subId,currency:'USD',customer:{customer_id:'cus_sponsor'},created_at:new Date().toISOString(),disputes:[],refund_status:null})}};
  for(const mismatch of [{recurring_pre_tax_amount:3900},{subscription_period_count:2},{subscription_period_interval:'Month'},{tax_inclusive:true}])assert.rejects(()=>reconcileSubscription(pool,subId,{...provider,subscriptions:{retrieve:async()=>({...subscription,...mismatch})}}),/subscription_contract_mismatch/);
  await assert.rejects(()=>reconcileSubscription(pool,subId,{...provider,subscriptions:{retrieve:async()=>({...subscription,next_billing_date:subscription.previous_billing_date})}}),/subscription_period_invalid/);
  const {default:handler}=await import('../../api/dodo-webhook.ts');
  const raw=JSON.stringify({business_id:process.env.DODO_BUSINESS_ID,type:'subscription.active',timestamp:new Date().toISOString(),data:subscription});
  const id=`wh_${randomUUID()}`,timestamp=String(Math.floor(Date.now()/1000));
  const signature=createHmac('sha256',Buffer.from(process.env.DODO_PAYMENTS_WEBHOOK_KEY.slice(6),'base64')).update(`${id}.${timestamp}.${raw}`).digest('base64');
  const headers={'webhook-id':id,'webhook-timestamp':timestamp,'webhook-signature':`v1,${signature}`};
  assert.equal((await responseOf(handler,request('/api/dodo-webhook',raw,{...headers,'webhook-signature':'v1,bad'}))).status,401);
  assert.equal((await pool.query('SELECT count(*) FROM sponsor_events')).rows[0].count,'0');
  for(let i=0;i<2;i++)assert.equal((await responseOf(handler,request('/api/dodo-webhook',raw,headers))).status,200);
  assert.equal((await pool.query('SELECT count(*) FROM sponsor_events')).rows[0].count,'1');
  assert.equal((await pool.query('SELECT billing_status FROM sponsor_campaigns WHERE id=$1',[c.id])).rows[0].billing_status,'none');
  for(const createdAt of [subscription.next_billing_date,new Date(Date.parse(subscription.next_billing_date)+60000).toISOString(),'invalid-date']){
   const outsidePeriod={...provider,payments:{...provider.payments,retrieve:async()=>({...await provider.payments.retrieve(),created_at:createdAt})}};
   await reconcileSubscription(pool,subId,outsidePeriod);
   const unpaid=(await pool.query('SELECT billing_status,paid_until FROM sponsor_campaigns WHERE id=$1',[c.id])).rows[0];
   assert.equal(unpaid.billing_status,'pending','a payment outside the current subscription period cannot activate sponsorship');
   assert.equal(unpaid.paid_until,null);
  }
  await billingMaintenance(pool,provider);
  assert.equal((await pool.query('SELECT billing_status FROM sponsor_campaigns WHERE id=$1',[c.id])).rows[0].billing_status,'active');
  assert.equal(await enqueueSponsorEvent(pool,'wh_refund_sponsor','refund.succeeded',{payment_id:`pay_${c.id}`}),true);
  assert.equal(await enqueueSponsorEvent(pool,'wh_refund_premium','refund.succeeded',{payment_id:'unrelated_premium_payment'}),false);
  const {default:homeHandler}=await import('../../api/_handlers/sponsorship/index.ts');
  const homeHeaders={origin:process.env.BETTER_AUTH_URL,referer:`${process.env.BETTER_AUTH_URL}/`,'user-agent':'Mozilla/5.0'};
  const home=await responseOf(homeHandler,request('/api/sponsorship/home-slots',JSON.stringify({path:'/'}),homeHeaders));
  assert.equal(home.status,200);assert.ok(home.body.ads.length>0,'homepage delivery must not require a desktop flag');assert.equal(home.body.slots.length,6);
  const wrongPath=await responseOf(homeHandler,request('/api/sponsorship/home-slots',JSON.stringify({path:'/pricing'}),homeHeaders));
  assert.deepEqual(wrongPath.body.ads,[]);
  const frenchHome=await responseOf(homeHandler,request('/api/sponsorship/home-slots',JSON.stringify({path:'/'}),{...homeHeaders,referer:`${process.env.BETTER_AUTH_URL}/fr`}));
  assert.equal(frenchHome.body.slots.map((slot)=>slot.state).join(','),home.body.slots.map((slot)=>slot.state).join(','),'the published French homepage must share the English homepage inventory');
  assert.deepEqual(frenchHome.body.ads.map((ad)=>[ad.position,ad.productName]),home.body.ads.map((ad)=>[ad.position,ad.productName]));
  const draftLocaleHome=await responseOf(homeHandler,request('/api/sponsorship/home-slots',JSON.stringify({path:'/'}),{...homeHeaders,referer:`${process.env.BETTER_AUTH_URL}/de`}));
  assert.deepEqual(draftLocaleHome.body.ads,[]);
  const unknownLocaleHome=await responseOf(homeHandler,request('/api/sponsorship/home-slots',JSON.stringify({path:'/'}),{...homeHeaders,referer:`${process.env.BETTER_AUTH_URL}/xx`}));
  assert.deepEqual(unknownLocaleHome.body.ads,[]);
  subscription.status='past_due';await reconcileSubscription(pool,subId,provider);assert.equal(await issueAd(pool,'/guides/test'),null);
  assert.equal((await pool.query('SELECT count(*) FROM sponsor_slots WHERE campaign_id=$1',[c.id])).rows[0].count,'1');
  subscription.status='expired';await reconcileSubscription(pool,subId,provider);assert.equal((await pool.query('SELECT count(*) FROM sponsor_slots WHERE campaign_id=$1',[c.id])).rows[0].count,'0');
  const next=await reserveSlot(pool,c.id,randomUUID());assert.equal(next.created,true);
  await reconcileSubscription(pool,subId,provider); // late old terminal event must not clear the new reservation
  assert.equal((await pool.query('SELECT current_attempt_id FROM sponsor_campaigns WHERE id=$1',[c.id])).rows[0].current_attempt_id,next.id);
  assert.equal((await pool.query('SELECT attempt_id FROM sponsor_slots WHERE campaign_id=$1',[c.id])).rows[0].attempt_id,next.id);
  subscription.status='failed';subscription.next_billing_date=subscription.previous_billing_date;
  await reconcileSubscription(pool,subId,provider); // zero-period failed old mandate must be consumed without disturbing the retry
  assert.equal((await pool.query('SELECT attempt_id FROM sponsor_slots WHERE campaign_id=$1',[c.id])).rows[0].attempt_id,next.id);
  const failedSubId=`sub_failed_${randomUUID()}`;
  await reconcileSubscription(pool,failedSubId,{...provider,subscriptions:{retrieve:async()=>({...subscription,subscription_id:failedSubId,metadata:{...subscription.metadata,sponsor_attempt_id:next.id}})}});
  assert.equal((await pool.query('SELECT billing_status FROM sponsor_campaigns WHERE id=$1',[c.id])).rows[0].billing_status,'failed');
  assert.equal((await pool.query('SELECT count(*) FROM sponsor_slots WHERE campaign_id=$1',[c.id])).rows[0].count,'0');
  assert.equal(await enqueueSponsorEvent(pool,'wh_premium','subscription.active',{subscription_id:'sub_premium',metadata:{}}),false);
 });
 await t.test('ambiguous checkout creation holds inventory and is never repeated',async()=>{
  const c=await campaign();let calls=0;const provider={products:{retrieve:async()=>product},checkoutSessions:{create:async()=>{calls++;throw Error('network_timeout');}}};
  await assert.rejects(()=>startCheckout(pool,c.id,{id:c.userId,email:'test@test.invalid',name:'Test'},provider),/checkout_needs_review/);
  await assert.rejects(()=>startCheckout(pool,c.id,{id:c.userId,email:'test@test.invalid',name:'Test'},provider),/checkout_needs_review/);
  assert.equal(calls,1);assert.equal((await pool.query('SELECT count(*) FROM sponsor_slots WHERE campaign_id=$1',[c.id])).rows[0].count,'1');
 });
 await t.test('expired abandoned checkouts release inventory while processing payments retain it',async()=>{
  const abandoned=await campaign(),processing=await campaign();
  const a=await reserveSlot(pool,abandoned.id,randomUUID()),b=await reserveSlot(pool,processing.id,randomUUID());
  await pool.query("UPDATE sponsor_checkouts SET state='pending',session_id='session_'||id::text,created_at=now()-interval '26 hours' WHERE id=ANY($1::uuid[])",[[a.id,b.id]]);
  const provider={subscriptions:{retrieve:async()=>{throw Error('old event unavailable');}},checkoutSessions:{retrieve:async id=>({id,payment_id:id===`session_${b.id}`?'payment_processing':null})},payments:{retrieve:async()=>({status:'processing',subscription_id:null})}};
  await billingMaintenance(pool,provider);
  assert.equal((await pool.query('SELECT count(*) FROM sponsor_slots WHERE attempt_id=$1',[a.id])).rows[0].count,'0');
  assert.equal((await pool.query('SELECT state FROM sponsor_checkouts WHERE id=$1',[a.id])).rows[0].state,'closed');
  assert.equal((await pool.query('SELECT count(*) FROM sponsor_slots WHERE attempt_id=$1',[b.id])).rows[0].count,'1');
 });
 await t.test('fair rotation, single-use visible permits, stale screens and global kill switch',async()=>{
  const campaigns=await Promise.all(Array.from({length:3},()=>campaign()));
  for(const c of campaigns){await reserveSlot(pool,c.id,randomUUID());await pool.query("UPDATE sponsor_campaigns SET billing_status='active',paid_until=now()+interval '1 day',last_verified_at=now() WHERE id=$1",[c.id]);}
  const homeAds=await issueHomeAds(pool);assert.equal(homeAds.length,3);assert.equal(new Set(homeAds.map(a=>a.position)).size,3);assert(homeAds.every(a=>a.position>=1&&a.position<=6&&a.token.length===43));
  const counts=new Map();let token;
  for(let i=0;i<30;i++){const a=await issueAd(pool,'/guides/test');assert(a);token=a.token;const r=await pool.query('SELECT campaign_id FROM sponsor_permits WHERE token_hash=$1',[digest(token)]);const id=r.rows[0].campaign_id;counts.set(id,(counts.get(id)??0)+1);}
  assert.deepEqual([...counts.values()],[10,10,10]);
  assert.equal(await recordEvent(pool,token,'click'),null);assert.equal(await recordEvent(pool,token,'impression'),null);
  await pool.query("UPDATE sponsor_permits SET issued_at=now()-interval '2 seconds' WHERE token_hash=$1",[digest(token)]);
  assert(await recordEvent(pool,token,'impression'));assert.equal(await recordEvent(pool,token,'impression'),null);assert(await recordEvent(pool,token,'click'));assert.equal(await recordEvent(pool,token,'click'),null);
  await pool.query("UPDATE sponsor_campaigns SET screened_at=now()-interval '27 hours' WHERE id=ANY($1::uuid[])",[campaigns.map(c=>c.id)]);assert.equal(await issueAd(pool,'/guides/test'),null);
  await pool.query('UPDATE sponsor_settings SET delivery_enabled=false');assert.equal(await issueAd(pool,'/guides/test'),null);assert.deepEqual(await issueHomeAds(pool),[]);
 });
 await t.test('homepage exposes only free, reserved, verifying and fully cleared published states',async()=>{
  await resetSponsorship();
  const reserved=await campaign('pending');await reserveSlot(pool,reserved.id,randomUUID());
  const published=await campaign();await reserveSlot(pool,published.id,randomUUID());
  await pool.query("UPDATE sponsor_campaigns SET billing_status='active',paid_until=now()+interval '1 day',last_verified_at=now() WHERE id=$1",[published.id]);
  const verifying=await campaign('pending');await reserveSlot(pool,verifying.id,randomUUID());
  await pool.query("UPDATE sponsor_campaigns SET billing_status='active',paid_until=now()+interval '1 day',last_verified_at=now(),screened_at=now()-interval '25 hours',findings=$2::jsonb WHERE id=$1",[verifying.id,JSON.stringify({error:'screening_daily_limit'})]);
  const rejected=await campaign('pending');await reserveSlot(pool,rejected.id,randomUUID());
  await pool.query("UPDATE sponsor_campaigns SET review='rejected',billing_status='active',paid_until=now()+interval '1 day',last_verified_at=now(),findings=$2::jsonb WHERE id=$1",[rejected.id,JSON.stringify({urlSecurity:'blocked',webRisk:'clear',scanner:'clear'})]);
  const suspended=await campaign('pending');await reserveSlot(pool,suspended.id,randomUUID());
  await pool.query("UPDATE sponsor_campaigns SET review='suspended',billing_status='active',paid_until=now()+interval '1 day',last_verified_at=now() WHERE id=$1",[suspended.id]);
  const blockedRescreen=await campaign('approved');await reserveSlot(pool,blockedRescreen.id,randomUUID());
  await pool.query("UPDATE sponsor_campaigns SET billing_status='active',paid_until=now()+interval '1 day',last_verified_at=now(),findings=$2::jsonb WHERE id=$1",[blockedRescreen.id,JSON.stringify({urlSecurity:'clear',webRisk:'clear',scanner:'clear',screenedUrl:'https://good.com/',rescreenState:{urlSecurity:'blocked',webRisk:'clear',scanner:'blocked'}})]);
  const snapshot=await issueHomeSlots(pool);
  assert.equal(snapshot.slots.length,6);assert.deepEqual(snapshot.slots.map(s=>s.position),Array.from({length:6},(_,i)=>i+1));
  const byPosition=new Map(snapshot.slots.map(s=>[s.position,s]));
  assert.deepEqual(byPosition.get(1),{position:1,state:'reserved'});
  assert.deepEqual(byPosition.get(2),{position:2,state:'published'});
  assert.deepEqual(byPosition.get(3),{position:3,state:'verifying',productName:'Safe Sponsor'});
  assert.deepEqual(byPosition.get(4),{position:4,state:'reserved'},'unsafe campaigns must not expose brand data');
  assert.deepEqual(byPosition.get(5),{position:5,state:'reserved'},'suspended campaigns must not expose brand data');
  assert.deepEqual(byPosition.get(6),{position:6,state:'reserved'},'an unsafe in-flight rescreen must hide brand data');
  assert.equal(snapshot.slots.some(s=>s.position>6),false,'positions 7-10 are hidden from the homepage snapshot');
  assert.deepEqual(Object.keys(byPosition.get(3)).sort(),['position','productName','state']);
  assert.equal(snapshot.ads.length,1);assert.equal(snapshot.ads[0].position,2);assert.equal(snapshot.ads[0].productName,'Safe Sponsor');
  assert.deepEqual(Object.keys(snapshot.ads[0]).sort(),['asset','position','productName','token']);
  await pool.query('UPDATE sponsor_settings SET delivery_enabled=false');
  const disabled=await issueHomeSlots(pool);
  assert.equal(disabled.ads.length,0);assert.equal(disabled.slots.find(s=>s.position===1).state,'reserved');assert.equal(disabled.slots.find(s=>s.position===2).state,'reserved');assert.equal(disabled.slots.find(s=>s.position===3).state,'reserved');assert.equal('productName' in disabled.slots.find(s=>s.position===3),false);
  await pool.query('UPDATE sponsor_settings SET delivery_enabled=true');
 });
 await t.test('unsafe in-flight rescreen evidence suppresses every ad delivery path',async()=>{
  await resetSponsorship();
  const c=await campaign('approved');await reserveSlot(pool,c.id,randomUUID());
  await pool.query("UPDATE sponsor_campaigns SET billing_status='active',paid_until=now()+interval '1 day',last_verified_at=now(),findings=$2::jsonb WHERE id=$1",[c.id,JSON.stringify({webRisk:'clear',scanner:'clear',urlSecurity:'clear',screenedUrl:'https://good.com/',chain:['https://good.com/'],rescreenState:{webRisk:'clear',scanner:'blocked',urlSecurity:'blocked'}})]);
  assert.equal(await issueAd(pool,'/guides/test'),null);
  const home=await issueHomeSlots(pool);
  assert.deepEqual(home.ads,[]);assert.deepEqual(home.slots[0],{position:1,state:'reserved'});
 });
 await t.test('portal/admin require authentication, mutation origin and campaign ownership',async()=>{
  const {default:handler}=await import('../../api/_handlers/sponsorship/index.ts');
  const anon=await responseOf(handler,request('/api/sponsorship/me',null,{},'GET'));assert.equal(anon.status,401);
  const forged=await responseOf(handler,request('/api/sponsorship/admin-settings','{}',{origin:'https://evil.com'}));assert.equal(forged.status,403); // no mutation
  const c=await campaign();
  const cookie=await cookieFor(c.userId);
  const me=await responseOf(handler,request('/api/sponsorship/me',null,{cookie},'GET'));assert.equal(me.status,200);assert.equal(me.body.campaign.id,c.id);
  const other=await campaign();
  const denied=await responseOf(handler,request(`/api/sponsorship/preview?id=${other.id}`,null,{cookie},'GET'));assert.notEqual(denied.status,200);
  const admin=await responseOf(handler,request('/api/sponsorship/admin',null,{cookie},'GET'));assert.equal(admin.status,403);
  const premiumCustomer=`premium_${randomUUID()}`;
  await pool.query("INSERT INTO billing_customers(user_id,customer_id,creation_state,billing_cycle_anchor_at) VALUES($1,$2,'ready',now()-interval '1 day')",[c.userId,premiumCustomer]);
  const subscriptionId=`premium_sub_${randomUUID()}`;
  await pool.query(`INSERT INTO billing_subscriptions(provider_subscription_id,user_id,customer_id,product_id,plan,currency,provider_status,last_confirmed_paid_from,last_confirmed_paid_through,last_verified_at) VALUES($1,$2,$3,'premium_test_product','monthly','USD','active',now()-interval '1 day',now()+interval '1 month',now())`,[subscriptionId,c.userId,premiumCustomer]);
  const ad=await responseOf(handler,request('/api/sponsorship/serve',JSON.stringify({path:'/guides/test',desktop:true}),{cookie,origin:process.env.BETTER_AUTH_URL,referer:`${process.env.BETTER_AUTH_URL}/guides/test`,'user-agent':'Mozilla/5.0'}));assert.equal(ad.status,200);assert.equal(ad.body.ad,null);
  await pool.query("UPDATE sponsor_settings SET delivery_enabled=true");
  await pool.query("UPDATE billing_subscriptions SET access_block_reason='test_refund',last_verified_at=now()-interval '25 hours' WHERE provider_subscription_id=$1",[subscriptionId]);
  const staleServe=await responseOf(handler,request('/api/sponsorship/serve',JSON.stringify({path:'/guides/test',desktop:true}),{cookie,origin:process.env.BETTER_AUTH_URL,referer:`${process.env.BETTER_AUTH_URL}/guides/test`,'user-agent':'Mozilla/5.0'}));assert.equal(staleServe.status,200);assert.equal(staleServe.body.ad,null);
  const staleHome=await responseOf(handler,request('/api/sponsorship/home-slots',JSON.stringify({path:'/',desktop:true}),{cookie,origin:process.env.BETTER_AUTH_URL,referer:`${process.env.BETTER_AUTH_URL}/`,'user-agent':'Mozilla/5.0'}));assert.equal(staleHome.status,200);assert.deepEqual(staleHome.body.ads,[]);

 });
 await t.test('invalid sponsor banners return 400 and log only their validation stage',async()=>{
  await resetSponsorship();
  const {default:handler}=await import('../../api/_handlers/sponsorship/index.ts');
  const c=await campaign(),cookie=await cookieFor(c.userId),storage=createImageMemoryStorage();
  setImageStorageForTest(storage);
  const originalError=console.error,diagnostics=[];console.error=(...args)=>diagnostics.push(args);
  try{
   const invalid=await responseOf(handler,request('/api/sponsorship/submit',JSON.stringify({destination:'https://good.com/',banner:Buffer.from('not a png').toString('base64'),mime:'image/png'}),{cookie,origin:process.env.BETTER_AUTH_URL}));
   assert.equal(invalid.status,400);
   assert.deepEqual(invalid.body.error,{code:'invalid_banner',message:'invalid banner'});
   assert.deepEqual(diagnostics.map(args=>args[1]),[{stage:'image_optimization',reason:'invalid_banner'}]);
  }finally{console.error=originalError;setImageStorageForTest(undefined);}
 });
 await t.test('sponsor submit logs the exact failed S3 put without provider details',async()=>{
  await resetSponsorship();
  const {default:handler}=await import('../../api/_handlers/sponsorship/index.ts');
  const bytes=await sharp({create:{width:300,height:300,channels:3,background:'purple'}}).png().toBuffer();
  for(const failedPut of [1,2]){
   const c=await campaign(),cookie=await cookieFor(c.userId),storage=createImageMemoryStorage(),put=storage.put.bind(storage);
   let puts=0;storage.put=async(...args)=>{puts++;if(puts===failedPut){const error=new ImageStorageError('access_denied');error.message='bucket=private-bucket key=sponsors/approved/private/banner.png token=secret-token signed_url=https://storage.invalid/?signature=secret provider=private-message';throw error;}return put(...args);};
   setImageStorageForTest(storage);
   const originalError=console.error,diagnostics=[];console.error=(...args)=>diagnostics.push(args);
   try{
    const response=await responseOf(handler,request('/api/sponsorship/submit',JSON.stringify({destination:'https://good.com/',banner:bytes.toString('base64'),mime:'image/png'}),{cookie,origin:process.env.BETTER_AUTH_URL}));
    assert.equal(response.status,503);
    assert.deepEqual(response.body.error,{code:'sponsorship_unavailable',message:'Sponsorship is temporarily unavailable. Please try again later.'});
    assert.deepEqual(diagnostics.map(args=>args[1]),[{stage:failedPut===1?'storage_put_original':'storage_put_optimized',reason:'access_denied'}]);
    assert(!JSON.stringify(diagnostics).includes('private-bucket'));
    assert(!JSON.stringify(diagnostics).includes('banner.png'));
    assert(!JSON.stringify(diagnostics).includes('secret-token'));
    assert(!JSON.stringify(diagnostics).includes('storage.invalid'));
    assert(!JSON.stringify(diagnostics).includes('private-message'));
   }finally{console.error=originalError;setImageStorageForTest(undefined);}
  }
 });
 await t.test('sponsor asset storage failures are distinguishable in safe logs and stay generic publicly',async()=>{
  await resetSponsorship();
  const c=await campaign('approved'),reservation=await reserveSlot(pool,c.id,randomUUID());
  await pool.query("UPDATE sponsor_campaigns SET billing_status='active',paid_until=now()+interval '1 month',last_verified_at=now() WHERE id=$1",[c.id]);
  await pool.query("UPDATE sponsor_checkouts SET state='confirmed' WHERE id=$1",[reservation.id]);
  const home=await issueHomeSlots(pool),ad=home.ads.find(item=>item.position===1);
  assert(ad,'the test campaign should produce a fresh published asset permit');
  const {default:handler}=await import('../../api/_handlers/sponsorship/index.ts');
  const storage=createImageMemoryStorage();
  const storageError=Object.assign(new Error('bucket=private-bucket key=sponsors/approved/private/banner.png token=permit-token-secret credential=secret signed_url=https://storage.example/object?X-Amz-Signature=fake-signature provider=private-provider-message'),{name:'AccessDenied',$metadata:{httpStatusCode:403}});
  setImageStorageForTest({...storage,get:async()=>{throw storageError;}});
  const originalError=console.error,diagnostics=[];
  console.error=(...args)=>diagnostics.push(args);
  try{
   const missing=await responseOf(handler,request(`/api/sponsorship/asset?token=${'x'.repeat(43)}`,null,{'user-agent':'Mozilla/5.0'},'GET'));
   assert.equal(missing.status,503);assert.deepEqual(missing.body,{error:{code:'sponsorship_unavailable',message:'Sponsorship is temporarily unavailable. Please try again later.'}});
   const failedRead=await responseOf(handler,request(`/api/sponsorship/asset?token=${encodeURIComponent(ad.token)}`,null,{'user-agent':'Mozilla/5.0'},'GET'));
   assert.equal(failedRead.status,503);assert.deepEqual(failedRead.body,missing.body);
   assert.deepEqual(diagnostics.map(args=>args[1]),[
    {stage:'permit_lookup',reason:'permit_missing'},
    {stage:'storage_read',reason:'access_denied'},
   ]);
   assert(!JSON.stringify(diagnostics).includes('private-bucket'));
   assert(!JSON.stringify(diagnostics).includes('banner.png'));
   assert(!JSON.stringify(diagnostics).includes('permit-token-secret'));
   assert(!JSON.stringify(diagnostics).includes('secret'));
   assert(!JSON.stringify(diagnostics).includes('storage.example'));
   assert(!JSON.stringify(diagnostics).includes('fake-signature'));
   assert(!JSON.stringify(diagnostics).includes('private-provider-message'));
   assert(!JSON.stringify(failedRead.body).includes('AccessDenied'));
  }finally{
   console.error=originalError;
   setImageStorageForTest(undefined);
  }
 });
 await t.test('verified waitlist is unique, explicit opt-in and supports token unsubscribe',async()=>{
  const c=await campaign();const u={id:c.userId,email:`${c.userId}@test.invalid`};
  await joinWaitlist(pool,u,true);await joinWaitlist(pool,u,true);assert.equal((await pool.query('SELECT count(*) FROM sponsor_waitlist WHERE user_id=$1',[u.id])).rows[0].count,'1');
  await assert.rejects(()=>joinWaitlist(pool,u,'yes'));
  await joinWaitlist(pool,u,false);assert.equal((await pool.query('SELECT opted_in FROM sponsor_waitlist WHERE user_id=$1',[u.id])).rows[0].opted_in,false);
  await joinWaitlist(pool,u,true);
  const originalFetch=globalThis.fetch;let email;
  try{
   globalThis.fetch=async(input,init)=>{assert.equal(new URL(input).origin,'https://mail.test.invalid');email=JSON.parse(init.body);return Response.json({id:'test-sponsor-mail'});};
   const before=(await pool.query('SELECT count(*) FROM sponsor_checkouts')).rows[0].count;
   assert.equal((await notifyWaitlist(pool)).notified,1);assert.equal(email.to,u.email);
   const link=email.text.match(/To unsubscribe: (https?:\/\/\S+)/)[1];const token=new URL(link).searchParams.get('unsubscribe');
   const {default:handler}=await import('../../api/_handlers/sponsorship/index.ts');
   const result=await responseOf(handler,request('/api/sponsorship/unsubscribe',JSON.stringify({token}),{origin:process.env.BETTER_AUTH_URL}));assert.equal(result.status,200);
   assert.equal((await pool.query('SELECT opted_in FROM sponsor_waitlist WHERE user_id=$1',[u.id])).rows[0].opted_in,false);
   assert.equal((await notifyWaitlist(pool)).notified,0);assert.equal((await pool.query('SELECT count(*) FROM sponsor_checkouts')).rows[0].count,before);
  }finally{globalThis.fetch=originalFetch;}

 });
 await t.test('durable schedule runs traffic once daily and retains last successful snapshot on failure',async()=>{
  const {sponsorTick}=await import('../../api/_lib/sponsorship/maintenance.ts');
  await pool.query("UPDATE sponsor_jobs SET next_run_at=now()-interval '1 hour'");
  let calls=0,httpCalls=0;const ops={billing:async()=>{},moderate:async()=>{},traffic:async()=>{calls++;throw Error('API outage');},httpTraffic:async()=>{httpCalls++;throw Error('HTTP API outage');}};
  await sponsorTick(pool,ops);await sponsorTick(pool,ops);assert.equal(calls,1);assert.equal(httpCalls,1);
  const job=(await pool.query("SELECT safe_error,next_run_at FROM sponsor_jobs WHERE name='traffic'")).rows[0];assert.equal(job.safe_error,'traffic_refresh_failed');assert(new Date(job.next_run_at)>new Date());
 });
 await t.test('HTTP snapshots retain exact period uniques and survive a failed refresh',async()=>{
  const now=new Date(Date.now()-3*86400000);
  const fixture={total:[{uniq:{uniques:7}}],days:[],countries:[{sum:{requests:10,countryMap:[{clientCountryName:'US',requests:4},{clientCountryName:'IN',requests:6}]}}]};
  const settings={settings:{httpRequests1dGroups:{enabled:true,maxDuration:31*86400,notOlderThan:31*86400,maxPageSize:100},httpRequests1hGroups:{enabled:true,maxDuration:86400,notOlderThan:86400,maxPageSize:100}}};
  let calls=0;await ingestHttpTraffic(pool,{SPONSOR_CF_ANALYTICS_TOKEN:'test'},async()=>Response.json({data:{viewer:{zones:[++calls===1?settings:fixture]}},errors:null}),now);
  const job=(await pool.query("SELECT last_success_at,safe_error FROM sponsor_jobs WHERE name='http-traffic'")).rows[0];assert.equal(job.last_success_at.toISOString(),now.toISOString());assert.equal(job.safe_error,null);
  await assert.rejects(()=>ingestHttpTraffic(pool,{}));
  const result=await httpTrafficSnapshot(pool);assert.equal(result.total,7);assert.equal(result.stale,true);assert.equal(result.updatedAt,now.toISOString());assert.equal(result.tier1.share,.4);assert.equal(result.countries[0].country,'IN');
 });
 await t.test('stale traffic survives a failed API refresh with its original timestamp and denominator',async()=>{
  await pool.query('TRUNCATE sponsor_traffic');
  const at=new Date(Date.now()-3*86400000);
  for(let i=1;i<=30;i++)await pool.query(`INSERT INTO sponsor_traffic VALUES((($1::timestamptz AT TIME ZONE 'UTC')::date-$2::int),100,'{"US":60,"Unknown":40}',1,$1,'rumPageloadEventsAdaptiveGroups','safeimagetools.com','09d46d7f43e845a2bf8575829b1551cb')`,[at,i]);
  await pool.query("UPDATE sponsor_jobs SET last_success_at=$1 WHERE name='traffic'",[at]);
  await assert.rejects(()=>ingestTraffic(pool,{}));const snapshot=await trafficSnapshot(pool);assert.equal(snapshot.total,3000);assert.equal(snapshot.stale,true);assert.equal(snapshot.countries[0].share,.6);assert.equal(snapshot.updatedAt,at.toISOString());
 });
 }finally{await pool.end();const {closeDatabasePool}=await import('../../api/_lib/db.ts');await closeDatabasePool();}
});
