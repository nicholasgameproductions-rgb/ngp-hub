import test from 'node:test';
import assert from 'node:assert/strict';
import {probeServices} from '../service-status.js';
test('status reports HTTP errors separately from unknown network failures',async()=>{
 const result=await probeServices(async url=>{
  if(url.includes('chat.'))return new Response(null,{status:503});
  if(url.includes('math.'))throw Error('network');
  return new Response(null,{status:200});
 },()=>1000);
 assert.equal(result.services.length,5);
 assert.equal(result.services.find(s=>s.id==='connect').state,'unavailable');
 assert.equal(result.services.find(s=>s.id==='games').state,'unknown');
 assert.equal(result.services.find(s=>s.id==='client').state,'reachable');
});
