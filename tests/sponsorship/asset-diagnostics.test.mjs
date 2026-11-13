import test from 'node:test';
import assert from 'node:assert/strict';
import {loadSponsorAsset} from '../../api/_lib/sponsorship/asset.ts';

test('sponsor asset permit misses are diagnosed before storage and return a generic error',async()=>{
 const diagnostics=[];let storageReads=0;
 await assert.rejects(
  loadSponsorAsset(async()=>null,async()=>{storageReads++;return Buffer.alloc(0);},entry=>diagnostics.push(entry)),
  {message:'sponsorship_unavailable'},
 );
 assert.equal(storageReads,0);
 assert.deepEqual(diagnostics,[{stage:'permit_lookup',reason:'permit_missing'}]);
});

test('sponsor asset storage failures are classified without logging private keys or provider messages',async()=>{
 const diagnostics=[];
 const internalError=new Error('AccessDenied: bucket=sensitive-bucket key=sponsors/approved/private/banner.png credential=secret');
 internalError.name='AccessDenied';
 internalError.$metadata={httpStatusCode:403};
 await assert.rejects(
  loadSponsorAsset(async()=>({optimizedKey:'sponsors/approved/private/banner.png'}),async()=>{throw internalError;},entry=>diagnostics.push(entry)),
  error=>error.message==='sponsorship_unavailable'&&error.cause===undefined,
 );
 assert.deepEqual(diagnostics,[{stage:'storage_read',reason:'access_denied'}]);
 assert(!JSON.stringify(diagnostics).includes('sensitive-bucket'));
 assert(!JSON.stringify(diagnostics).includes('banner.png'));
 assert(!JSON.stringify(diagnostics).includes('secret'));
});

test('sponsor asset diagnostics distinguish object, configuration, access, network and provider failures',async()=>{
 const cases=[
  {name:'missing object',error:Object.assign(new Error('private key'),{name:'NoSuchKey',$metadata:{httpStatusCode:404}}),reason:'object_not_found'},
  {name:'missing configuration',error:Object.assign(new Error('image_storage_unavailable'),{storageFailureKind:'configuration_missing'}),reason:'configuration_missing'},
  {name:'invalid configuration',error:Object.assign(new Error('image_storage_unavailable'),{storageFailureKind:'configuration_invalid'}),reason:'configuration_invalid'},
  {name:'missing bucket configuration',error:Object.assign(new Error('private response'),{name:'NoSuchBucket',$metadata:{httpStatusCode:404}}),reason:'configuration_invalid'},
  {name:'access denied',error:Object.assign(new Error('private response'),{name:'AccessDenied',$metadata:{httpStatusCode:403}}),reason:'access_denied'},
  {name:'DNS error',error:Object.assign(new Error('private endpoint'),{code:'ENOTFOUND'}),reason:'dns_error'},
  {name:'network error wrapped as cause',error:Object.assign(new Error('private provider response'),{cause:Object.assign(new Error('private endpoint'),{code:'ECONNREFUSED'})}),reason:'network_error'},
  {name:'provider error',error:Object.assign(new Error('private response'),{$metadata:{httpStatusCode:503}}),reason:'provider_error'},
 ];
 for(const item of cases){
  const diagnostics=[];
  await assert.rejects(loadSponsorAsset(async()=>({optimizedKey:'private-key'}),async()=>{throw item.error;},entry=>diagnostics.push(entry)),{message:'sponsorship_unavailable'},item.name);
  assert.deepEqual(diagnostics,[{stage:'storage_read',reason:item.reason}],item.name);
 }
});

test('sponsor asset success returns original image bytes unchanged',async()=>{
 const expected=Buffer.from('uploaded-banner-bytes');
 const diagnostics=[];
 const actual=await loadSponsorAsset(async()=>({optimizedKey:'approved-key'}),async(key,maxBytes)=>{
  assert.equal(key,'approved-key');assert.equal(maxBytes,512*1024);return expected;
 },entry=>diagnostics.push(entry));
 assert.equal(actual,expected);
 assert.deepEqual(diagnostics,[]);
});
