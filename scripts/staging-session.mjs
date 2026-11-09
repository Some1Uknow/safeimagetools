// The target is deliberately fixed: production cannot be selected by an input.
export const STAGING = Object.freeze({ projectId: 'de0f4398-baa6-4d1a-8d8c-9a36b41fafff', environmentId: 'd2a83126-3231-4514-b267-e9678b63da27', serviceId: '59b697fc-6483-408e-848b-225a6b5b0f60' });
const LEASE = 'STAGING_SESSION_EXPIRES_AT';
const IMAGE = 'STAGING_SESSION_DEPLOYMENT_ID';
export function sessionDecision(action, expires, minutes, now = Date.now()) {
  if (!['start', 'stop', 'expire'].includes(action)) throw new Error('Use start, stop, or expire');
  if (action === 'start' && (!Number.isInteger(minutes) || minutes < 10 || minutes > 120)) throw new Error('Session length must be 10–120 minutes');
  const expiry = Date.parse(expires || '');
  return { stop: action === 'stop' || (action === 'expire' && (!Number.isFinite(expiry) || expiry <= now)), expires: action === 'start' ? new Date(Math.max(now + minutes * 60000, Number.isFinite(expiry) ? Math.min(expiry, now + 120 * 60000) : 0)).toISOString() : expires };
}
export async function controlSession(action, minutes = 60, { request, now = Date.now, log = console.log } = {}) {
  const scope = STAGING;
  const state = await request(`query($environmentId:String!,$serviceId:String!,$projectId:String!){ serviceInstance(environmentId:$environmentId,serviceId:$serviceId){ latestDeployment { id status deploymentStopped projectId environmentId serviceId } activeDeployments { id status deploymentStopped projectId environmentId serviceId } } variables(environmentId:$environmentId,serviceId:$serviceId,projectId:$projectId) }`, scope);
  const vars = state.variables || {};
  const decision = sessionDecision(action, vars[LEASE], minutes, now());
  const assertScope = d => { if (d && (d.projectId !== scope.projectId || d.environmentId !== scope.environmentId || d.serviceId !== scope.serviceId)) throw new Error('Refusing deployment outside fixed staging scope'); };
  const instance = state.serviceInstance;
  for (const d of [instance.latestDeployment, ...instance.activeDeployments]) assertScope(d);
  const set = async (name, value) => request('mutation($input:VariableUpsertInput!){variableUpsert(input:$input)}', { input: { ...scope, name, value, skipDeploys: true } });
  if (decision.stop) {
    await set(LEASE, new Date(now()).toISOString());
    for (const d of instance.activeDeployments.filter(d => !d.deploymentStopped)) await request('mutation($id:String!){deploymentStop(id:$id)}', { id: d.id });
    log('Staging backend stopped; no production service was targeted.');
    return;
  }
  if (action === 'expire') { log(`Staging session remains valid until ${vars[LEASE]}`); return; }
  // Persist expiry before waking compute, so the watchdog can recover interrupted starts.
  await set(LEASE, decision.expires);
  const active = instance.activeDeployments.find(d => d.status === 'SUCCESS' && !d.deploymentStopped);
  if (active) {
    await set(IMAGE, active.id);
    log(`Staging deployment active: ${active.id}`);
  }
  else {
    const id = vars[IMAGE] || instance.latestDeployment?.id;
    if (!id) throw new Error('No staging image available to resume');
    const verified = await request('query($id:String!){deployment(id:$id){id projectId environmentId serviceId}}', { id });
    assertScope(verified.deployment);
    const result = await request('mutation($id:String!){deploymentRedeploy(id:$id,usePreviousImageTag:true){id}}', { id });
    const deploymentId = result.deploymentRedeploy?.id;
    if (typeof deploymentId !== 'string' || !deploymentId) throw new Error('Railway did not return the staging deployment ID');
    await set(IMAGE, deploymentId);
    log(`Staging deployment started: ${deploymentId}`);
  }
  log(`Staging session expires at ${decision.expires}`);
}
export function railwayRequest(token, fetcher = fetch) {
  if (!token) throw new Error('RAILWAY_STAGING_TOKEN is required');
  return async (query, variables) => {
    const response = await fetcher('https://backboard.railway.com/graphql/v2', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Project-Access-Token': token }, body: JSON.stringify({ query, variables }), signal: AbortSignal.timeout(30000) });
    const body = await response.json();
    if (!response.ok || body.errors?.length || !body.data) throw new Error('Railway staging control request failed; inspect the Railway dashboard');
    return body.data;
  };
}
if (process.argv[1] && import.meta.url === new URL(process.argv[1], 'file:').href) {
  await controlSession(process.argv[2], Number(process.argv[3] || 60), { request: railwayRequest(process.env.RAILWAY_STAGING_TOKEN) });
}
