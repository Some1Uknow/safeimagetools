import { randomUUID, createHmac } from 'node:crypto';
import type { Pool } from 'pg';
import { createImageStorage, ImageStorageError } from '../image-storage.ts';
import { sendAuthEmail } from '../email.ts';
import { digest, inventoryLock, transaction } from './store.ts';
import { destinationUrl, isAdmin } from './policy.ts';
import { optimizeBanner, screen, screeningClear } from './moderation.ts';
function optionalListingText(value:unknown,max:number){
 if(value===undefined||value===null||value==='')return undefined;
 if(typeof value!=='string')return null;
 const text=value.trim().replace(/\s+/g,' ');
 return text&&text.length<=max?text:null;
}
function optionalListingEmail(value:unknown){
 if(value===undefined||value===null||value==='')return undefined;
 if(typeof value!=='string')return null;
 const text=value.trim().toLowerCase();
 return /^[^\s@]{1,64}@[^\s@.]+(\.[^\s@.]+)+$/.test(text)&&text.length<=254?text:null;
}
export async function submitCampaign(pool:Pool,userId:string,body:Record<string,unknown>){
 let stage='destination_validation';
 try{
  const url=destinationUrl(body.destination);
  stage='listing_validation';
  const productName=optionalListingText(body.productName,80),contactName=optionalListingText(body.contactName,100),contactEmail=optionalListingEmail(body.contactEmail);
  if(productName===null||contactName===null||contactEmail===null)throw new Error('invalid_listing_details');
  stage='campaign_snapshot';
  const snapshot=(await pool.query('SELECT id,revision,product_name FROM sponsor_campaigns WHERE user_id=$1',[userId])).rows[0]??null;
  const listingProduct=productName??snapshot?.product_name??null;
  if(!snapshot&&(productName===undefined||contactName===undefined||contactEmail===undefined))throw new Error('listing_details_required');
  const id=randomUUID();
  let original:string|null=null,asset:string|null=null;
  if(body.banner!==undefined){
   stage='banner_validation';
   if(typeof body.banner!=='string'||body.banner.length>700000||!/^([A-Za-z0-9+/]{4})*([A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(body.banner))throw new Error('invalid_banner');
   const bytes=Buffer.from(body.banner,'base64');
   stage='image_optimization';
   const optimized=await optimizeBanner(bytes,body.mime);
   const storage=createImageStorage(),version=randomUUID();
   original=`sponsors/private/${userId}/${version}/original`;asset=`sponsors/approved/${userId}/${version}/banner.png`;
   stage='storage_put_original';
   await storage.put(original,bytes,String(body.mime));
   stage='storage_put_optimized';
   await storage.put(asset,optimized,'image/png');
  }
  stage='database_transaction';
  return await transaction(pool,async c=>{
   await inventoryLock(c);
   const existing=await c.query('SELECT * FROM sponsor_campaigns WHERE user_id=$1 FOR UPDATE',[userId]);
   const row=existing.rows[0];
   if((row?.id??null)!==(snapshot?.id??null)||(row&&Number(row.revision)!==Number(snapshot.revision)))throw new Error('revision_conflict');
   if(row?.review==='suspended')throw new Error('campaign_suspended');
   if(row){const checkout=await c.query("SELECT state FROM sponsor_checkouts WHERE id=$1 AND state IN ('creating','pending','unknown')",[row.current_attempt_id]);if(checkout.rowCount)throw new Error('checkout_in_progress');}
   if(!asset&&!row)throw new Error('invalid_banner');
   const originalKey=original??row.original_key,optimizedKey=asset??row.optimized_key;
   const listingContactName=contactName??row?.contact_name??null,listingContactEmail=contactEmail??row?.contact_email??null;
   const creativeChanged=!row||Boolean(original)||(productName!==undefined&&productName!==row.product_name);
   const destinationChanged=!row||url!==row.destination;
   const screeningReset=destinationChanged||creativeChanged;
   await c.query(`INSERT INTO sponsor_campaigns(id,user_id,destination,product_name,contact_name,contact_email,original_key,optimized_key,findings) VALUES($1,$2,$3,$4,$5,$6,$7,$8,'{}'::jsonb)
   ON CONFLICT(user_id) DO UPDATE SET destination=excluded.destination,product_name=excluded.product_name,contact_name=excluded.contact_name,contact_email=excluded.contact_email,original_key=excluded.original_key,optimized_key=excluded.optimized_key,
    revision=CASE WHEN $9 THEN sponsor_campaigns.revision+1 ELSE sponsor_campaigns.revision END,
    review=CASE WHEN sponsor_campaigns.review='rejected' AND sponsor_campaigns.reviewed_by IS NOT NULL THEN 'rejected' WHEN $9 THEN 'pending' ELSE sponsor_campaigns.review END,
    findings=CASE WHEN $10 THEN '{}'::jsonb ELSE sponsor_campaigns.findings END,
    screened_at=CASE WHEN $10 THEN NULL ELSE sponsor_campaigns.screened_at END,
    reviewed_by=CASE WHEN $9 AND NOT (sponsor_campaigns.review='rejected' AND sponsor_campaigns.reviewed_by IS NOT NULL) THEN NULL ELSE sponsor_campaigns.reviewed_by END,
    review_note=CASE WHEN $9 AND NOT (sponsor_campaigns.review='rejected' AND sponsor_campaigns.reviewed_by IS NOT NULL) THEN NULL ELSE sponsor_campaigns.review_note END,
    updated_at=now()`,[id,userId,url,listingProduct,listingContactName,listingContactEmail,originalKey,optimizedKey,creativeChanged,screeningReset]);
   return {submitted:true};
  });
 }catch(error){
  console.error('[sponsorship-submit]',{stage,reason:safeSubmissionFailure(error)});
  throw error;
 }
}

function safeSubmissionFailure(error:unknown):string{
 if(error instanceof ImageStorageError)return error.storageFailureKind;
 if(error instanceof Error&&['invalid_destination','invalid_banner','invalid_listing_details','listing_details_required','revision_conflict','campaign_suspended','checkout_in_progress'].includes(error.message))return error.message;
 const code=error&&typeof error==='object'&&'code' in error?(error as {code?:unknown}).code:null;
 return typeof code==='string'&&/^[0-9A-Z]{5}$/.test(code)?`database_${code}`:'internal_error';
}

export async function moderatePending(pool:Pool,screening=screen){
 const rows=await pool.query(`SELECT id,revision,destination,review,findings,screened_at FROM sponsor_campaigns
  WHERE review IN ('pending','approved') AND billing_status='active' AND paid_until>now()
  AND (screened_at IS NULL OR (review='approved' AND screened_at<now()-interval '23 hours') OR review='pending')
  AND (COALESCE(findings#>>'{rescreenState,nextAttemptAt}',findings->>'nextAttemptAt','')='' OR COALESCE(findings#>>'{rescreenState,nextAttemptAt}',findings->>'nextAttemptAt','')!~'^\\d{4}-\\d{2}-\\d{2}T' OR (COALESCE(findings#>>'{rescreenState,nextAttemptAt}',findings->>'nextAttemptAt'))::timestamptz<=now())
  ORDER BY screened_at NULLS FIRST,updated_at ASC LIMIT 5`);
 for(const row of rows.rows){
  const previous=row.findings&&typeof row.findings==='object'?row.findings:{};
  const evidenceFresh=Boolean(row.screened_at&&new Date(row.screened_at).getTime()>Date.now()-24*60*60*1000);
  if(row.review==='pending'&&evidenceFresh&&screeningClear(previous)&&previous.screenedUrl===row.destination){
   const approved=await pool.query(`UPDATE sponsor_campaigns SET review='approved',updated_at=now() WHERE id=$1 AND revision=$2 AND destination=$3 AND review='pending' AND billing_status='active' AND paid_until>now() RETURNING id`,[row.id,row.revision,row.destination]);
   if(approved.rowCount)await pool.query(`INSERT INTO sponsor_audit(actor,action,campaign_id,revision,note) VALUES('system:auto-publication','approved',$1,$2,$3)`,[row.id,row.revision,'Payment is active and current URL safety evidence passed.']);
   continue;
  }
  const canServeOldEvidence=row.review==='approved'&&evidenceFresh&&screeningClear(previous)&&previous.screenedUrl===row.destination;
  const screeningPrevious=previous.rescreenState??(canServeOldEvidence?{}:previous);
  let result;
  try{result=await screening(row.destination,screeningPrevious);}
  catch{
   const attemptedAt=new Date().toISOString(),nextAttemptAt=new Date(Date.now()+5*60*1000).toISOString();
   result={findings:{...screeningPrevious,urlSecurity:'error',error:'screening_unavailable',attemptedAt,nextAttemptAt},blocked:false,ready:false};
  }
  const rescreenFindings={...screeningPrevious,...result.findings};
  const clear=result.ready&&screeningClear(rescreenFindings)&&rescreenFindings.screenedUrl===row.destination&&rescreenFindings.chain?.[0]===row.destination;
  const blocked=result.blocked;
  const persistedFindings=canServeOldEvidence&&!blocked&&!clear?{...previous,rescreenState:rescreenFindings}:rescreenFindings;
  const update=await pool.query(`UPDATE sponsor_campaigns SET findings=$3::jsonb,screened_at=CASE WHEN $4 THEN now() ELSE screened_at END,
   review=CASE WHEN $5 THEN 'rejected' WHEN $6 AND billing_status='active' AND paid_until>now() THEN 'approved' ELSE review END,
   review_note=CASE WHEN $5 THEN 'Automated URL safety check failed.' ELSE review_note END,updated_at=now()
   WHERE id=$1 AND revision=$2 AND destination=$7 AND review IN ('pending','approved') RETURNING review`,[row.id,row.revision,JSON.stringify(persistedFindings),clear,blocked,clear,row.destination]);
  if(blocked&&update.rowCount)await pool.query(`INSERT INTO sponsor_audit(actor,action,campaign_id,revision,note) VALUES('system:automated-safety','rejected',$1,$2,$3)`,[row.id,row.revision,`Automated URL safety check failed: ${rescreenFindings.error??(rescreenFindings.webRisk==='blocked'?'webrisk_blocked':'scanner_blocked')}`]);
  if(update.rows[0]?.review==='approved'&&row.review==='pending')await pool.query(`INSERT INTO sponsor_audit(actor,action,campaign_id,revision,note) VALUES('system:auto-publication','approved',$1,$2,$3)`,[row.id,row.revision,'Payment is active and automated URL screening passed.']);
 }
}
export async function reviewCampaign(pool:Pool,actor:string,body:Record<string,unknown>){
 if(!isAdmin(actor))throw new Error('forbidden');
 if(!['rejected','suspended','pending'].includes(String(body.review))||typeof body.id!=='string'||!Number.isInteger(body.revision)||typeof body.note!=='string'||body.note.trim().length<5||body.note.length>1000)throw new Error('invalid_review');
 const note=body.note.trim();
 return transaction(pool,async c=>{
  await inventoryLock(c);
  const r=await c.query('SELECT * FROM sponsor_campaigns WHERE id=$1 AND revision=$2 FOR UPDATE',[body.id,body.revision]);
  const row=r.rows[0];if(!row)throw new Error('revision_conflict');
  if(body.review==='pending'){
   const inactiveBilling=['none','cancelled','expired','failed'].includes(String(row.billing_status));
   const paidThrough=row.paid_until?new Date(row.paid_until).getTime():0;
   if(row.review!=='suspended'||!inactiveBilling||(paidThrough&&paidThrough>Date.now()))throw new Error('campaign_not_eligible');
   const state=await c.query(`SELECT
    EXISTS(SELECT 1 FROM sponsor_slots WHERE campaign_id=$1) AS has_reserved_slot,
    EXISTS(SELECT 1 FROM sponsor_checkouts WHERE campaign_id=$1 AND state IN ('creating','pending','unknown')) AS has_open_checkout,
    EXISTS(SELECT 1 FROM sponsor_events WHERE campaign_id=$1 AND state<>'done') AS has_unresolved_event`,[body.id]);
   const blockers=state.rows[0];
   if(blockers?.has_reserved_slot||blockers?.has_open_checkout||blockers?.has_unresolved_event)throw new Error('campaign_not_eligible');
  }
  await c.query(`UPDATE sponsor_campaigns SET review=$2,reviewed_by=$3,review_note=$4,
   findings=CASE WHEN $2='pending' THEN '{}'::jsonb ELSE findings END,
   screened_at=CASE WHEN $2='pending' THEN NULL ELSE screened_at END,updated_at=now() WHERE id=$1`,[body.id,body.review,actor,note]);
  await c.query('INSERT INTO sponsor_audit(actor,action,campaign_id,revision,note) VALUES($1,$2,$3,$4,$5)',[actor,body.review,body.id,body.revision,note]);
  return {updated:true};
 });
}
function unsubscribeToken(userId:string){
 const secret=process.env.BETTER_AUTH_SECRET;
 if(!secret||secret.length<32)throw new Error('waitlist_not_configured');
 return createHmac('sha256',secret).update(`sponsor-waitlist-v1:${userId}`).digest('base64url');
}
export async function joinWaitlist(pool:Pool,user:{id:string;email:string},optedIn:unknown){
 if(typeof optedIn!=='boolean')throw new Error('opt_in_required');
 const token=unsubscribeToken(user.id);
 await pool.query(`INSERT INTO sponsor_waitlist(user_id,email,opted_in,unsubscribe_hash) VALUES($1,$2,$3,$4) ON CONFLICT(user_id) DO UPDATE SET email=excluded.email,opted_in=excluded.opted_in,notified_at=CASE WHEN NOT sponsor_waitlist.opted_in AND excluded.opted_in THEN NULL ELSE sponsor_waitlist.notified_at END,updated_at=now()`,[user.id,user.email.toLowerCase(),optedIn,digest(token)]);
 return {saved:true,optedIn};
}
export async function notifyWaitlist(pool:Pool){
 const slots=await pool.query('SELECT count(*)::int AS count FROM sponsor_slots WHERE campaign_id IS NULL');
 if(!slots.rows[0].count)throw new Error('sold_out');
 const rows=await pool.query('SELECT user_id,email FROM sponsor_waitlist WHERE opted_in AND notified_at IS NULL ORDER BY created_at LIMIT 10');
 let notified=0;
 for(const row of rows.rows){
  const origin=new URL(process.env.BETTER_AUTH_URL!).origin;
  const token=unsubscribeToken(row.user_id);
  await sendAuthEmail({to:row.email,subject:'A SafeImageTools sponsorship position is available',kind:'sponsorship',url:`${origin}/advertise?unsubscribe=${token}`});
  await pool.query('UPDATE sponsor_waitlist SET notified_at=now() WHERE user_id=$1 AND opted_in',[row.user_id]);notified++;
 }
 return {notified};
}
