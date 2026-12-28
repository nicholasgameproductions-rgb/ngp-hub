import {test} from 'node:test';import assert from 'node:assert/strict';import {catalogMetrics,probeDetail} from '../service-status.js';
test('catalog diagnostics report stored metadata without guessing playability',()=>{const values=catalogMetrics([{local:true,launch:'embed'},{launch:'external'},{launch:'unknown'},{launch:'unavailable'}]);assert.deepEqual(values.map(x=>x.value),[4,1,1,1,1])});
test('diagnostics reject unknown destinations and check typing response MIME',async()=>{assert.equal(await probeDetail('https://example.com'),null);const d=await probeDetail('typing',async url=>new Response(null,{headers:{'Content-Type':url.includes('typing.gif')?'text/html':'image/svg+xml'}}));assert.deepEqual(d.checks.map(x=>x.state),['reachable','unavailable'])});
test('catalog fetch errors do not invent counts',async()=>{const d=await probeDetail('games',async(url)=>url.endsWith('catalog.json')?new Response('no',{status:503}):new Response(null));assert.deepEqual(d.metrics,[]);assert.equal(d.checks.at(-1).state,'unknown')});

test('Connect and AI diagnostics use fixed credential-free destinations and readiness',async()=>{
 const seen=[];const fetcher=async(url,options)=>{seen.push(url);assert.equal(options.headers,undefined);return url.endsWith('/healthz')?Response.json({status:'ok'}):url.endsWith('/api/status')?Response.json({ready:false,usage:{secret:'not exposed'}}):new Response(null)};
 const connect=await probeDetail('connect',fetcher),ai=await probeDetail('ai',fetcher);
 assert.deepEqual(connect.checks.map(x=>x.state),['reachable','reachable']);
 assert.deepEqual(ai.checks.map(x=>x.state),['reachable','unavailable']);
 assert.ok(!JSON.stringify(ai).includes('secret'));
 assert.deepEqual(seen,['https://chat.nicholasgp.lol/','https://chat.nicholasgp.lol/healthz','https://ai.nicholasgp.lol/','https://ai.nicholasgp.lol/api/status']);
});
