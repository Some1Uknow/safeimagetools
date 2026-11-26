import type { IncomingMessage, ServerResponse } from 'node:http';
import { billingJson, requireExactOrigin, requireVerifiedUser } from '../../_lib/billing-http.ts';
import { getDatabasePool } from '../../_lib/db.ts';
import { getAccessSnapshot } from '../../_lib/entitlements.ts';
import { consumeRateLimits } from '../../_lib/rate-limits.ts';
import { createImageStorage } from '../../_lib/image-storage.ts';
import { loadSponsorAsset } from '../../_lib/sponsorship/asset.ts';
import { httpTrafficSnapshot } from '../../_lib/sponsorship/http-traffic.ts';
import { trafficSnapshot } from '../../_lib/sponsorship/traffic.ts';
import { digest, inventoryLock, issueAd, issueHomeSlots, paidEligibleSql, recordEvent, transaction } from '../../_lib/sponsorship/store.ts';
import { eligiblePath, homepagePath, isAdmin, isAutomated, providerLink } from '../../_lib/sponsorship/policy.ts';
import { screeningSummary } from '../../_lib/sponsorship/moderation.ts';
import { joinWaitlist, notifyWaitlist, reviewCampaign, submitCampaign } from '../../_lib/sponsorship/service.ts';
import { sponsorCheckoutConfigured, sponsorProvider, startCheckout } from '../../_lib/sponsorship/billing.ts';
async function body(req:IncomingMessage):Promise<Record<string,unknown>>{
 const chunks:Buffer[]=[];let size=0;
 for await(const chunk of req){const b=Buffer.from(chunk);size+=b.length;if(size>720000)throw new Error('body_too_large');chunks.push(b);}
 const value=JSON.parse(Buffer.concat(chunks).toString('utf8'));
 if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('invalid_body');return value;
}
export default async function handler(req:IncomingMessage,res:ServerResponse){
 const pool=getDatabasePool(),url=new URL(req.url!,'http://localhost'),action=url.pathname.split('/').at(-1)!;
 res.setHeader('Cache-Control','private, no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Robots-Tag','noindex, nofollow');
 try{
  if(process.env.SPONSOR_RUNTIME_ENABLED!=='true')return billingJson(res,503,{error:{code:'sponsorship_unavailable',message:'Sponsorship is being prepared. Contact safeimagetools@proton.me.'}});
  if(!['GET','POST'].includes(req.method??''))return billingJson(res,405,{error:{message:'Use GET or POST.'}});
  if(req.method==='POST')requireExactOrigin(req);
  const token=url.searchParams.get('token')??'';
  if(req.method==='GET'&&action==='public'){
   const inventory=await pool.query('SELECT count(*) FILTER(WHERE campaign_id IS NULL AND position<=6)::int AS available FROM sponsor_slots');
   const settings=await pool.query('SELECT checkout_enabled FROM sponsor_settings');
   return billingJson(res,200,{traffic:await trafficSnapshot(pool),httpTraffic:await httpTrafficSnapshot(pool),available:inventory.rows[0].available,total:6,checkoutEnabled:Boolean(settings.rows[0]?.checkout_enabled&&sponsorCheckoutConfigured())});
  }
  if(req.method==='POST'&&action==='unsubscribe'){
   const b=await body(req);if(typeof b.token!=='string'||!/^[\w-]{43}$/.test(b.token))throw new Error('invalid_token');
   await pool.query('UPDATE sponsor_waitlist SET opted_in=false,updated_at=now() WHERE unsubscribe_hash=$1',[digest(b.token)]);return billingJson(res,200,{unsubscribed:true});
  }
  if(['serve','home-slots','impression','click','asset'].includes(action)){
   if(isAutomated(req.headers))return billingJson(res,200,{ad:null});
   // Server-side Premium check fails closed when auth or entitlements are unavailable.
   let user=null;try{user=await requireVerifiedUser(req);}catch(e){if(!(e instanceof Error)||!('status' in e)||e.status!==401)throw e;}
   if(user){
    const access=await getAccessSnapshot(pool,user.id);
    // A stale subscription record could have changed since its last verified provider event.
    // Keep the user out of paid placements until Premium eligibility is current.
    if(access.premiumActive||(!access.accessFresh&&access.subscriptionState!==null))return billingJson(res,200,action==='home-slots'?{ads:[],slots:[]}:{ad:null});
   }
   if(action==='home-slots'&&req.method==='POST'){
    const b=await body(req);const referer=typeof req.headers.referer==='string'?new URL(req.headers.referer):null;
    if(b.path!=='/'||!referer||referer.origin!==new URL(process.env.BETTER_AUTH_URL!).origin||!homepagePath(referer.pathname))return billingJson(res,200,{ads:[],slots:[]});
    const limited=await consumeRateLimits([{scope:'sponsor-home-global',identity:'all',limit:600,windowSeconds:60}]);
    return billingJson(res,200,limited.allowed?await issueHomeSlots(pool):{ads:[],slots:[]});
   }
   if(action==='serve'&&req.method==='POST'){
    const b=await body(req);const referer=typeof req.headers.referer==='string'?new URL(req.headers.referer):null;
    if(typeof b.path!=='string'||!eligiblePath(b.path)||!referer||referer.origin!==new URL(process.env.BETTER_AUTH_URL!).origin||referer.pathname!==b.path||b.desktop!==true)return billingJson(res,200,{ad:null});
    const limited=await consumeRateLimits([{scope:'sponsor-serve-global',identity:'all',limit:6000,windowSeconds:60}]);
    return billingJson(res,200,{ad:limited.allowed?await issueAd(pool,b.path):null});
   }
   if(action==='asset'&&req.method==='GET'&&/^[\w-]{43}$/.test(token)){
    const bytes=await loadSponsorAsset(
     async()=>{
      const r=await pool.query(`SELECT c.optimized_key FROM sponsor_permits p JOIN sponsor_campaigns c ON c.id=p.campaign_id CROSS JOIN sponsor_settings settings WHERE p.token_hash=$1 AND p.expires_at>now() AND p.revision=c.revision AND settings.delivery_enabled AND ${paidEligibleSql}`,[digest(token)]);
      return r.rows[0]?{optimizedKey:r.rows[0].optimized_key}:null;
     },
     (key,maxBytes)=>createImageStorage().get(key,maxBytes),
    );
    res.setHeader('Content-Type','image/png');res.end(bytes);return;
   }
   if(req.method==='POST'&&['impression','click'].includes(action)){
    const b=await body(req);if(typeof b.token!=='string'||!/^[\w-]{43}$/.test(b.token))throw new Error('invalid_token');
    const row=await recordEvent(pool,b.token,action as 'impression'|'click');
    return billingJson(res,200,action==='click'?{url:row?.destination??null}:{counted:Boolean(row)});
   }
   throw new Error('invalid_request');
  }
  const user=await requireVerifiedUser(req);
  if(!user.emailVerified)return billingJson(res,403,{error:{message:'Verify your email to continue.'}});
  const admin=action.startsWith('admin');
  if(admin&&!isAdmin(user.id))return billingJson(res,403,{error:{message:'Administrator access required.'}});
  if(action==='me'&&req.method==='GET'){
   const r=await pool.query(`SELECT id,revision,destination,product_name,contact_name,contact_email,review,review_note,billing_status,paid_until,cancel_at_period_end,created_at,findings FROM sponsor_campaigns WHERE user_id=$1`,[user.id]);
   const row=r.rows[0]??null;
   const campaign=row?{...row}:null;
   if(campaign)delete campaign.findings;
   const screening=row?screeningSummary(row.findings):null;
   const totals=campaign?await pool.query('SELECT coalesce(sum(impressions),0)::text AS impressions,coalesce(sum(clicks),0)::text AS clicks FROM sponsor_daily WHERE campaign_id=$1',[campaign.id]):null;
   const reservation=campaign?await pool.query('SELECT position FROM sponsor_slots WHERE campaign_id=$1',[campaign.id]):null;
   let checkoutPaymentStatus:string|null=null;
   if(campaign&&['none','pending'].includes(campaign.billing_status)){
    const attempt=await pool.query('SELECT session_id FROM sponsor_checkouts WHERE campaign_id=$1 AND id=(SELECT current_attempt_id FROM sponsor_campaigns WHERE id=$1)',[campaign.id]);
    if(attempt.rows[0]?.session_id)try{const status=await sponsorProvider().checkoutSessions.retrieve(attempt.rows[0].session_id);if(status.id===attempt.rows[0].session_id)checkoutPaymentStatus=status.payment_status??null;}catch{/* Unknown provider outcome must remain unconfirmed. */}
   }
   const waitlist=await pool.query('SELECT opted_in,notified_at FROM sponsor_waitlist WHERE user_id=$1',[user.id]);
   return billingJson(res,200,{campaign,screening,checkoutReserved:Boolean(reservation?.rowCount),checkoutPaymentStatus,metrics:totals?.rows[0]??{impressions:'0',clicks:'0'},waitlist:waitlist.rows[0]??null,email:user.email,admin:isAdmin(user.id)});
  }
  if(action==='preview'&&req.method==='GET'){
   const r=await pool.query(`SELECT optimized_key FROM sponsor_campaigns WHERE id=$1 AND (user_id=$2 OR $3)`,[url.searchParams.get('id'),user.id,isAdmin(user.id)]);
   if(!r.rows[0])throw new Error('campaign_not_found');
   res.setHeader('Content-Type','image/png');res.end(await createImageStorage().get(r.rows[0].optimized_key,512*1024));return;
  }
  if(action==='admin'&&req.method==='GET'){
   const campaigns=await pool.query(`SELECT c.id,c.user_id,u.email,c.revision,c.destination,c.product_name,c.contact_name,c.contact_email,c.review,c.findings,c.screened_at,c.review_note,c.billing_status,c.subscription_id,c.paid_until,c.cancel_at_period_end,
    (c.review='suspended' AND c.billing_status IN ('none','cancelled','expired','failed') AND (c.paid_until IS NULL OR c.paid_until<=now())
     AND NOT EXISTS(SELECT 1 FROM sponsor_slots s WHERE s.campaign_id=c.id)
     AND NOT EXISTS(SELECT 1 FROM sponsor_checkouts a WHERE a.campaign_id=c.id AND a.state IN ('creating','pending','unknown'))
     AND NOT EXISTS(SELECT 1 FROM sponsor_events e WHERE e.campaign_id=c.id AND e.state<>'done')) AS can_restore_pending
    FROM sponsor_campaigns c JOIN "user" u ON u.id=c.user_id ORDER BY c.created_at DESC LIMIT 200`);
   const settings=await pool.query('SELECT * FROM sponsor_settings');
   const waitlist=await pool.query('SELECT email,opted_in,notified_at FROM sponsor_waitlist ORDER BY created_at LIMIT 200');
   const failures=await pool.query("SELECT webhook_id,subscription_id,state,attempts,safe_error FROM sponsor_events WHERE state<>'done' ORDER BY received_at DESC LIMIT 100");
   const attempts=await pool.query("SELECT id,campaign_id,state,safe_error,created_at FROM sponsor_checkouts WHERE state IN ('unknown','creating') ORDER BY created_at DESC LIMIT 100");
   return billingJson(res,200,{campaigns:campaigns.rows,settings:settings.rows[0],waitlist:waitlist.rows,failures:failures.rows,attempts:attempts.rows,jobs:(await pool.query('SELECT * FROM sponsor_jobs')).rows});
  }
  if(req.method!=='POST')throw new Error('invalid_request');
  const limited=await consumeRateLimits([{scope:'sponsor-user',identity:user.id,limit:20,windowSeconds:3600}]);
  if(!limited.allowed)return billingJson(res,429,{error:{message:'Too many requests. Try again later.'}});
  const b=await body(req);
  if(action==='apply'){
   const settings=await pool.query('SELECT checkout_enabled FROM sponsor_settings');
   if(!sponsorCheckoutConfigured()||!settings.rows[0]?.checkout_enabled)throw new Error('checkout_disabled');
   const existing=await pool.query('SELECT c.id,c.billing_status,s.attempt_id FROM sponsor_campaigns c LEFT JOIN sponsor_slots s ON s.campaign_id=c.id WHERE c.user_id=$1',[user.id]);
   const campaign=existing.rows[0];
   if(campaign&&!['none','cancelled','expired','failed'].includes(campaign.billing_status))throw new Error('campaign_has_subscription');
   // Resume an existing reservation rather than creating a second provider session.
   if(campaign?.attempt_id)return billingJson(res,200,await startCheckout(pool,campaign.id,user));
   await submitCampaign(pool,user.id,b);
   const saved=await pool.query('SELECT id FROM sponsor_campaigns WHERE user_id=$1',[user.id]);
   return billingJson(res,200,await startCheckout(pool,saved.rows[0].id,user));
  }
  if(action==='submit')return billingJson(res,200,await submitCampaign(pool,user.id,b));
  if(action==='waitlist')return billingJson(res,200,await joinWaitlist(pool,user,b.optedIn));
  if(action==='checkout'){
   const r=await pool.query('SELECT id FROM sponsor_campaigns WHERE user_id=$1',[user.id]);
   if(!r.rows[0])throw new Error('campaign_not_found');
   return billingJson(res,200,await startCheckout(pool,r.rows[0].id,user));
  }
  if(action==='portal'||action==='cancel'){
   const r=await pool.query('SELECT customer_id,subscription_id FROM sponsor_campaigns WHERE user_id=$1',[user.id]);
   const row=r.rows[0];if(!row?.customer_id||!row.subscription_id)throw new Error('billing_not_available');
   const provider=sponsorProvider();
   if(action==='cancel'){await provider.subscriptions.update(row.subscription_id,{cancel_at_next_billing_date:true});await pool.query('UPDATE sponsor_campaigns SET cancel_at_period_end=true WHERE user_id=$1',[user.id]);return billingJson(res,200,{cancelAtPeriodEnd:true});}
   const p=await provider.customers.customerPortal.create(row.customer_id,{return_url:`${process.env.BETTER_AUTH_URL}/advertise/portal`});
   if(!providerLink(p.link,'portal'))throw new Error('portal_unavailable');return billingJson(res,200,{portalUrl:p.link});
  }
  if(action==='admin-review')return billingJson(res,200,await reviewCampaign(pool,user.id,b));
  if(action==='admin-notify')return billingJson(res,200,await notifyWaitlist(pool));
  if(action==='admin-settings')return billingJson(res,200,await transaction(pool,async c=>{
   if(typeof b.deliveryEnabled!=='boolean'||typeof b.checkoutEnabled!=='boolean')throw new Error('invalid_settings');
   await inventoryLock(c);await c.query('UPDATE sponsor_settings SET delivery_enabled=$1,checkout_enabled=$2',[b.deliveryEnabled,b.checkoutEnabled]);
   await c.query('INSERT INTO sponsor_audit(actor,action,note) VALUES($1,$2,$3)',[user.id,'settings',JSON.stringify(b)]);return {updated:true};
  }));
  return billingJson(res,404,{error:{message:'Endpoint not found.'}});
 }catch(e){
  const code=e instanceof Error?e.message:'';
  const known=['invalid_destination','invalid_banner','body_too_large','opt_in_required','review_not_ready','revision_conflict','sold_out','checkout_disabled','checkout_needs_review','checkout_in_progress','listing_details_required','invalid_listing_details','campaign_not_eligible','campaign_has_subscription','campaign_suspended','billing_not_available','invalid_review'];
  const authStatus=e&&typeof e==='object'&&'status' in e?Number(e.status):0;
  const status=[401,403].includes(authStatus)?authStatus:code==='invalid_banner'?400:known.includes(code)?409:503;
  return billingJson(res,status,{error:{code:known.includes(code)?code:'sponsorship_unavailable',message:known.includes(code)?code.replaceAll('_',' '):authStatus===401?'Sign in to continue.':'Sponsorship is temporarily unavailable. Please try again later.'}});
 }
}
