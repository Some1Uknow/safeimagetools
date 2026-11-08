import type { Pool } from 'pg';
const ZONE = 'a9fa4cb403e5b5069c742e46af8ae4fa';
export const TIER1_COUNTRIES = ['US','CA','GB','AU','NZ'];
const DAY = 86400000;
export function httpWindows(now = new Date()) {
 const end = new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()));
 const countryEnd = new Date(Math.floor(now.getTime()/3600000)*3600000);
 return {start:new Date(+end-30*DAY).toISOString().slice(0,10),end:end.toISOString().slice(0,10),countryStart:new Date(+countryEnd-DAY).toISOString(),countryEnd:countryEnd.toISOString()};
}
function count(value:unknown):number {if(typeof value!=='number'||!Number.isSafeInteger(value)||value<0)throw Error('http_traffic_invalid');return value;}
export function parseHttpTraffic(zone:Record<string,unknown>,now = new Date()) {
 const windows=httpWindows(now);
 const totals=zone.total as Array<{uniq:{uniques:number}}>;
 const groups=zone.days as Array<{dimensions:{date:string};uniq:{uniques:number}}>;
 const countryGroups=zone.countries as Array<{sum:{requests:number;countryMap:Array<{clientCountryName:string;requests:number}>}}>;
 if(!Array.isArray(totals)||totals.length>1||!Array.isArray(groups)||groups.length>=31||!Array.isArray(countryGroups)||countryGroups.length>1)throw Error('http_traffic_invalid');
 const total=totals.length?count(totals[0].uniq?.uniques):0;
 const byDay=new Map<string,number>();
 for(const group of groups){const day=group.dimensions?.date;if(typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day)||day<windows.start||day>=windows.end||byDay.has(day))throw Error('http_traffic_invalid');byDay.set(day,count(group.uniq?.uniques));}
 const days=Array.from({length:30},(_,i)=>{const day=new Date(Date.parse(`${windows.start}T00:00:00Z`)+i*DAY).toISOString().slice(0,10);return {day,visitors:byDay.get(day)??0};});
 if(Math.max(...days.map(d=>d.visitors))>total)throw Error('http_traffic_invalid');
 const countryTotal=countryGroups.length?count(countryGroups[0].sum?.requests):0;
 const map=countryGroups.length?countryGroups[0].sum?.countryMap:[];
 if(!Array.isArray(map)||map.length>1000)throw Error('http_traffic_invalid');
 const countries:Record<string,number>={};
 for(const entry of map){const country=/^[A-Z]{2}$/.test(entry.clientCountryName)?entry.clientCountryName:'Unknown';countries[country]=(countries[country]??0)+count(entry.requests);}
 if(Object.values(countries).reduce((a,b)=>a+b,0)!==countryTotal)throw Error('http_traffic_country_total_mismatch');
 const tier1Requests=TIER1_COUNTRIES.reduce((n,c)=>n+(countries[c]??0),0);
 return {available:true as const,total,maximum:Math.max(...days.map(d=>d.visitors)),minimum:Math.min(...days.map(d=>d.visitors)),days,...windows,countryTotal,countries:Object.entries(countries).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,5).map(([country,requests])=>({country,requests,share:countryTotal?requests/countryTotal:0})),tier1:{countries:TIER1_COUNTRIES,requests:tier1Requests,share:countryTotal?tier1Requests/countryTotal:0},updatedAt:now.toISOString(),source:'Cloudflare HTTP Traffic',scope:'safeimagetools.com zone'};
}
async function queryHttp(query:string,env:NodeJS.ProcessEnv,fetcher:typeof fetch) {
 if(!env.SPONSOR_CF_ANALYTICS_TOKEN)throw Error('http_traffic_not_configured');
 const response=await fetcher('https://api.cloudflare.com/client/v4/graphql',{method:'POST',headers:{Authorization:`Bearer ${env.SPONSOR_CF_ANALYTICS_TOKEN}`,'Content-Type':'application/json'},body:JSON.stringify({query}),signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw Error('http_traffic_api_failed');
 const body=await response.json();const zones=body.data?.viewer?.zones;
 if(body.errors?.length||!Array.isArray(zones)||zones.length!==1)throw Error('http_traffic_query_failed');return zones[0];
}
export async function ingestHttpTraffic(pool:Pool,env=process.env,fetcher=fetch,now=new Date()) {
 const zone=await queryHttp(`{viewer{zones(filter:{zoneTag:"${ZONE}"}){settings{httpRequests1dGroups{enabled maxDuration notOlderThan maxPageSize} httpRequests1hGroups{enabled maxDuration notOlderThan maxPageSize}}}}}`,env,fetcher);
 for(const [name,duration,size] of [['httpRequests1dGroups',30*86400,31],['httpRequests1hGroups',86400,1]] as const){const s=zone.settings?.[name];if(!s?.enabled||s.maxDuration<duration||s.notOlderThan<duration||s.maxPageSize<size)throw Error('http_traffic_plan_unavailable');}
 const w=httpWindows(now);
 const result=await queryHttp(`{viewer{zones(filter:{zoneTag:"${ZONE}"}){total:httpRequests1dGroups(limit:1,filter:{date_geq:"${w.start}",date_lt:"${w.end}"}){uniq{uniques}} days:httpRequests1dGroups(limit:31,filter:{date_geq:"${w.start}",date_lt:"${w.end}"},orderBy:[date_ASC]){dimensions{date} uniq{uniques}} countries:httpRequests1hGroups(limit:1,filter:{datetime_geq:"${w.countryStart}",datetime_lt:"${w.countryEnd}"}){sum{requests countryMap{clientCountryName requests}}}}}}`,env,fetcher);
 const snapshot=parseHttpTraffic(result,now);
 // Publish only a complete validated snapshot; failures retain the previous one.
 await pool.query("WITH saved AS (INSERT INTO sponsor_http_traffic(singleton,snapshot) VALUES(true,$1) ON CONFLICT(singleton) DO UPDATE SET snapshot=excluded.snapshot RETURNING singleton) UPDATE sponsor_jobs SET last_success_at=$2,safe_error=NULL WHERE name='http-traffic' AND EXISTS(SELECT 1 FROM saved)",[JSON.stringify(snapshot),now]);
}
export async function httpTrafficSnapshot(pool:Pool,now=Date.now()) {
 const result=await pool.query('SELECT snapshot FROM sponsor_http_traffic WHERE singleton=true');
 if(!result.rows[0])return {available:false,stale:true,updatedAt:null};
 const snapshot=result.rows[0].snapshot;
 const ageSeconds=Math.max(0,Math.floor((now-Date.parse(snapshot.updatedAt))/1000));
 return {...snapshot,ageSeconds,stale:ageSeconds>36*3600};
}
