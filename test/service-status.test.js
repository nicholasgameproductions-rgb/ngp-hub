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

test('probes support older Workers and check real landing pages',async()=>{
 const seen=[];
 const result=await probeServices(async(url,options)=>{
  assert.equal(options.redirect,'follow');
  assert.equal(options.method,'GET');
  seen.push(url);
  if(url.endsWith('/healthz'))return new Response(null,{status:404});
  return new Response(null,{status:200});
 },()=>1000);
 assert.equal(result.services.find(s=>s.id==='connect').state,'reachable');
 assert.match(result.services.find(s=>s.id==='connect').reason,/health endpoint missing/);
 assert.ok(seen.includes('https://chat.nicholasgp.lol/'));
 assert.ok(seen.includes('https://math.nicholasgp.lol/'));
 assert.ok(seen.includes('https://nicholasgameproductions-rgb.github.io/ngpclientfr/'));
});
test('blocked checks are unknown, and genuine health failures are not hidden',async()=>{
 const seen=[];
 const result=await probeServices(async url=>{
  seen.push(url);
  return new Response(null,{status:url.includes('chat.')?503:url.includes('math.')?429:200});
 },()=>1000);
 assert.equal(result.services.find(s=>s.id==='connect').http,503);
 assert.equal(result.services.find(s=>s.id==='connect').state,'unavailable');
 assert.equal(result.services.find(s=>s.id==='games').state,'unknown');
 assert.ok(!seen.includes('https://chat.nicholasgp.lol/'));
});
