import {test} from 'node:test';
import assert from 'node:assert/strict';
import worker,{clientLink} from '../worker.js';
test('Short client URLs preserve the game origin',async()=>{
 for(const [path,target] of [['/client/','https://nicholasgp.lol/play/'],['/client/wasm/','https://nicholasgameproductions-rgb.github.io/ngpclientfr/files/1_1UT12/WASM/?build=r20-world-height&java=0'],['/client/js/?java=1','https://nicholasgameproductions-rgb.github.io/ngpclientfr/files/1_1UT13/JS/?build=r20-world-height']]){
  const url=new URL(path,'https://nicholasgp.lol');
  assert.equal(clientLink(url),target);
  const res=await worker.fetch(new Request(url),{},{});
  assert.equal(res.status,302);assert.equal(res.headers.get('location'),target);
 }
 assert.equal(clientLink(new URL('https://nicholasgp.lol/client')),null);
});
