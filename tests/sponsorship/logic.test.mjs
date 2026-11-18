import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {parseDay,summarizeTraffic,ingestTraffic} from '../../api/_lib/sponsorship/traffic.ts';
import {destinationUrl,eligiblePath,isAutomated,isAdmin,SPONSOR_HOST,SPONSOR_SITE_TAG} from '../../api/_lib/sponsorship/policy.ts';
import {optimizeBanner,redirectChain,screen,screeningClear,screeningSummary,publicIPv4,webRisk,scanner} from '../../api/_lib/sponsorship/moderation.ts';
import {sponsorCheckoutConfigured,sponsorProvider,validateSponsorProduct} from '../../api/_lib/sponsorship/billing.ts';
import {expectedSponsorDodoMode,isDodoProviderLink,publicSponsorshipReleaseEnabled} from '../../lib/sponsorship-policy.ts';
const group=(count=12,country='US',sampleInterval=1)=>({count,avg:{sampleInterval},dimensions:{date:'2026-11-05',countryName:country,requestHost:SPONSOR_HOST,siteTag:SPONSOR_SITE_TAG}});
const cloudflareCleanReport=(overall={},task={},page={})=>({
 task:{uuid:'scan-1',time:'2026-11-12T09:39:55.430Z',url:'https://safeimagetools.com/',method:'GET',source:'api',reportURL:'https://urlscan.io/result/scan-1/',success:true,status:'finished',visibility:'unlisted',domURL:'https://api.cloudflare.com/client/v4/accounts/account/urlscanner/v2/result/scan-1',...task},
 page:{status:'200',url:'https://safeimagetools.com/',...page},
 verdicts:{overall:{malicious:false,hasVerdicts:false,categories:[],tags:[],...overall}},
});
test('exhausted shared screening budgets prevent provider requests and publication',async()=>{
 let calls=0;const fetcher=async()=>{calls++;throw Error('must not call provider');};
 const deny=async()=>({allowed:false,retryAfterSeconds:60});
 await assert.rejects(()=>webRisk('https://good.com/',{SPONSOR_WEB_RISK_KEY:'test'},fetcher,deny),/screening_daily_limit/);
 const env={SPONSOR_CF_SCANNER_TOKEN:'test',SPONSOR_CF_ACCOUNT_ID:'test'};
 await assert.rejects(()=>scanner('https://good.com/',undefined,env,fetcher,deny),/screening_daily_limit/);
 await assert.rejects(()=>scanner('https://good.com/','existing-scan',env,fetcher,deny),/screening_daily_limit/);
 const result=await screen('https://good.com/',{}, {chain:async()=>['https://good.com/'],risk:()=>webRisk('https://good.com/',{SPONSOR_WEB_RISK_KEY:'test'},fetcher,deny),scan:async()=>{throw Error('must not scan');}});
 assert.equal(calls,0);assert.equal(result.ready,false);assert.equal(result.findings.error,'screening_daily_limit');assert.equal(screeningClear(result.findings),false);
});
test('RUM pageviews and country shares use count, never visits or HTTP or multiply sampling',()=>{
 const day=parseDay([group(12,'US',10),group(8,'IN',1),group(5,'',1)],'2026-11-05');assert.equal(day.pageviews,25);assert.equal(day.maxSampleInterval,10);assert.equal(day.countries.Unknown,5);
 const rows=Array.from({length:30},(_,i)=>({day:`2026-10-${String(i+1).padStart(2,'0')}`,pageviews:25,countries:day.countries,max_sample_interval:10}));
 const s=summarizeTraffic(rows,'2026-11-01T00:00:00Z',Date.parse('2026-11-04T00:00:00Z'));assert.equal(s.total,750);assert.equal(s.countries[0].share,12/25);assert.equal(s.stale,true);assert.equal(s.ageSeconds,259200);assert.equal(s.sampled,true);
 assert.equal(summarizeTraffic([],null).available,false);
 for(const g of [{...group(),count:-1},{...group(),count:NaN},{...group(),dimensions:{...group().dimensions,requestHost:'staging.safeimagetools.com'}},{...group(),avg:{sampleInterval:0}}])assert.throws(()=>parseDay([g],'2026-11-05'));
 assert.throws(()=>parseDay(Array.from({length:1000},()=>group()),'2026-11-05'));
});
test('failed ingestion never starts a snapshot publication transaction',async()=>{
 let writes=0,calls=0;const pool={connect(){writes++;throw Error('unexpected');}};
 const fetcher=async(_url,init)=>{calls++;const request=JSON.parse(init.body);assert(!request.query.includes('httpRequests'));if(calls===1)return Response.json({data:{viewer:{accounts:[{settings:{rumPageloadEventsAdaptiveGroups:{enabled:true,maxDuration:86400,notOlderThan:31*86400,maxPageSize:1000}}}]}},errors:null});return Response.json({errors:[{message:'quota'}]});};
 await assert.rejects(()=>ingestTraffic(pool,{SPONSOR_CF_ANALYTICS_TOKEN:'test',SPONSOR_CF_ACCOUNT_ID:'test'},fetcher));assert.equal(writes,0);assert.equal(calls,2);
});
test('destination protocol, redirect and DNS rules reject unsafe inputs',async()=>{
 for(const url of ['http://good.com','https://user:pass@good.com','https://127.0.0.1','https://[::1]','https://good.com:8443','javascript:alert(1)','https://good.com\\@evil.com','https://internal.local','https://127.0.0.1.nip.io'])assert.throws(()=>destinationUrl(url),url);
 assert.equal(destinationUrl('https://good.com/a'),'https://good.com/a');
 for(const ip of ['127.0.0.1','10.1.1.1','100.64.0.1','169.254.169.254','172.16.0.1','192.168.1.1','198.18.0.1','224.1.1.1'])assert.equal(publicIPv4(ip),false,ip);
 assert.equal(publicIPv4('93.184.216.34'),true);
 await assert.rejects(()=>redirectChain('https://good.com',async()=>({status:302,location:'http://evil.com'})));
 await assert.rejects(()=>redirectChain('https://good.com',async()=>({status:302,location:'https://good.com'})));
 assert.deepEqual(await redirectChain('https://good.com',async()=>({status:200})),['https://good.com/']);
});
test('banner bytes, dimensions, formats and decode are enforced',async()=>{
 const png=await sharp({create:{width:300,height:300,channels:3,background:'green'}}).png().toBuffer();
 const optimizedPng=await optimizeBanner(png,'image/png'),pngMetadata=await sharp(optimizedPng).metadata();assert.equal(pngMetadata.format,'png');assert.equal(pngMetadata.width,300);assert.equal(pngMetadata.height,300);
 const jpeg=await sharp({create:{width:300,height:300,channels:3,background:'green'}}).jpeg().toBuffer();
 const optimizedJpeg=await optimizeBanner(jpeg,'image/jpeg'),jpegMetadata=await sharp(optimizedJpeg).metadata();assert.equal(jpegMetadata.format,'png');assert.equal(jpegMetadata.width,300);assert.equal(jpegMetadata.height,300);
 await assert.rejects(()=>optimizeBanner(png,'image/jpeg'));
 await assert.rejects(()=>optimizeBanner(Buffer.from('<svg/>'),'image/png'),/invalid_banner/);
 const wrong=await sharp({create:{width:301,height:300,channels:3,background:'green'}}).png().toBuffer();await assert.rejects(()=>optimizeBanner(wrong,'image/png'));
 await assert.rejects(()=>optimizeBanner(Buffer.alloc(512*1024+1),'image/png'));
});
test('Cloudflare URL Scanner v2 accepts explicit clean reports and fails closed on malformed evidence',async()=>{
 const env={SPONSOR_CF_SCANNER_TOKEN:'test',SPONSOR_CF_ACCOUNT_ID:'account'},allow=async()=>({allowed:true});
 const root='https://api.cloudflare.com/client/v4/accounts/account/urlscanner/v2';
 const submit=await scanner('https://safeimagetools.com/',undefined,env,async(url,init)=>{assert.equal(url,`${root}/scan`);assert.equal(init.method,'POST');assert.deepEqual(JSON.parse(init.body),{url:'https://safeimagetools.com/',visibility:'Unlisted'});return Response.json({uuid:'scan-1',url:'https://safeimagetools.com/',visibility:'Unlisted'});},allow);
 assert.deepEqual(submit,{scanId:'scan-1',ready:false,blocked:false,categories:[],effectiveUrl:null,submitted:true});
 const pending=await scanner('https://safeimagetools.com/','scan-1',env,async(url,init)=>{assert.equal(url,`${root}/result/scan-1`);assert.equal(init.method,'GET');return new Response('',{status:404});},allow);
 assert.equal(pending.ready,false);assert.equal(pending.pending,true);assert.equal(pending.scanId,'scan-1');
 const clear=await scanner('https://safeimagetools.com/','scan-1',env,async()=>Response.json(cloudflareCleanReport()),allow);
 assert.equal(clear.ready,true);assert.equal(clear.blocked,false);assert.equal(clear.effectiveUrl,'https://safeimagetools.com/','page.url is authoritative; task.domURL is a Cloudflare API URL');
 const blocked=await scanner('https://safeimagetools.com/','scan-1',env,async()=>Response.json(cloudflareCleanReport({malicious:true,categories:[{name:'Malware'}]})),allow);
 assert.equal(blocked.ready,true);assert.equal(blocked.blocked,true);assert.deepEqual(blocked.categories,['Malware']);
 const phishing=await scanner('https://safeimagetools.com/','scan-1',env,async()=>Response.json(cloudflareCleanReport({phishing:['detected']})),allow);
 assert.equal(phishing.ready,true);assert.equal(phishing.blocked,true);
 const prohibited=await scanner('https://safeimagetools.com/','scan-1',env,async()=>Response.json(cloudflareCleanReport({categories:['Phishing']})),allow);
 assert.equal(prohibited.ready,true);assert.equal(prohibited.blocked,true);
 for(const status of ['qUeUeD','RUNNING']){
  const unfinished=await scanner('https://safeimagetools.com/','scan-1',env,async()=>Response.json(cloudflareCleanReport({}, {status,success:false})),allow);
  assert.equal(unfinished.pending,true,status);assert.equal(unfinished.inconclusive,undefined,status);
 }
 await assert.rejects(()=>scanner('https://safeimagetools.com/','scan-1',env,async()=>Response.json(cloudflareCleanReport({}, {status:'fAiLeD',success:false})),allow),/scanner_incomplete/);
 await assert.rejects(()=>scanner('https://safeimagetools.com/','scan-1',env,async()=>Response.json(cloudflareCleanReport({}, {success:false})),allow),/scanner_incomplete/);
 const missingMalicious=cloudflareCleanReport();delete missingMalicious.verdicts.overall.malicious;
 const missingCategories=cloudflareCleanReport();delete missingCategories.verdicts.overall.categories;
 for(const malformed of [missingMalicious,missingCategories,cloudflareCleanReport({malicious:'false'}),cloudflareCleanReport({categories:[{name:null}]}),cloudflareCleanReport({}, {}, {url:'javascript:alert(1)'}),cloudflareCleanReport({}, {}, {url:undefined})]){
  await assert.rejects(()=>scanner('https://safeimagetools.com/','scan-1',env,async()=>Response.json(malformed),allow),/scanner_incomplete/);
 }
 await assert.rejects(()=>scanner('https://safeimagetools.com/',undefined,env,async()=>new Response('',{status:401}),allow),/scanner_auth/);
 await assert.rejects(()=>scanner('https://safeimagetools.com/',undefined,env,async()=>Response.json({}),allow),/scanner_invalid/);
});
test('screening submits one scan, polls the persisted id, and approves only a matching completed verdict',async()=>{
 const calls=[];let riskCalls=0,chainCalls=0;
 const deps={chain:async()=>{chainCalls++;return ['https://good.com/'];},risk:async()=>{riskCalls++;return true;},scan:async(_url,scanId)=>{calls.push(scanId);if(!scanId)return {scanId:'scan-1',ready:false,blocked:false,categories:[],effectiveUrl:null,submitted:true};if(calls.length===2)return {scanId:'scan-1',ready:false,blocked:false,categories:[],effectiveUrl:null,pending:true};return {scanId:'scan-1',ready:true,blocked:false,categories:[],effectiveUrl:'https://good.com/'};}};
 const submitted=await screen('https://good.com/',{},deps);
 assert.equal(submitted.ready,false);assert.equal(submitted.findings.urlSecurity,'pending');assert.equal(submitted.findings.scanId,'scan-1');assert.equal(submitted.findings.scanner,'pending');assert(submitted.findings.nextAttemptAt);assert.equal(screeningClear(submitted.findings),false);
 const pending=await screen('https://good.com/',submitted.findings,deps);
 assert.equal(pending.ready,false);assert.equal(pending.findings.urlSecurity,'pending');assert.equal(pending.findings.attempts,1);assert.deepEqual(calls,[undefined,'scan-1']);
 const cleared=await screen('https://good.com/',pending.findings,deps);
 assert.equal(cleared.ready,true);assert.equal(cleared.findings.urlSecurity,'clear');assert.equal(cleared.findings.lastCheckedAt,cleared.findings.attemptedAt);assert.equal(cleared.findings.attempts,0);assert.equal(screeningClear(cleared.findings),true);assert.deepEqual(calls,[undefined,'scan-1','scan-1']);assert.equal(riskCalls,2,'Web Risk is refreshed before a reused scan can become clear');assert.equal(chainCalls,2,'the redirect chain is revalidated when the scanner completes');
});
test('the real completed hasVerdicts=false report clears once through the saved scan ID',async()=>{
 const env={SPONSOR_CF_SCANNER_TOKEN:'test',SPONSOR_CF_ACCOUNT_ID:'account'},allow=async()=>({allowed:true}),calls=[];let riskCalls=0,chainCalls=0;
 const fetcher=async(endpoint,init)=>{
  calls.push({method:init.method,path:new URL(endpoint).pathname});
  return init.method==='POST'?Response.json({uuid:'scan-1'}):Response.json(cloudflareCleanReport());
 };
 const deps={chain:async()=>{chainCalls++;return ['https://safeimagetools.com/'];},risk:async()=>{riskCalls++;return true;},scan:(url,id)=>scanner(url,id,env,fetcher,allow)};
 const submitted=await screen('https://safeimagetools.com/',{},deps);
 const cleared=await screen('https://safeimagetools.com/',submitted.findings,deps);
 assert.equal(cleared.ready,true);assert.equal(cleared.findings.scanner,'clear');assert.equal(cleared.findings.urlSecurity,'clear');
 assert.equal(cleared.findings.error,undefined);assert.equal(cleared.findings.nextAttemptAt,undefined);assert.equal(screeningClear(cleared.findings),true);
 assert.deepEqual(calls,[{method:'POST',path:'/client/v4/accounts/account/urlscanner/v2/scan'},{method:'GET',path:'/client/v4/accounts/account/urlscanner/v2/result/scan-1'}]);
 assert.equal(riskCalls,2);assert.equal(chainCalls,2);
});
test('Cloudflare page.url must match the independently resolved redirect chain',async()=>{
 const env={SPONSOR_CF_SCANNER_TOKEN:'test',SPONSOR_CF_ACCOUNT_ID:'account'},allow=async()=>({allowed:true});
 const prior={screenedUrl:'https://safeimagetools.com/',chain:['https://safeimagetools.com/'],webRisk:'clear',scanner:'pending',urlSecurity:'pending',scanId:'scan-1',scanSubmittedAt:new Date().toISOString(),attempts:1};
 const report=cloudflareCleanReport({}, {}, {url:'https://other.com/'});
 const result=await screen('https://safeimagetools.com/',prior,{chain:async()=>['https://safeimagetools.com/'],risk:async()=>true,scan:(url,id)=>scanner(url,id,env,async()=>Response.json(report),allow)});
 assert.equal(result.ready,false);assert.equal(result.blocked,false);assert.equal(result.findings.error,'scanner_destination_mismatch');
 assert.equal(result.findings.urlSecurity,'error');assert.equal(result.findings.scanAbandonedAt,result.findings.attemptedAt);assert.equal(screeningClear(result.findings),false);
});
test('a reused scan cannot clear sponsorship screening when current Web Risk is blocked',async()=>{
 const prior={screenedUrl:'https://good.com/',chain:['https://good.com/'],webRisk:'clear',scanner:'pending',urlSecurity:'pending',scanId:'scan-1',scanSubmittedAt:new Date().toISOString(),attempts:1};
 const result=await screen('https://good.com/',prior,{chain:async()=>['https://good.com/'],risk:async()=>false,scan:async()=>({scanId:'scan-1',ready:true,blocked:false,categories:[],effectiveUrl:'https://good.com/'})});
 assert.equal(result.ready,false);assert.equal(result.blocked,true);assert.equal(result.findings.webRisk,'blocked');assert.equal(result.findings.urlSecurity,'blocked');assert.equal(result.findings.scanner,'clear');assert.equal(screeningClear(result.findings),false);
});
test('screening failures fail closed, are classified safely, and preserve the previous scan for polling',async()=>{
 const prior={screenedUrl:'https://good.com/',chain:['https://good.com/'],webRisk:'clear',scanner:'pending',scanId:'scan-1',scanSubmittedAt:new Date().toISOString(),attempts:1};
 const unavailable=await screen('https://good.com/',prior,{chain:async()=>['https://good.com/'],risk:async()=>{throw Error('provider details must not leak');},scan:async()=>{throw Error('must not scan');}});
 assert.equal(unavailable.ready,false);assert.equal(unavailable.blocked,false);assert.equal(unavailable.findings.urlSecurity,'error');assert.equal(unavailable.findings.error,'screening_unavailable');assert.equal(unavailable.findings.scanId,'scan-1');assert.equal(unavailable.findings.scanner,'error');assert(unavailable.findings.nextAttemptAt);assert.equal(screeningClear(unavailable.findings),false);
 const mismatch=await screen('https://good.com/',prior,{chain:async()=>['https://good.com/'],risk:async()=>true,scan:async()=>({scanId:'scan-1',ready:true,blocked:false,categories:[],effectiveUrl:'https://evil.com/'})});
 assert.equal(mismatch.ready,false);assert.equal(mismatch.blocked,false);assert.equal(mismatch.findings.error,'scanner_destination_mismatch');assert.equal(mismatch.findings.urlSecurity,'error');assert.equal(mismatch.findings.scanAbandonedAt,mismatch.findings.attemptedAt);assert.equal(screeningClear(mismatch.findings),false);
 let calls=0;
 const fresh=await screen('https://good.com/',mismatch.findings,{chain:async()=>['https://good.com/'],risk:async()=>true,scan:async(_url,scanId)=>{calls++;assert.equal(scanId,undefined);return {scanId:'scan-2',ready:false,blocked:false,categories:[],effectiveUrl:null,submitted:true};}});
 assert.equal(calls,1);assert.equal(fresh.findings.scanId,'scan-2');assert.equal(fresh.findings.attempts,mismatch.findings.attempts);assert.equal(fresh.findings.scanAbandonedAt,undefined);
});
test('a timed-out still-processing scan gets one bounded result-only poll before a fresh submission',async()=>{
 const prior={screenedUrl:'https://good.com/',chain:['https://good.com/'],webRisk:'clear',scanner:'pending',scanId:'scan-old',scanSubmittedAt:new Date(Date.now()-16*60*1000).toISOString(),attempts:2};
 const timedOut=await screen('https://good.com/',prior,{chain:async()=>['https://good.com/'],risk:async()=>true,scan:async()=>({scanId:'scan-old',ready:false,blocked:false,categories:[],effectiveUrl:null,pending:true})});
 assert.equal(timedOut.ready,false);assert.equal(timedOut.findings.error,'scanner_timeout');assert.equal(timedOut.findings.scanner,'error');assert.equal(timedOut.findings.scanAbandonedAt,timedOut.findings.attemptedAt);assert.equal(timedOut.findings.attempts,3);assert.equal(screeningClear(timedOut.findings),false);
 const calls=[];const deps={chain:async()=>['https://good.com/'],risk:async()=>true,scan:async(_url,scanId)=>{calls.push(scanId);return scanId?{scanId,ready:false,blocked:false,categories:[],effectiveUrl:null,pending:true}:{scanId:'scan-new',ready:false,blocked:false,categories:[],effectiveUrl:null,submitted:true};}};
 const recovered=await screen('https://good.com/',timedOut.findings,deps);
 assert.equal(recovered.findings.scanId,'scan-old');assert.equal(recovered.findings.error,'scanner_timeout');assert.equal(recovered.findings.scanTimeoutRechecks,1);assert.equal(recovered.findings.scanAbandonedAt,recovered.findings.attemptedAt);assert.equal(Date.parse(recovered.findings.nextAttemptAt)-Date.parse(recovered.findings.attemptedAt),60*60*1000);
 const fresh=await screen('https://good.com/',recovered.findings,deps);
 assert.equal(fresh.findings.scanId,'scan-new');assert.deepEqual(calls,['scan-old',undefined]);assert.equal(fresh.findings.attempts,4);
});
test('a saved completed-clean scan from the old inconclusive parser is reused without a new submission',async()=>{
 const env={SPONSOR_CF_SCANNER_TOKEN:'test',SPONSOR_CF_ACCOUNT_ID:'account'},allow=async()=>({allowed:true}),calls=[];
 const report=cloudflareCleanReport();report.task.uuid='scan-old';report.task.reportURL='https://urlscan.io/result/scan-old/';report.task.domURL='https://api.cloudflare.com/client/v4/accounts/account/urlscanner/v2/result/scan-old';
 const fetcher=async(endpoint,init)=>{calls.push({method:init.method,path:new URL(endpoint).pathname});assert.equal(init.method,'GET','the recovered scan must use a result-only request');return Response.json(report);};
 const prior={screenedUrl:'https://safeimagetools.com/',chain:['https://safeimagetools.com/'],webRisk:'clear',scanner:'error',urlSecurity:'error',error:'scanner_inconclusive',scanId:'scan-old',scanSubmittedAt:'2026-11-12T11:39:30.761Z',scanAbandonedAt:'2026-11-12T11:45:13.977Z',scanInconclusiveAt:'2026-11-12T11:41:13.979Z',scanInconclusiveRechecks:2,nextAttemptAt:'2026-11-12T12:45:13.977Z',attempts:3};
 const deps={chain:async()=>['https://safeimagetools.com/'],risk:async()=>true,scan:(url,id)=>scanner(url,id,env,fetcher,allow)};
 const result=await screen('https://safeimagetools.com/',prior,deps);
 assert.equal(result.ready,true);assert.equal(result.findings.scanId,'scan-old');assert.equal(result.findings.scanner,'clear');assert.equal(result.findings.urlSecurity,'clear');
 assert.equal(result.findings.error,undefined);assert.equal(result.findings.scanAbandonedAt,undefined);assert.equal(result.findings.nextAttemptAt,undefined);assert.equal(screeningClear(result.findings),true);
 assert.deepEqual(calls,[{method:'GET',path:'/client/v4/accounts/account/urlscanner/v2/result/scan-old'}]);
});
test('an abandoned inconclusive scan gets one bounded legacy recovery poll after its standard rechecks',async()=>{
 const prior={screenedUrl:'https://good.com/',chain:['https://good.com/'],webRisk:'clear',scanner:'pending',urlSecurity:'pending',scanId:'scan-old',scanSubmittedAt:new Date(Date.now()-16*60*1000).toISOString(),attempts:2};
 const calls=[];const deps={chain:async()=>['https://good.com/'],risk:async()=>true,scan:async(_url,scanId)=>{calls.push(scanId);return scanId?{scanId,ready:false,blocked:false,categories:[],effectiveUrl:null,inconclusive:true}:{scanId:'scan-new',ready:false,blocked:false,categories:[],effectiveUrl:null,submitted:true};}};
 let result=await screen('https://good.com/',prior,deps);
 assert.equal(result.findings.scanner,'error');assert.equal(result.findings.urlSecurity,'error');assert.equal(result.findings.error,'scanner_inconclusive');assert.equal(result.findings.scanId,'scan-old');assert.equal(result.findings.scanAbandonedAt,undefined);assert.equal(screeningClear(result.findings),false);
 result=await screen('https://good.com/',result.findings,deps);
 assert.equal(result.findings.scanId,'scan-old');assert.equal(result.findings.scanInconclusiveRechecks,1);assert.equal(result.findings.scanAbandonedAt,undefined);
 result=await screen('https://good.com/',result.findings,deps);
 assert.equal(result.findings.scanId,'scan-old');assert.equal(result.findings.scanInconclusiveRechecks,2);assert.equal(result.findings.scanAbandonedAt,result.findings.attemptedAt);assert.equal(result.findings.error,'scanner_inconclusive');
 assert.equal(Date.parse(result.findings.nextAttemptAt)-Date.parse(result.findings.attemptedAt),60*60*1000,'fresh submission waits on the existing one-hour timeout backoff');
 result=await screen('https://good.com/',result.findings,deps);
 assert.equal(result.findings.scanId,'scan-old');assert.equal(result.findings.scanInconclusiveRechecks,3);assert.equal(result.findings.scanTimeoutRechecks,1);assert.equal(result.findings.scanAbandonedAt,result.findings.attemptedAt);
 result=await screen('https://good.com/',result.findings,deps);
 assert.equal(result.findings.scanId,'scan-new');assert.equal(result.findings.scanAbandonedAt,undefined);assert.deepEqual(calls,['scan-old','scan-old','scan-old','scan-old',undefined]);assert.equal(screeningClear(result.findings),false);
});
test('a provider-declared failed scan is terminal and the next eligible attempt uses a new scan',async()=>{
 const prior={screenedUrl:'https://good.com/',chain:['https://good.com/'],webRisk:'clear',scanner:'pending',urlSecurity:'pending',scanId:'scan-failed',scanSubmittedAt:new Date().toISOString(),attempts:1};
 const failed=await screen('https://good.com/',prior,{chain:async()=>['https://good.com/'],risk:async()=>true,scan:async()=>{throw Error('scanner_incomplete');}});
 assert.equal(failed.findings.scanId,'scan-failed');assert.equal(failed.findings.error,'scanner_incomplete');assert.equal(failed.findings.scanAbandonedAt,failed.findings.attemptedAt);assert.equal(screeningClear(failed.findings),false);
 const fresh=await screen('https://good.com/',failed.findings,{chain:async()=>['https://good.com/'],risk:async()=>true,scan:async(_url,scanId)=>{assert.equal(scanId,undefined);return{scanId:'scan-retry',ready:false,blocked:false,categories:[],effectiveUrl:null,submitted:true};}});
 assert.equal(fresh.findings.scanId,'scan-retry');assert.equal(fresh.findings.scanAbandonedAt,undefined);
});
test('an exhausted result quota retains the existing scan and backs off without submitting again',async()=>{
 const env={SPONSOR_CF_SCANNER_TOKEN:'test',SPONSOR_CF_ACCOUNT_ID:'account'},deny=async()=>({allowed:false,retryAfterSeconds:60});let providerCalls=0;
 const prior={screenedUrl:'https://good.com/',chain:['https://good.com/'],webRisk:'clear',scanner:'error',urlSecurity:'error',error:'scanner_inconclusive',scanId:'scan-keep',scanInconclusiveAt:new Date().toISOString(),scanInconclusiveRechecks:0,attempts:1};
 const result=await screen('https://good.com/',prior,{chain:async()=>['https://good.com/'],risk:async()=>true,scan:(url,id)=>scanner(url,id,env,async()=>{providerCalls++;throw Error('must not call provider');},deny)});
 assert.equal(providerCalls,0);assert.equal(result.findings.scanId,'scan-keep');assert.equal(result.findings.scanAbandonedAt,undefined);assert.equal(result.findings.error,'screening_daily_limit');assert(result.findings.nextAttemptAt);assert.equal(screeningClear(result.findings),false);
});
test('confirmed malicious verdicts block, while a provider failure never becomes a creative rejection',async()=>{
 const deps={chain:async()=>['https://good.com/'],risk:async()=>false,scan:async()=>{throw Error('must not scan');}};
 const blocked=await screen('https://good.com/',{},deps);
 assert.equal(blocked.blocked,true);assert.equal(blocked.ready,false);assert.equal(blocked.findings.urlSecurity,'blocked');assert.equal(blocked.findings.webRisk,'blocked');assert.equal(blocked.findings.error,undefined);assert(blocked.findings.lastCheckedAt);assert.equal(screeningClear(blocked.findings),false);
 const unavailable=await screen('https://good.com/',{}, {...deps,risk:async()=>{throw Error('unavailable');}});
 assert.equal(unavailable.blocked,false);assert.equal(unavailable.ready,false);assert.equal(unavailable.findings.urlSecurity,'error');assert.equal(screeningClear(unavailable.findings),false);
 const summary=screeningSummary({urlSecurity:'error',error:'scanner_auth',attemptedAt:'2026-11-11T00:00:00.000Z',nextAttemptAt:'2026-11-11T00:15:00.000Z',attempts:2,scanId:'private',chain:['https://good.com/']});
 assert.deepEqual(summary,{urlSecurity:'error',error:'scanner_auth',attemptedAt:'2026-11-11T00:00:00.000Z',lastCheckedAt:null,nextAttemptAt:'2026-11-11T00:15:00.000Z',attempts:2});
 assert.deepEqual(screeningSummary({}),{urlSecurity:'pending',error:null,attemptedAt:null,lastCheckedAt:null,nextAttemptAt:null,attempts:0});
});
test('placement, bots, admin and live-payment guards',()=>{
 assert(eligiblePath('/guides/how-to-resize-an-image'));
 for(const p of ['/resize-image','/billing/success','/fr/guides/test','/guides','/account'])assert.equal(eligiblePath(p),false);
 assert(isAutomated({'user-agent':'Googlebot'}));assert(isAutomated({'user-agent':'Mozilla',purpose:'prefetch'}));assert.equal(isAutomated({'user-agent':'Mozilla'}),false);
 assert.equal(isAdmin('u',{SPONSOR_ADMIN_USER_IDS:'other'}),false);assert.equal(isAdmin('u',{SPONSOR_ADMIN_USER_IDS:'u'}),true);
 assert.throws(()=>sponsorProvider({PREMIUM_DEPLOYMENT_ENVIRONMENT:'staging',DODO_PAYMENTS_ENVIRONMENT:'live_mode'}),/sponsor_payment_environment_mismatch/);
 assert.throws(()=>sponsorProvider({PREMIUM_DEPLOYMENT_ENVIRONMENT:'production',DODO_PAYMENTS_ENVIRONMENT:'test_mode'}),/sponsor_payment_environment_mismatch/);
 assert.throws(()=>sponsorProvider({PREMIUM_DEPLOYMENT_ENVIRONMENT:'preview',DODO_PAYMENTS_ENVIRONMENT:'test_mode'}),/sponsor_payment_environment_mismatch/);
 const env={SPONSOR_DODO_PRODUCT_ID:'test_product',DODO_BUSINESS_ID:'test_business'};
 const product={product_id:'test_product',business_id:'test_business',is_recurring:true,price:{type:'recurring_price',price:2900,currency:'USD',payment_frequency_count:1,payment_frequency_interval:'Month',subscription_period_count:3,subscription_period_interval:'Year',discount:0,discount_bps:0,purchasing_power_parity:false,tax_inclusive:false,trial_period_days:0}};
 validateSponsorProduct(product,env);
 for(const price of [{price:3900},{subscription_period_count:1},{subscription_period_interval:'Month'},{discount_bps:100},{purchasing_power_parity:true},{tax_inclusive:true},{trial_period_days:7}])assert.throws(()=>validateSponsorProduct({...product,price:{...product.price,...price}},env));
});
test('sponsorship billing mode and hosted checkout links are bound to deployment environment',()=>{
 assert.equal(expectedSponsorDodoMode('staging'),'test_mode');
 assert.equal(expectedSponsorDodoMode('production'),'live_mode');
 assert.equal(expectedSponsorDodoMode('preview'),null);
 const configured={PREMIUM_DEPLOYMENT_ENVIRONMENT:'staging',DODO_PAYMENTS_ENVIRONMENT:'test_mode',SPONSOR_CHECKOUT_ENABLED:'true',SPONSOR_DODO_PRODUCT_ID:'product',DODO_BUSINESS_ID:'business',DODO_PAYMENTS_API_KEY:'key',DODO_PAYMENTS_WEBHOOK_KEY:'webhook'};
 assert.equal(sponsorCheckoutConfigured(configured),true);
 assert.equal(sponsorCheckoutConfigured({...configured,PREMIUM_DEPLOYMENT_ENVIRONMENT:'production'}),false);
 assert.equal(sponsorCheckoutConfigured({...configured,SPONSOR_CHECKOUT_ENABLED:'false'}),false);
 assert.equal(isDodoProviderLink('https://test.checkout.dodopayments.com/session/abc','checkout','staging'),true);
 assert.equal(isDodoProviderLink('https://checkout.dodopayments.com/session/abc','checkout','production'),true);
 for(const url of ['https://test.checkout.dodopayments.com.evil.test/session/abc','https://sub.test.checkout.dodopayments.com/session/abc','http://checkout.dodopayments.com/session/abc','https://user@checkout.dodopayments.com/session/abc','https://checkout.dodopayments.com:444/session/abc']) {
  assert.equal(isDodoProviderLink(url,'checkout','production'),false,url);
 }
 assert.equal(isDodoProviderLink('https://checkout.dodopayments.com/session/abc','checkout','staging'),false);
 assert.equal(isDodoProviderLink('https://customer.dodopayments.com/portal/abc','portal','production'),true);
 assert.equal(isDodoProviderLink('https://dodopayments.com.evil.test/portal','portal','production'),false);
 assert.equal(publicSponsorshipReleaseEnabled('true'),true);
 for(const value of [undefined,'false','TRUE',true,1])assert.equal(publicSponsorshipReleaseEnabled(value),false);
});
