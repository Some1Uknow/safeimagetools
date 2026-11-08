import type { Pool } from 'pg';
import { SPONSOR_HOST, SPONSOR_SITE_TAG } from './policy.ts';
export interface TrafficDay { day: string; pageviews: number; countries: Record<string, number>; maxSampleInterval: number }
type Group = {count: number; avg: {sampleInterval: number}; dimensions: {date: string; countryName: string; requestHost: string; siteTag: string}};
export function parseDay(groups: Group[], day: string): TrafficDay {
  if (!Array.isArray(groups) || groups.length >= 1000) throw new Error('traffic_truncated');
  const countries: Record<string, number> = {};
  let pageviews = 0, maxSampleInterval = 1;
  for (const g of groups) {
    if (g.dimensions?.date !== day || g.dimensions.requestHost !== SPONSOR_HOST || g.dimensions.siteTag !== SPONSOR_SITE_TAG ||
      !Number.isSafeInteger(g.count) || g.count < 0 || !Number.isFinite(g.avg?.sampleInterval) || g.avg.sampleInterval < 1) throw new Error('traffic_invalid');
    const country = /^[A-Z]{2}$/.test(g.dimensions.countryName) ? g.dimensions.countryName : 'Unknown';
    countries[country] = (countries[country] ?? 0) + g.count;
    pageviews += g.count;
    maxSampleInterval = Math.max(maxSampleInterval, g.avg.sampleInterval);
  }
  // Adaptive count is already estimated by Cloudflare. Never multiply by sampleInterval.
  return { day, pageviews, countries, maxSampleInterval };
}
export async function graphql(query: string, variables: Record<string, unknown>, env = process.env, fetcher = fetch) {
  if (!env.SPONSOR_CF_ANALYTICS_TOKEN || !env.SPONSOR_CF_ACCOUNT_ID) throw new Error('traffic_not_configured');
  const r = await fetcher('https://api.cloudflare.com/client/v4/graphql', {
    method: 'POST', headers: {Authorization: `Bearer ${env.SPONSOR_CF_ANALYTICS_TOKEN}`, 'Content-Type':'application/json'},
    body: JSON.stringify({query, variables}), signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error('traffic_api_failed');
  const body = await r.json();
  if (body.errors?.length || !body.data?.viewer?.accounts || body.data.viewer.accounts.length !== 1) throw new Error('traffic_query_failed');
  return body.data.viewer.accounts[0];
}
export async function ingestTraffic(pool: Pool, env = process.env, fetcher = fetch, now = new Date()) {
  const vars = {account: env.SPONSOR_CF_ACCOUNT_ID};
  const account = await graphql(`query($account: string!) { viewer { accounts(filter: {accountTag: $account}) { settings { rumPageloadEventsAdaptiveGroups { enabled maxDuration notOlderThan maxPageSize } } } } }`,vars,env,fetcher);
  const settings = account.settings?.rumPageloadEventsAdaptiveGroups;
  if (!settings?.enabled || settings.maxDuration < 86400 || settings.notOlderThan < 31 * 86400 || settings.maxPageSize < 1000) throw new Error('traffic_plan_unavailable');
  const end = Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate());
  const days: TrafficDay[] = [];
  // One UTC day per query, sequential and below account limits. All-or-nothing publication.
  for (let i = 30; i > 0; i--) {
    const start = new Date(end - i * 86400000).toISOString();
    const stop = new Date(end - (i - 1) * 86400000).toISOString();
    const result = await graphql(`query($account: string!, $start: Time!, $stop: Time!) { viewer { accounts(filter: {accountTag: $account}) { rumPageloadEventsAdaptiveGroups(limit:1000, filter:{datetime_geq:$start,datetime_lt:$stop,requestHost:"${SPONSOR_HOST}",siteTag:"${SPONSOR_SITE_TAG}",bot:0}) { count avg { sampleInterval } dimensions { date countryName requestHost siteTag } } } } }`, {...vars,start,stop},env,fetcher);
    days.push(parseDay(result.rumPageloadEventsAdaptiveGroups,start.slice(0,10)));
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const d of days) await client.query(`INSERT INTO sponsor_traffic(day,pageviews,countries,max_sample_interval,updated_at,source,host,site_tag) VALUES($1,$2,$3,$4,$5,'rumPageloadEventsAdaptiveGroups',$6,$7) ON CONFLICT(day) DO UPDATE SET pageviews=excluded.pageviews,countries=excluded.countries,max_sample_interval=excluded.max_sample_interval,updated_at=excluded.updated_at`,[d.day,d.pageviews,JSON.stringify(d.countries),d.maxSampleInterval,now,SPONSOR_HOST,SPONSOR_SITE_TAG]);
    await client.query("UPDATE sponsor_jobs SET last_success_at=$1,safe_error=NULL WHERE name='traffic'",[now]);
    await client.query('COMMIT');
  } catch(e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }
}
export function summarizeTraffic(rows: Array<{day: string | Date; pageviews: string | number; countries: Record<string,number>; max_sample_interval: number}>, updatedAt: string | Date | null, now = Date.now()) {
  if (rows.length !== 30 || !updatedAt) return {available:false,updatedAt:null,stale:true};
  const days = rows.map(r=>({day:typeof r.day === 'string' ? r.day.slice(0,10) : r.day.toISOString().slice(0,10),pageviews:Number(r.pageviews)}));
  const countries: Record<string,number> = {};
  for(const r of rows) for(const [c,n] of Object.entries(r.countries)) countries[c]=(countries[c]??0)+n;
  const total = days.reduce((s,d)=>s+d.pageviews,0);
  const ageSeconds = Math.max(0, Math.floor((now-new Date(updatedAt).getTime())/1000));
  return {available:true,total,days,countries:Object.entries(countries).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,5).map(([country,pageviews])=>({country,pageviews,share:total ? pageviews/total : 0})),updatedAt:new Date(updatedAt).toISOString(),ageSeconds,stale:ageSeconds>36*3600,sampled:rows.some(r=>r.max_sample_interval>1)};
}
export async function trafficSnapshot(pool: Pool) {
  const job = await pool.query("SELECT last_success_at FROM sponsor_jobs WHERE name='traffic'");
  const at=job.rows[0]?.last_success_at;
  if(!at) return summarizeTraffic([],null);
  const rows = await pool.query(`SELECT day::text,pageviews,countries,max_sample_interval FROM sponsor_traffic WHERE day < ($1::timestamptz AT TIME ZONE 'UTC')::date AND day >= ($1::timestamptz AT TIME ZONE 'UTC')::date - 30 ORDER BY day`,[at]);
  return summarizeTraffic(rows.rows,at);
}
