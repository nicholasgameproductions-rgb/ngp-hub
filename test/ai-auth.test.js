import test from 'node:test';import assert from 'node:assert/strict';
import {aiAuth,setupAiAuth} from '../ai-auth.js';
const base='https://nicholasgp.lol/api/account/features/ai/';
const proof='a'.repeat(64);
const ctx={env:{NGP_AI_SSO_ENABLED:'1'},permit:()=>true,session:async()=>null};
test('AI consent is bound to the canonical origin and validated state',async()=>{
  assert.equal((await aiAuth(ctx,new Request('https://example.test/?state='+proof+'&challenge='+proof),'authorize')).status,404);
  assert.equal((await aiAuth(ctx,new Request(base+'authorize?state=bad&challenge='+proof),'authorize')).status,400);
  const r=await aiAuth(ctx,new Request(base+'authorize?state='+proof+'&challenge='+proof),'authorize');
  assert.equal(r.status,200);assert.match(await r.text(),/ai\.nicholasgp\.lol/);
});
test('AI code redemption rejects browser origins and malformed proofs',async()=>{
  const req=new Request(base+'redeem',{method:'POST',headers:{Origin:'https://ai.nicholasgp.lol','Content-Type':'application/json'},body:JSON.stringify({code:proof,verifier:proof})});
  assert.equal((await aiAuth(ctx,req,'redeem',async r=>r.arrayBuffer())).status,403);
});
test('AI identity and code tables are separate from Connect',()=>{const sql=[];setupAiAuth({exec:s=>sql.push(s)});assert.ok(sql.every(s=>!/connect_codes|connect_subjects/.test(s)));assert.ok(sql.some(s=>/ai_account_delete/.test(s)));});
