import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizeStatus,queryStatus} from '../worker.js';
test('normalizes actual public status shape and numeric strings',()=>{const now=Date.now();const r=normalizeStatus({server:{online:true,lastChecked:now,players:{online:'3',max:100},ping:{time:'91'},version:'1.12.2'}},'current',now);assert.equal(r.server.players.online,3);assert.equal(r.server.ping.time,91);assert.equal(r.success,true)});
test('does not convert missing fields into zero',()=>{const r=normalizeStatus({server:{online:false}},'current');assert.equal(r.server.players.online,null);assert.equal(r.server.ping.time,null)});
test('rejects stale or malformed reports',()=>{assert.throws(()=>normalizeStatus({server:{online:true,lastChecked:1}},'current',200000));assert.throws(()=>normalizeStatus({server:{online:'false'}},'current'))});
test('tries current domain first and falls back to identifier',async()=>{const urls=[];const r=await queryStatus(async url=>{urls.push(url);if(urls.length===1)return new Response('',{status:404});return Response.json({success:true,server:{online:true,players:{online:4,max:100}}})});assert.match(urls[0],/nicholasgp\.englishisfun\.site$/);assert.equal(r.source,'nicholasgp');assert.equal(r.server.players.online,4)});
test('all upstream failures remain unknown',async()=>{const r=await queryStatus(async()=>new Response('',{status:503}));assert.equal(r.success,false);assert.equal(r.attempts.length,3)});
