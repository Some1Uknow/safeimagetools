import assert from 'node:assert/strict';
import test from 'node:test';
import { sessionDecision, controlSession, STAGING } from '../scripts/staging-session.mjs';
const now = Date.parse('2026-10-29T10:00:00Z');
test('invalid or expired leases fail closed, valid leases remain running', () => {
  for (const expiry of ['', 'invalid', '2026-10-29T09:59:00Z']) assert.equal(sessionDecision('expire', expiry, 60, now).stop, true);
  assert.equal(sessionDecision('expire', '2026-10-29T10:30:00Z', 60, now).stop, false);
  assert.equal(sessionDecision('stop', '2026-10-29T10:30:00Z', 60, now).stop, true);
});
test('start durations are bounded and existing sessions are not shortened', () => {
  for (const n of [0, 9, 121, NaN, 10.5]) assert.throws(() => sessionDecision('start', '', n, now));
  assert.equal(sessionDecision('start', '2026-10-29T11:30:00Z', 60, now).expires, '2026-10-29T11:30:00.000Z');
  assert.throws(() => sessionDecision('production', '', 60, now));
});
const deployment = { ...STAGING, id: 'staging-deployment', status: 'SUCCESS', deploymentStopped: false };
test('stop affects only scoped active deployments and stores expiry without redeploying', async () => {
  const calls=[];await controlSession('stop',60,{now:()=>now,log:()=>{},request:async(q,v)=>{calls.push({q,v});if(q.startsWith('query'))return {variables:{},serviceInstance:{latestDeployment:deployment,activeDeployments:[deployment]}};return {};}});
  assert.equal(calls.find(c=>c.q.startsWith('mutation')&&c.q.includes('deploymentStop')).v.id,deployment.id);
  assert.equal(calls.find(c=>c.q.includes('variableUpsert')).v.input.skipDeploys,true);
  assert.equal(calls.some(c=>c.q.includes('deploymentRedeploy')),false);
});
test('refuses cross-environment deployment before any mutation', async () => {
  let mutations=0;await assert.rejects(controlSession('stop',60,{request:async(q)=>{if(q.startsWith('mutation'))mutations++;return {variables:{},serviceInstance:{latestDeployment:{...deployment,environmentId:'production'},activeDeployments:[]}};}}),/outside fixed staging/);assert.equal(mutations,0);
});
test('resume validates stored image scope and persists lease before deploying', async()=>{
  const calls=[];await controlSession('start',60,{now:()=>now,log:()=>{},request:async(q,v)=>{calls.push({q,v});if(q.includes('serviceInstance'))return {variables:{STAGING_SESSION_DEPLOYMENT_ID:deployment.id},serviceInstance:{latestDeployment:deployment,activeDeployments:[]}};if(q.startsWith('query'))return {deployment};if(q.includes('deploymentRedeploy'))return {deploymentRedeploy:{id:'new'}};return {};}});assert.ok(calls.findIndex(c=>c.q.includes('variableUpsert'))<calls.findIndex(c=>c.q.includes('deploymentRedeploy')));assert.equal(calls.find(c=>c.q.includes('variableUpsert')&&c.v.input.name==='STAGING_SESSION_DEPLOYMENT_ID')?.v.input.value,'new');
});
