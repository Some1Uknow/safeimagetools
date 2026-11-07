import test from 'node:test';
import assert from 'node:assert/strict';
import {httpWindows,parseHttpTraffic,ingestHttpTraffic} from '../../api/_lib/sponsorship/http-traffic.ts';
const now=new Date('2026-11-07T17:32:00Z');
const fixture=()=>({total:[{uniq:{uniques:100}}],days:[{dimensions:{date:'2026-11-06'},uniq:{uniques:80}},{dimensions:{date:'2026-11-05'},uniq:{uniques:70}}],countries:[{sum:{requests:940,countryMap:[{clientCountryName:'IN',requests:200},{clientCountryName:'BD',requests:190},{clientCountryName:'PK',requests:180},{clientCountryName:'CN',requests:170},{clientCountryName:'DE',requests:160},{clientCountryName:'US',requests:10},{clientCountryName:'CA',requests:9},{clientCountryName:'GB',requests:8},{clientCountryName:'AU',requests:7},{clientCountryName:'NZ',requests:6}]}}]});
test('HTTP period uniques are not a sum of daily uniques; countries use independent 24-hour requests',()=>{
 const s=parseHttpTraffic(fixture(),now);assert.equal(s.total,100);assert.equal(s.maximum,80);assert.equal(s.minimum,0);assert.equal(s.days.length,30);assert.equal(s.countries.length,5);assert.equal(s.countries[0].share,200/940);assert.equal(s.tier1.share,40/940);assert.equal(s.countries.some(c=>c.country==='US'),false);
 assert.deepEqual(httpWindows(now),{start:'2026-10-08',end:'2026-11-07',countryStart:'2026-11-06T17:00:00.000Z',countryEnd:'2026-11-07T17:00:00.000Z'});
});
test('HTTP parser rejects mismatched country totals, duplicate dates and invalid counts',()=>{
 const bad=fixture();bad.countries[0].sum.requests++;assert.throws(()=>parseHttpTraffic(bad,now),/country_total_mismatch/);
 const duplicate=fixture();duplicate.days.push(duplicate.days[0]);assert.throws(()=>parseHttpTraffic(duplicate,now));
 const negative=fixture();negative.total[0].uniq.uniques=-1;assert.throws(()=>parseHttpTraffic(negative,now));
 const empty=parseHttpTraffic({total:[],days:[],countries:[]},now);assert.equal(empty.total,0);assert.equal(empty.tier1.share,0);
});
test('HTTP plan/API failures never overwrite the saved snapshot; complete aggregates publish once',async()=>{
 let writes=0,calls=0;const pool={query:async(sql,args)=>{writes++;assert(sql.includes('sponsor_http_traffic'));assert.equal(JSON.parse(args[0]).total,100);}};
 const settings={settings:{httpRequests1dGroups:{enabled:true,maxDuration:30*86400,notOlderThan:31*86400,maxPageSize:100},httpRequests1hGroups:{enabled:true,maxDuration:86400,notOlderThan:86400,maxPageSize:100}}};
 const reply=z=>Response.json({data:{viewer:{zones:[z]}},errors:null});const env={SPONSOR_CF_ANALYTICS_TOKEN:'test'};
 const fetcher=async()=>reply(++calls===1?settings:fixture());
 await ingestHttpTraffic(pool,env,fetcher,now);assert.equal(writes,1);assert.equal(calls,2);
 await assert.rejects(()=>ingestHttpTraffic(pool,env,async()=>Response.json({errors:[{message:'permission denied'}]}),now));assert.equal(writes,1);
 await assert.rejects(()=>ingestHttpTraffic(pool,env,async()=>reply({settings:{}}),now),/plan_unavailable/);assert.equal(writes,1);
});
