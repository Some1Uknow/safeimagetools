import test from 'node:test';
import assert from 'node:assert/strict';
import { reviewCampaign } from '../../api/_lib/sponsorship/service.ts';

const actor='sponsor-admin-restore-test';
const campaignId='00000000-0000-4000-8000-000000000001';
const body={id:campaignId,revision:7,review:'pending',note:'Staging QA restoration after cancelled test billing.'};

function database({campaign={},blockers={}}={}){
 const calls=[];
 const row={id:campaignId,revision:7,review:'suspended',billing_status:'cancelled',paid_until:null,findings:{scanner:'clear',webRisk:'clear'},...campaign};
 const client={async query(sql,params=[]){
  const text=String(sql).replace(/\s+/g,' ').trim();calls.push({text,params});
  if(text.startsWith('SELECT * FROM sponsor_campaigns'))return {rows:[row]};
  if(text.startsWith('SELECT EXISTS('))return {rows:[{has_reserved_slot:false,has_open_checkout:false,has_unresolved_event:false,...blockers}]};
  return {rows:[]};
 },release(){}};
 return {pool:{async connect(){return client;}},calls};
}

test('admin can restore an inactive suspended campaign to pending without changing billing',async()=>{
 const previous=process.env.SPONSOR_ADMIN_USER_IDS;process.env.SPONSOR_ADMIN_USER_IDS=actor;
 try{
  const {pool,calls}=database();
  assert.deepEqual(await reviewCampaign(pool,actor,body),{updated:true});
  const update=calls.find(call=>call.text.startsWith('UPDATE sponsor_campaigns'));
  assert(update);
  assert.match(update.text,/findings=CASE WHEN \$2='pending' THEN '\{\}'::jsonb/);
  assert.match(update.text,/screened_at=CASE WHEN \$2='pending' THEN NULL/);
  assert.doesNotMatch(update.text,/billing_status|subscription_id|paid_until/);
  assert.deepEqual(update.params,[campaignId,'pending',actor,body.note]);
  const audit=calls.find(call=>call.text.startsWith('INSERT INTO sponsor_audit'));
  assert.deepEqual(audit.params,[actor,'pending',campaignId,7,body.note]);
 }finally{if(previous===undefined)delete process.env.SPONSOR_ADMIN_USER_IDS;else process.env.SPONSOR_ADMIN_USER_IDS=previous;}
});

test('admin restore rejects campaigns with active billing, an active paid term, a slot, or unresolved work',async t=>{
 const previous=process.env.SPONSOR_ADMIN_USER_IDS;process.env.SPONSOR_ADMIN_USER_IDS=actor;
 try{
  const cases=[
   {name:'not suspended',campaign:{review:'approved'}},
   {name:'active billing',campaign:{billing_status:'active'}},
   {name:'paid through in the future',campaign:{paid_until:new Date(Date.now()+60_000)}},
   {name:'reserved inventory',blockers:{has_reserved_slot:true}},
   {name:'open checkout',blockers:{has_open_checkout:true}},
   {name:'unresolved billing event',blockers:{has_unresolved_event:true}},
  ];
  for(const scenario of cases)await t.test(scenario.name,async()=>{
   const {pool,calls}=database(scenario);
   await assert.rejects(()=>reviewCampaign(pool,actor,body),/campaign_not_eligible/);
   assert.equal(calls.some(call=>call.text.startsWith('UPDATE sponsor_campaigns')),false);
   assert.equal(calls.some(call=>call.text.startsWith('INSERT INTO sponsor_audit')),false);
  });
 }finally{if(previous===undefined)delete process.env.SPONSOR_ADMIN_USER_IDS;else process.env.SPONSOR_ADMIN_USER_IDS=previous;}
});

test('non-admin cannot restore a campaign',async()=>{
 const previous=process.env.SPONSOR_ADMIN_USER_IDS;process.env.SPONSOR_ADMIN_USER_IDS='another-admin';
 try{
  const {pool,calls}=database();
  await assert.rejects(()=>reviewCampaign(pool,actor,body),/forbidden/);
  assert.equal(calls.length,0);
 }finally{if(previous===undefined)delete process.env.SPONSOR_ADMIN_USER_IDS;else process.env.SPONSOR_ADMIN_USER_IDS=previous;}
});
