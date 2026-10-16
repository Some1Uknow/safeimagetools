import {test} from 'node:test';import assert from 'node:assert/strict';import{isPrivateIp}from'./lib/image-input.mjs';
test('download socket rejects private and mapped private addresses',()=>{
 for(const ip of ['127.0.0.1','10.0.0.1','169.254.169.254','192.168.0.1','::1','fc00::1','fe81::1','febf::1','ff02::1','::ffff:127.0.0.1','::ffff:7f00:1','::ffff:a00:1'])assert.equal(isPrivateIp(ip),true,ip);
 for(const ip of ['8.8.8.8','1.1.1.1','2606:4700:4700::1111','::ffff:808:808'])assert.equal(isPrivateIp(ip),false,ip);
});
