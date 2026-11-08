import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../cloudflare/worker.ts';
const env={ASSETS:{fetch:async()=>new Response('asset')},DETECTOR_RAILWAY_ORIGIN:'https://detector-staging-staging.up.railway.app',DETECTOR_API_SECRET:'x'.repeat(64)};
test('detector fails closed without configured gateway credentials',async()=>{
 const r=await worker.fetch(new Request('https://staging.invalid/api/ai-detector/detect',{method:'POST',body:'x'}),{ASSETS:env.ASSETS});
 assert.equal(r.status,503);
});
test('detector rejects declared oversized uploads before forwarding',async()=>{
 const r=await worker.fetch(new Request('https://staging.invalid/api/ai-detector/detect',{method:'POST',headers:{'content-length':String(26*1024*1024)},body:'x'}),env);
 assert.equal(r.status,413);
});
test('detector rejects non-HTTPS backend configuration',async()=>{
 const r=await worker.fetch(new Request('https://staging.invalid/api/ai-detector/detect',{method:'POST',body:'x'}),{...env,DETECTOR_RAILWAY_ORIGIN:'http://localhost'});
 assert.equal(r.status,503);
});
