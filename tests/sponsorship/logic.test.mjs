import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {parseDay,summarizeTraffic,ingestTraffic} from '../../api/_lib/sponsorship/traffic.ts';
import {destinationUrl,eligiblePath,isAutomated,isAdmin,SPONSOR_HOST,SPONSOR_SITE_TAG} from '../../api/_lib/sponsorship/policy.ts';
import {optimizeBanner,redirectChain,screen,screeningClear,publicIPv4,webRisk,scanner} from '../../api/_lib/sponsorship/moderation.ts';
import {sponsorCheckoutConfigured,sponsorProvider,validateSponsorProduct} from '../../api/_lib/sponsorship/billing.ts';
import {expectedSponsorDodoMode,isDodoProviderLink,publicSponsorshipReleaseEnabled} from '../../lib/sponsorship-policy.ts';
const group=(count=12,country='US',sampleInterval=1)=>({count,avg:{sampleInterval},dimensions:{date:'2026-11-05',countryName:country,requestHost:SPONSOR_HOST,siteTag:SPONSOR_SITE_TAG}});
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
 const png=await sharp({create:{width:300,height:300,channels:3,background:'green'}}).png().toBuffer();assert((await optimizeBanner(png,'image/png')).length>0);
 await assert.rejects(()=>optimizeBanner(png,'image/jpeg'));
 await assert.rejects(()=>optimizeBanner(Buffer.from('<svg/>'),'image/png'));
 const wrong=await sharp({create:{width:301,height:300,channels:3,background:'green'}}).png().toBuffer();await assert.rejects(()=>optimizeBanner(wrong,'image/png'));
 await assert.rejects(()=>optimizeBanner(Buffer.alloc(512*1024+1),'image/png'));
});
test('malicious and unavailable screening cannot approve',async()=>{
 const deps={chain:async()=>['https://good.com/'],risk:async()=>false,scan:async()=>{throw Error('should not scan');}};
 assert.equal((await screen('https://good.com',{},deps)).blocked,true);
 const unavailable=await screen('https://good.com',{}, {...deps,risk:async()=>{throw Error('unavailable');}});assert.equal(unavailable.ready,false);assert.equal(screeningClear(unavailable.findings),false);
 const mismatch=await screen('https://good.com',{}, {...deps,risk:async()=>true,scan:async()=>({scanId:'scan',ready:true,blocked:false,categories:[],effectiveUrl:'https://evil.com/'})});assert.equal(mismatch.blocked,true);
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
 const product={product_id:'test_product',business_id:'test_business',is_recurring:true,price:{type:'recurring_price',price:3999,currency:'USD',payment_frequency_count:1,payment_frequency_interval:'Month',subscription_period_count:3,subscription_period_interval:'Year',discount:0,discount_bps:0,purchasing_power_parity:false,tax_inclusive:false,trial_period_days:0}};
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
