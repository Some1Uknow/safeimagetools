import assert from 'node:assert/strict';
import test from 'node:test';
import pg from 'pg';
import { claimNextImageWork } from '../../api/_lib/image-jobs.ts';
import { requireImageTestDatabase } from '../support/image-premium-test.mjs';

test('Premium queue priority, aging fairness, due time and concurrent leases', async () => {
  const pool = new pg.Pool({ connectionString: requireImageTestDatabase(), max: 1 });
  try {
    // Temporary tables isolate this test from application data, even in the test database.
    await pool.query(`CREATE TEMP TABLE image_jobs (id text PRIMARY KEY, created_at timestamptz, due_at timestamptz, free_budget boolean, state text DEFAULT 'queued', attempts integer DEFAULT 0, lease_token text, lease_until timestamptz, updated_at timestamptz);
      CREATE TEMP TABLE image_renders (LIKE image_jobs INCLUDING DEFAULTS)`);
    const now = new Date();
    const insert = async (id, secondsAgo, free = true, due = now) => pool.query("INSERT INTO image_jobs (id, created_at, due_at, free_budget) VALUES ($1,$2,$3,$4)", [id,new Date(now.getTime()-secondsAgo*1000),due,free]);
    await insert('free-recent',10);
    await insert('premium',1,false);
    await insert('future',100,false,new Date(now.getTime()+60000));
    assert.equal((await claimNextImageWork({pool,now})).id,'premium','paid work overtakes a recent free job');
    assert.equal((await claimNextImageWork({pool,now})).id,'free-recent');
    assert.equal(await claimNextImageWork({pool,now}),null,'future work is not eligible and processing jobs are not reclaimed');
    await insert('free-aged',60);
    await insert('paid-new',1,false);
    await pool.query("INSERT INTO image_renders (id,created_at,due_at) VALUES ('hd', $1,$1)",[new Date(now.getTime()-2000)]);
    assert.equal((await claimNextImageWork({pool,now})).id,'free-aged','old free work progresses before new priority work');
    const work = await Promise.all([claimNextImageWork({pool,now}),claimNextImageWork({pool,now})]);
    assert.deepEqual(work.map(row=>row.id),['hd','paid-new']);
    assert.equal(work[0].kind,'render');
    assert.notEqual(work[0].leaseToken,work[1].leaseToken);
    assert.equal(work[0].attempts,1);
  } finally { await pool.end(); }
});
