import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';

// Loopback-only fixture transport, never imported by application code. Real HTTP
// avoids WebKit's route.fulfill/navigation access-control artifact on session GETs.
// Auth state is synthetic; actual cookie/session revocation is covered by A07.
interface FixtureUser { id: string; name: string; email: string; emailVerified: boolean; createdAt: string; updatedAt: string; }
export async function startSessionHttpFixture({ user, sessionDelayMs = 0 }: { user: FixtureUser; sessionDelayMs?: number }) {
  const root=resolve('dist');
  let signedOut=false;
  let changedPassword: unknown;
  const apiResponses: Array<{path: string; signedOut: boolean}>=[];
  const server=createServer(async(request,response)=>{
    try {
      const path=new URL(request.url??'/','http://127.0.0.1').pathname;
      const json=(data: unknown)=>{apiResponses.push({path,signedOut});response.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(data));};
      if(path==='/api/auth/get-session'){
        if(signedOut&&sessionDelayMs)await new Promise(resolve=>setTimeout(resolve,sessionDelayMs));
        return json(signedOut?null:{user,session:{id:'http-session-fixture',userId:user.id,token:'test-only',expiresAt:new Date(Date.now()+86400000).toISOString()}});
      }
      if(path==='/api/auth/sign-out'){signedOut=true;return json({success:true});}
      if(path==='/api/auth/list-accounts')return json([{id:'credential-fixture',providerId:'credential'}]);
      if(path==='/api/auth/capabilities')return json({google:true,emailPassword:true});
      if(path==='/api/auth/change-password'){
        const chunks=[];for await(const chunk of request)chunks.push(chunk);
        changedPassword=JSON.parse(Buffer.concat(chunks).toString());return json({token:null,user});
      }
      if(path==='/api/billing/status')return json({data:{userId:user.id,premiumActive:false,plan:null,checkoutBlocked:false,checkoutEnabled:false,purchasedCredits:0,aiCreditsRemaining:0,usage:{total:0,used:0,reserved:0,remaining:0}}});
      if(path.startsWith('/api/')){response.writeHead(404).end();return;}
      const file=resolve(root,'.'+(path==='/'?'/index.html':extname(path)?path:path+'.html'));
      if(!file.startsWith(root+sep)){response.writeHead(403).end();return;}
      const body=await readFile(file);
      const types: Record<string,string>={'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.woff2':'font/woff2','.png':'image/png','.webp':'image/webp','.ico':'image/x-icon'};
      const type=types[extname(file)]??'application/octet-stream';
      response.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store','Content-Security-Policy':"connect-src 'self'"}).end(body);
    }catch{if(!response.headersSent)response.writeHead(404);response.end();}
  });
  await new Promise<void>((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  const address=server.address();
  if(!address||typeof address==='string')throw new Error('Missing fixture address');
  return {origin:`http://127.0.0.1:${address.port}`,get signedOut(){return signedOut;},get changedPassword(){return changedPassword;},apiResponses,close:()=>new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve()))};
}
