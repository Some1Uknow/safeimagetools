import test from 'node:test';
import assert from 'node:assert/strict';
import {isEmailPasswordEnabled} from '../../api/_lib/email.ts';

test('production email requires a configured HTTPS sender on an exact owned domain',()=>{
 const keys=['NODE_ENV','PREMIUM_TEST_MODE','AUTH_EMAIL_PASSWORD_ENABLED','AUTH_EMAIL_SENDER_URL','AUTH_EMAIL_SENDER_API_KEY','AUTH_EMAIL_SENDER_FROM'];
 const original=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 try{
  Object.assign(process.env,{NODE_ENV:'production',PREMIUM_TEST_MODE:'0',AUTH_EMAIL_PASSWORD_ENABLED:'true',AUTH_EMAIL_SENDER_URL:'https://api.resend.com/emails',AUTH_EMAIL_SENDER_API_KEY:'test-only-sender-key'});
  for(const domain of ['safeimagetools.com','iloveimg.fun']){process.env.AUTH_EMAIL_SENDER_FROM=`SafeImageTools <auth@${domain}>`;assert.equal(isEmailPasswordEnabled(),true);}
  for(const domain of ['example.com','safeimagetools.com.example.com','mail.safeimagetools.com']){process.env.AUTH_EMAIL_SENDER_FROM=`auth@${domain}`;assert.equal(isEmailPasswordEnabled(),false);}
  process.env.AUTH_EMAIL_SENDER_FROM='auth@safeimagetools.com';
  process.env.AUTH_EMAIL_SENDER_URL='http://api.resend.com/emails';assert.equal(isEmailPasswordEnabled(),false);
  process.env.AUTH_EMAIL_SENDER_URL='https://api.resend.com/emails';delete process.env.AUTH_EMAIL_SENDER_API_KEY;assert.equal(isEmailPasswordEnabled(),false);
 }finally{for(const key of keys){if(original[key]===undefined)delete process.env[key];else process.env[key]=original[key];}}
});
