import { randomBytes, createHash } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { PUBLIC_SLOT_COUNT } from './policy.ts';
export const digest=(s:string)=>createHash('sha256').update(s).digest('hex');
export const permit=()=>randomBytes(32).toString('base64url');
export async function transaction<T>(pool:Pool,work:(c:PoolClient)=>Promise<T>):Promise<T>{
 const c=await pool.connect();try{await c.query('BEGIN');await c.query("SET LOCAL statement_timeout='5s'");const result=await work(c);await c.query('COMMIT');return result;}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
}
// Every inventory mutation uses this lock, with the same lock order.
export async function inventoryLock(c:PoolClient){await c.query("SELECT pg_advisory_xact_lock(hashtext('sponsor-inventory-v1'))");}
export async function reserveSlot(pool:Pool,campaignId:string,attemptId:string){
 return transaction(pool,async c=>{
  await inventoryLock(c);
  const settings=await c.query('SELECT checkout_enabled FROM sponsor_settings');
  if(!settings.rows[0]?.checkout_enabled)throw new Error('checkout_disabled');
  const campaign=await c.query("SELECT review,subscription_id,billing_status FROM sponsor_campaigns WHERE id=$1 FOR UPDATE",[campaignId]);
  if(!['pending','approved'].includes(campaign.rows[0]?.review)||(campaign.rows[0]?.subscription_id&&!['cancelled','expired','failed'].includes(campaign.rows[0].billing_status)))throw new Error('campaign_not_eligible');
  const existing=await c.query('SELECT a.id,a.state,a.checkout_url,a.session_id FROM sponsor_slots s JOIN sponsor_checkouts a ON a.id=s.attempt_id WHERE s.campaign_id=$1',[campaignId]);
  if(existing.rows[0])return {created:false,...existing.rows[0]};
  const free=await c.query(`SELECT position FROM sponsor_slots WHERE campaign_id IS NULL AND position<=${PUBLIC_SLOT_COUNT} ORDER BY position LIMIT 1 FOR UPDATE`);
  if(!free.rows[0])throw new Error('sold_out');
  await c.query('INSERT INTO sponsor_checkouts(id,campaign_id) VALUES($1,$2)',[attemptId,campaignId]);
  await c.query("UPDATE sponsor_campaigns SET current_attempt_id=$2,source_payment_id=NULL,subscription_id=NULL,customer_id=NULL,billing_status='none',paid_until=NULL,last_verified_at=NULL,cancel_at_period_end=false WHERE id=$1",[campaignId,attemptId]);
  await c.query("UPDATE sponsor_slots SET campaign_id=$1,attempt_id=$2,reserved_until=now()+interval '24 hours' WHERE position=$3",[campaignId,attemptId,free.rows[0].position]);
  return {created:true,id:attemptId,state:'creating',checkout_url:null};
 });
}
export const paidEligibleSql="c.review='approved' AND c.findings->>'urlSecurity'='clear' AND c.findings->>'webRisk'='clear' AND c.findings->>'scanner'='clear' AND c.findings->>'error' IS NULL AND c.findings#>>'{rescreenState,urlSecurity}' IS DISTINCT FROM 'blocked' AND c.findings#>>'{rescreenState,webRisk}' IS DISTINCT FROM 'blocked' AND c.findings#>>'{rescreenState,scanner}' IS DISTINCT FROM 'blocked' AND c.findings->>'screenedUrl'=c.destination AND c.billing_status='active' AND c.paid_until>now() AND c.last_verified_at>now()-interval '26 hours' AND c.screened_at>now()-interval '24 hours'";
export async function issueAd(pool:Pool,path:string){
 return transaction(pool,async c=>{
  // Serial selection gives round robin across all processes, without storing visitor identity.
  await inventoryLock(c);
  const setting=await c.query('SELECT delivery_enabled FROM sponsor_settings');
  if(!setting.rows[0]?.delivery_enabled)return null;
  const r=await c.query(`SELECT c.id,c.revision,c.product_name FROM sponsor_campaigns c JOIN sponsor_slots s ON s.campaign_id=c.id WHERE ${paidEligibleSql} ORDER BY c.last_served_at NULLS FIRST,c.id LIMIT 1 FOR UPDATE OF c`);
  const row=r.rows[0];if(!row)return null;
  const token=permit();await c.query("INSERT INTO sponsor_permits(token_hash,campaign_id,revision,expires_at) VALUES($1,$2,$3,now()+interval '10 minutes')",[digest(token),row.id,row.revision]);
  await c.query('UPDATE sponsor_campaigns SET served=served+1,last_served_at=clock_timestamp() WHERE id=$1',[row.id]);
  void path;
  return {token,productName:row.product_name,asset:`/api/sponsorship/asset?token=${encodeURIComponent(token)}`};
 });
}
export async function recordEvent(pool:Pool,token:string,kind:'impression'|'click'){
 return transaction(pool,async c=>{
  const col=kind==='impression'?'impressed_at':'clicked_at';
  const r=await c.query(`UPDATE sponsor_permits p SET ${col}=now() FROM sponsor_campaigns c,sponsor_settings settings WHERE p.token_hash=$1 AND p.campaign_id=c.id AND p.revision=c.revision AND p.expires_at>now() AND p.${col} IS NULL AND settings.delivery_enabled AND ${paidEligibleSql} AND ${kind==='impression'?"p.issued_at<=now()-interval '1 second'":"p.impressed_at IS NOT NULL"} RETURNING p.campaign_id,c.destination`,[digest(token)]);
  const row=r.rows[0];if(!row)return null;
  await c.query(`INSERT INTO sponsor_daily(campaign_id,day,${kind==='impression'?'impressions':'clicks'}) VALUES($1,(now() AT TIME ZONE 'UTC')::date,1) ON CONFLICT(campaign_id,day) DO UPDATE SET ${kind==='impression'?'impressions=sponsor_daily.impressions+1':'clicks=sponsor_daily.clicks+1'}`,[row.campaign_id]);
  return row;
 });
}

export type HomeSlotState='free'|'reserved'|'verifying'|'published';
async function homeSlots(pool:Pool){
 return transaction(pool,async c=>{
  await inventoryLock(c);
  const settings=await c.query('SELECT delivery_enabled FROM sponsor_settings');
  const deliveryEnabled=Boolean(settings.rows[0]?.delivery_enabled);
  // One locked snapshot keeps grid occupancy and issued permits consistent.
  const slots=await c.query(`SELECT s.position,s.campaign_id,c.id,c.revision,c.product_name,c.review,
   c.billing_status,c.paid_until,c.last_verified_at,
   COALESCE(c.findings->>'urlSecurity'='blocked',false) OR COALESCE(c.findings->>'webRisk'='blocked',false) OR
    COALESCE(c.findings->>'scanner'='blocked',false) OR COALESCE(c.findings#>>'{rescreenState,urlSecurity}'='blocked',false) OR
    COALESCE(c.findings#>>'{rescreenState,webRisk}'='blocked',false) OR COALESCE(c.findings#>>'{rescreenState,scanner}'='blocked',false) AS unsafe,
   CASE WHEN ${paidEligibleSql} THEN true ELSE false END AS eligible,
   (c.billing_status='active' AND c.paid_until>now() AND c.last_verified_at>now()-interval '26 hours') AS paid_current
   FROM sponsor_slots s LEFT JOIN sponsor_campaigns c ON c.id=s.campaign_id WHERE s.position<=${PUBLIC_SLOT_COUNT} ORDER BY s.position LIMIT ${PUBLIC_SLOT_COUNT}`);
  const ads:Array<{position:number;token:string;productName:string;asset:string}>=[];
  const states:Array<{position:number;state:HomeSlotState;productName?:string}>=[];
  for(const row of slots.rows){
   const occupied=row.campaign_id!==null;
   const published=deliveryEnabled&&occupied&&row.eligible===true&&row.unsafe!==true;
   const verifying=deliveryEnabled&&occupied&&row.paid_current===true&&['pending','approved'].includes(row.review)&&row.unsafe!==true&&Boolean(row.product_name);
   if(published){
    const token=permit();await c.query("INSERT INTO sponsor_permits(token_hash,campaign_id,revision,expires_at) VALUES($1,$2,$3,now()+interval '10 minutes')",[digest(token),row.id,row.revision]);
    ads.push({position:row.position,token,productName:row.product_name,asset:`/api/sponsorship/asset?token=${encodeURIComponent(token)}`});
    states.push({position:row.position,state:'published'});
   }else if(verifying){
    states.push({position:row.position,state:'verifying',productName:row.product_name});
   }else states.push({position:row.position,state:occupied?'reserved':'free'});
  }
  return {ads,slots:states};
 });
}
export async function issueHomeSlots(pool:Pool){return homeSlots(pool);}
export async function issueHomeAds(pool:Pool){return (await homeSlots(pool)).ads;}
