import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import type DodoPayments from 'dodopayments';
import { createDodoClient } from '../dodo-client.ts';
import { inventoryLock, reserveSlot, transaction } from './store.ts';
import { providerLink } from './policy.ts';
import { expectedSponsorDodoMode } from '../../../lib/sponsorship-policy.ts';
import { SPONSORSHIP_CONTRACT } from '../../../lib/sponsorship-contract.ts';

export function sponsorCheckoutConfigured(env=process.env) {
 const expectedMode=expectedSponsorDodoMode(env.PREMIUM_DEPLOYMENT_ENVIRONMENT);
 return Boolean(expectedMode&&env.DODO_PAYMENTS_ENVIRONMENT===expectedMode&&env.SPONSOR_CHECKOUT_ENABLED==='true'&&
  env.SPONSOR_DODO_PRODUCT_ID?.trim()&&env.DODO_BUSINESS_ID?.trim()&&env.DODO_PAYMENTS_API_KEY?.trim()&&env.DODO_PAYMENTS_WEBHOOK_KEY?.trim());
}
export function sponsorProvider(env=process.env) {
  const expectedMode=expectedSponsorDodoMode(env.PREMIUM_DEPLOYMENT_ENVIRONMENT);
  if(!expectedMode||env.DODO_PAYMENTS_ENVIRONMENT!==expectedMode)throw new Error('sponsor_payment_environment_mismatch');
  return createDodoClient(env);
}
export function validateSponsorProduct(product: DodoPayments.Products.Product, env=process.env) {
 const price=product.price;
 if(product.product_id!==env.SPONSOR_DODO_PRODUCT_ID||product.business_id!==env.DODO_BUSINESS_ID||!product.is_recurring||price.type!=='recurring_price'||
 price.price!==SPONSORSHIP_CONTRACT.priceCents||price.currency!==SPONSORSHIP_CONTRACT.currency||
 price.payment_frequency_count!==SPONSORSHIP_CONTRACT.paymentFrequencyCount||price.payment_frequency_interval!==SPONSORSHIP_CONTRACT.paymentFrequencyInterval||
 price.subscription_period_count!==SPONSORSHIP_CONTRACT.subscriptionPeriodCount||price.subscription_period_interval!==SPONSORSHIP_CONTRACT.subscriptionPeriodInterval||
 Boolean(price.purchasing_power_parity)!==SPONSORSHIP_CONTRACT.purchasingPowerParity||price.tax_inclusive!==SPONSORSHIP_CONTRACT.taxInclusive||
 (price.discount_bps??0)!==SPONSORSHIP_CONTRACT.discountBps||(price.discount??0)!==0||(price.trial_period_days??0)!==SPONSORSHIP_CONTRACT.trialPeriodDays)throw new Error('sponsor_product_mismatch');
}
export async function startCheckout(pool:Pool,campaignId:string,user:{id:string;email:string;name:string},provider=sponsorProvider()) {
 if(!sponsorCheckoutConfigured())throw new Error('checkout_disabled');
 const productId=process.env.SPONSOR_DODO_PRODUCT_ID;
 if(!productId)throw new Error('checkout_disabled');
 validateSponsorProduct(await provider.products.retrieve(productId));
 const claim=await reserveSlot(pool,campaignId,randomUUID());
 if(!claim.created){
  if(claim.state==='pending'&&claim.session_id){
   const status=await provider.checkoutSessions.retrieve(claim.session_id);
   if(status.id===claim.session_id&&status.payment_status==='failed'){
    await transaction(pool,async c=>{await inventoryLock(c);await c.query("UPDATE sponsor_slots SET campaign_id=NULL,attempt_id=NULL,reserved_until=NULL WHERE attempt_id=$1 AND EXISTS(SELECT 1 FROM sponsor_checkouts WHERE id=$1 AND state='pending' AND session_id=$2)",[claim.id,claim.session_id]);await c.query("UPDATE sponsor_checkouts SET state='closed',checkout_url=NULL WHERE id=$1 AND state='pending' AND session_id=$2",[claim.id,claim.session_id]);});
    return startCheckout(pool,campaignId,user,provider);
   }
  }
  if(claim.state==='pending'&&claim.checkout_url)return {checkoutUrl:claim.checkout_url};throw new Error('checkout_needs_review');
 }
 try{
  const origin=new URL(process.env.BETTER_AUTH_URL!).origin;
  const session=await provider.checkoutSessions.create({
   product_cart:[{product_id:productId,quantity:1}],
   customer:{email:user.email,name:user.name},billing_currency:'USD',subscription_data:{trial_period_days:0},
   metadata:{sponsor_campaign_id:campaignId,sponsor_attempt_id:claim.id,sponsor_user_id:user.id},
   return_url:`${origin}/advertise/portal`,cancel_url:`${origin}/advertise/portal`,
   feature_flags:{allow_currency_selection:false,allow_discount_code:false,allow_customer_editing_email:false},
  },{idempotencyKey:claim.id});
  if(!providerLink(session.checkout_url,'checkout')||!session.session_id)throw new Error('checkout_response_invalid');
  await pool.query("UPDATE sponsor_checkouts SET state='pending',session_id=$2,checkout_url=$3,updated_at=now() WHERE id=$1 AND state='creating'",[claim.id,session.session_id,session.checkout_url]);
  return {checkoutUrl:session.checkout_url};
 }catch{
  // An ambiguous financial side effect retains inventory. Never retry with a fresh session.
  await pool.query("UPDATE sponsor_checkouts SET state='unknown',safe_error='checkout_outcome_unknown',updated_at=now() WHERE id=$1 AND state='creating'",[claim.id]);
  throw new Error('checkout_needs_review');
 }
}
export async function enqueueSponsorEvent(pool:Pool,webhookId:string,type:string,data:Record<string,unknown>):Promise<boolean>{
 const meta=data.metadata as Record<string,string>|undefined;
 let sub=typeof data.subscription_id==='string'?data.subscription_id:undefined;
 let campaign=meta?.sponsor_campaign_id;
 if((type.startsWith('refund.')||type.startsWith('dispute.'))&&typeof data.payment_id==='string'){
  const payment=await pool.query('SELECT id,subscription_id FROM sponsor_campaigns WHERE source_payment_id=$1',[data.payment_id]);
  if(payment.rows[0]){campaign=payment.rows[0].id;sub=payment.rows[0].subscription_id;}
 }
 if(!campaign&&sub){const existing=await pool.query('SELECT id FROM sponsor_campaigns WHERE subscription_id=$1',[sub]);campaign=existing.rows[0]?.id;}
 if(!campaign)return false;
 if(!/^[0-9a-f-]{36}$/i.test(campaign)||!sub)return true;
 await pool.query(`INSERT INTO sponsor_events(webhook_id,subscription_id,campaign_id) VALUES($1,$2,$3) ON CONFLICT(webhook_id) DO NOTHING`,[webhookId,sub,campaign]);
 return true;
}

export async function reconcileSubscription(pool:Pool,subId:string,provider=sponsorProvider()){
 const s=await provider.subscriptions.retrieve(subId);
 const campaignId=s.metadata.sponsor_campaign_id,attemptId=s.metadata.sponsor_attempt_id;
 if(!campaignId||!attemptId||s.product_id!==process.env.SPONSOR_DODO_PRODUCT_ID||s.currency!==SPONSORSHIP_CONTRACT.currency||s.quantity!==1||
 s.recurring_pre_tax_amount!==SPONSORSHIP_CONTRACT.priceCents||s.trial_period_days!==SPONSORSHIP_CONTRACT.trialPeriodDays||
 s.payment_frequency_interval!==SPONSORSHIP_CONTRACT.paymentFrequencyInterval||s.payment_frequency_count!==SPONSORSHIP_CONTRACT.paymentFrequencyCount||
 s.subscription_period_interval!==SPONSORSHIP_CONTRACT.subscriptionPeriodInterval||s.subscription_period_count!==SPONSORSHIP_CONTRACT.subscriptionPeriodCount||
 s.tax_inclusive!==SPONSORSHIP_CONTRACT.taxInclusive)throw new Error('subscription_contract_mismatch');
 const end=new Date(s.next_billing_date),start=new Date(s.previous_billing_date);
 // Failed mandates have no paid period: Dodo legitimately returns equal dates.
 const terminal=['failed','cancelled','expired'].includes(s.status);
 if(!Number.isFinite(end.getTime())||!Number.isFinite(start.getTime())||end<start||(!terminal&&end<=start))throw new Error('subscription_period_invalid');
 let paid=false;let paymentId:string|null=null;
 if(s.status==='active'){
  const payments=await provider.payments.list({subscription_id:subId,status:'succeeded',page_size:5,page_number:0,created_at_gte:new Date(start.getTime()-60000).toISOString()});
  if(payments.items.length>=5)throw new Error('payment_history_needs_review');
  for(const item of payments.items){
   const p=await provider.payments.retrieve(item.payment_id);
   const createdAt=new Date(p.created_at);
   if(p.status==='succeeded'&&p.business_id===process.env.DODO_BUSINESS_ID&&p.subscription_id===subId&&p.currency==='USD'&&p.customer.customer_id===s.customer.customer_id&& !p.refund_status&&p.disputes.length===0&&createdAt>=new Date(start.getTime()-60000)&&createdAt<end){paid=true;paymentId=p.payment_id;break;}
  }
 }
 return transaction(pool,async c=>{
  await inventoryLock(c);
  const result=await c.query(`SELECT c.*,a.session_id,a.state AS checkout_state FROM sponsor_campaigns c JOIN sponsor_checkouts a ON a.campaign_id=c.id WHERE c.id=$1 AND a.id=$2 AND c.current_attempt_id=a.id FOR UPDATE OF c,a`,[campaignId,attemptId]);
  const row=result.rows[0];
  if(!row){const old=await c.query('SELECT id FROM sponsor_checkouts WHERE id=$1 AND campaign_id=$2',[attemptId,campaignId]);if(old.rowCount)return;throw new Error('subscription_owner_mismatch');}
  if(!row||row.user_id!==s.metadata.sponsor_user_id||(row.subscription_id&&row.subscription_id!==subId)||(row.customer_id&&row.customer_id!==s.customer.customer_id))throw new Error('subscription_owner_mismatch');
  const slot=await c.query('SELECT position FROM sponsor_slots WHERE campaign_id=$1 AND attempt_id=$2',[campaignId,attemptId]);
  if(['active','pending','past_due','on_hold','paused'].includes(s.status)&&!slot.rowCount)throw new Error('subscription_slot_missing');
  await c.query(`UPDATE sponsor_campaigns SET subscription_id=$2,customer_id=$3,billing_status=$4,paid_until=$5,cancel_at_period_end=$6,source_payment_id=COALESCE($7,source_payment_id),last_verified_at=now(),updated_at=now() WHERE id=$1`,[campaignId,subId,s.customer.customer_id,s.status==='active'&&!paid?'pending':s.status,paid?end:null,s.cancel_at_next_billing_date,paymentId]);
  await c.query("UPDATE sponsor_checkouts SET state='confirmed',subscription_id=$2,checkout_url=NULL,safe_error=NULL,updated_at=now() WHERE id=$1",[attemptId,subId]);
  if(['cancelled','expired','failed'].includes(s.status))await c.query('UPDATE sponsor_slots SET campaign_id=NULL,attempt_id=NULL,reserved_until=NULL WHERE campaign_id=$1',[campaignId]);
 });
}
export async function billingMaintenance(pool:Pool,provider=sponsorProvider()) {
 const events=await pool.query("SELECT * FROM sponsor_events WHERE state<>'done' AND due_at<=now() AND attempts<8 ORDER BY received_at LIMIT 10");
 for(const e of events.rows){
  try{await reconcileSubscription(pool,e.subscription_id,provider);await pool.query("UPDATE sponsor_events SET state='done',safe_error=NULL WHERE webhook_id=$1",[e.webhook_id]);}
  catch{await pool.query("UPDATE sponsor_events SET state='failed',attempts=attempts+1,due_at=now()+interval '15 minutes',safe_error='subscription_reconciliation_failed' WHERE webhook_id=$1",[e.webhook_id]);}
 }
 const stale=await pool.query("SELECT subscription_id FROM sponsor_campaigns WHERE subscription_id IS NOT NULL AND (last_verified_at IS NULL OR last_verified_at<now()-interval '1 hour') ORDER BY last_verified_at NULLS FIRST LIMIT 3");
 for(const row of stale.rows)await reconcileSubscription(pool,row.subscription_id,provider).catch(()=>undefined);
 const reservations=await pool.query(`SELECT a.* FROM sponsor_checkouts a JOIN sponsor_slots s ON s.attempt_id=a.id WHERE a.state IN ('pending','creating','unknown') AND a.created_at<now()-interval '25 hours' LIMIT 10`);
 for(const a of reservations.rows){
  if(!a.session_id){await pool.query("UPDATE sponsor_checkouts SET state='unknown',safe_error='checkout_reconciliation_required' WHERE id=$1",[a.id]);continue;}
  const session=await provider.checkoutSessions.retrieve(a.session_id);
  if(session.id!==a.session_id)continue;
  if(session.payment_id){
   const p=await provider.payments.retrieve(session.payment_id);
   if(p.subscription_id){await reconcileSubscription(pool,p.subscription_id,provider).catch(()=>undefined);continue;}
   if(!['failed','cancelled'].includes(p.status??''))continue;
  }
  // Dodo documents 24h session expiry. 25h plus current provider lookup; processing payments retain their reservation.
  await transaction(pool,async c=>{await inventoryLock(c);await c.query("UPDATE sponsor_slots SET campaign_id=NULL,attempt_id=NULL,reserved_until=NULL WHERE attempt_id=$1 AND EXISTS(SELECT 1 FROM sponsor_checkouts WHERE id=$1 AND state IN ('pending','unknown'))",[a.id]);await c.query("UPDATE sponsor_checkouts SET state='closed',checkout_url=NULL WHERE id=$1 AND state IN ('pending','unknown')",[a.id]);});
 }
}
