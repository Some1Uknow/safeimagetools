import type { Pool } from 'pg';
import { ingestHttpTraffic } from './http-traffic.ts';
import { ingestTraffic } from './traffic.ts';
import { billingMaintenance } from './billing.ts';
import { moderatePending } from './service.ts';
export async function sponsorTick(pool:Pool, ops={billing:billingMaintenance,moderate:moderatePending,traffic:ingestTraffic,httpTraffic:ingestHttpTraffic}){
 if(process.env.SPONSOR_RUNTIME_ENABLED!=='true')return;
 const claim=await pool.query("UPDATE sponsor_jobs SET next_run_at=now()+interval '30 minutes' WHERE name='maintenance' AND next_run_at<=now() RETURNING name");
 if(!claim.rowCount)return;
 try{
  await ops.billing(pool);
  await ops.moderate(pool);
  await pool.query("DELETE FROM sponsor_permits WHERE expires_at<now()");
  await pool.query("UPDATE sponsor_jobs SET next_run_at=now()+interval '1 minute',last_success_at=now(),safe_error=NULL WHERE name='maintenance'");
 }catch{await pool.query("UPDATE sponsor_jobs SET safe_error='maintenance_failed',next_run_at=now()+interval '5 minutes' WHERE name='maintenance'");}
 const traffic=await pool.query("UPDATE sponsor_jobs SET next_run_at=((date_trunc('day',now() AT TIME ZONE 'UTC')+interval '1 day 2 hours') AT TIME ZONE 'UTC') WHERE name='traffic' AND next_run_at<=now() RETURNING name");
 if(traffic.rowCount)try{await ops.traffic(pool);}catch{await pool.query("UPDATE sponsor_jobs SET safe_error='traffic_refresh_failed' WHERE name='traffic'");}
 const http=await pool.query("UPDATE sponsor_jobs SET next_run_at=((date_trunc('day',now() AT TIME ZONE 'UTC')+interval '1 day 2 hours') AT TIME ZONE 'UTC') WHERE name='http-traffic' AND next_run_at<=now() RETURNING name");
 if(http.rowCount)try{await ops.httpTraffic(pool);}catch{await pool.query("UPDATE sponsor_jobs SET safe_error='http_traffic_refresh_failed' WHERE name='http-traffic'");}
}
