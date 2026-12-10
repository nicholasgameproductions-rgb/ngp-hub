import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateProfile,Profiles} from '../profiles.js';
import {readFile} from 'node:fs/promises';

const sample={slug:'test-user',name:'Test',bio:'Hello',avatar:'',background:'',accent:'#dcb6c9',color:'#190d14',weather:'rain',layout:'glass',songs:['track-01','track-145'],links:[{label:'GitHub',url:'https://github.com/'}]};
test('Profile fields, reserved names, image types and two-song cap are validated',()=>{
  assert.deepEqual(validateProfile(sample),sample);
  for(const p of [
    {...sample,slug:'nicholasgp'},
    {...sample,avatar:'data:image/svg+xml;base64,AAAA'},
    {...sample,links:[{label:'Unsafe',url:'javascript:alert(1)'}]},
    {...sample,links:[{label:'Unsafe',url:'https://user:pass@example.com/'}]},
    {...sample,songs:['track-01','track-02','track-03']},
    {...sample,songs:['track-01','track-01']},
    {...sample,color:'red; background:url(x)'}
  ])assert.equal(validateProfile(p),null);
});
function mockStorage(){
  const rows=new Map(),reports=new Map();
  return {sql:{exec(query,...args){
    if(query.startsWith('CREATE TABLE'))return {};
    if(query.startsWith('SELECT * FROM profiles'))return {toArray:()=>rows.has(args[0])?[rows.get(args[0])]:[]};
    if(query.startsWith('SELECT COUNT(*)'))return {one:()=>({n:rows.size})};
    if(query.startsWith('INSERT INTO profiles')){const [slug,secret,data,updated]=args;rows.set(slug,{slug,secret,data,updated});return {};}
    if(query.startsWith('UPDATE profiles')){const [data,updated,slug]=args;Object.assign(rows.get(slug),{data,updated});return {};}
    if(query.startsWith('DELETE FROM profiles')){rows.delete(args[0]);return {};}
    if(query.startsWith('DELETE FROM reports')){reports.delete(args[0]);return {};}
    if(query.startsWith('INSERT INTO reports')){reports.set(args[0],(reports.get(args[0])||0)+1);return {};}
    if(query.startsWith('SELECT slug,count FROM reports'))return {toArray:()=>[...reports].map(([slug,count])=>({slug,count}))};
    throw Error('Unexpected query '+query);
  }}};
}
test('Profile ownership, conflict handling, reports and deletion',async()=>{
  const profiles=new Profiles({storage:mockStorage()},{GUESTBOOK_ADMIN_TOKEN:'admin-secret-at-least-24-characters'});
  const origin='https://hub.example',key='a'.repeat(64),wrong='b'.repeat(64);
  const req=(method,token,p,op='',from=origin)=>new Request(origin+'/api/profiles/'+sample.slug+op,{method,headers:{Origin:from,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:p?JSON.stringify(p):undefined});
  assert.equal((await profiles.fetch(req('POST',key,sample,'','https://other.example'))).status,403);
  assert.equal((await profiles.fetch(req('POST',key,sample))).status,201);
  assert.equal((await profiles.fetch(req('POST',wrong,sample))).status,409);
  const publicResponse=await (await profiles.fetch(req('GET',''))).json();
  assert.deepEqual(publicResponse,{profile:sample});
  assert.equal((await profiles.fetch(req('PUT',wrong,{...sample,bio:'Bad'}))).status,403);
  assert.equal((await profiles.fetch(req('PUT',key,{...sample,bio:'New'}))).status,200);
  assert.equal((await profiles.fetch(req('POST','',null,'/report'))).status,200);
  assert.equal((await profiles.fetch(req('DELETE',wrong))).status,403);
  assert.equal((await profiles.fetch(req('DELETE',key))).status,200);
  assert.equal((await profiles.fetch(req('GET',''))).status,404);
});
test('The standalone editor has all referenced controls and keeps two-song order',async()=>{
  const html=await readFile(new URL('../public/profiles/index.html',import.meta.url),'utf8');
  const js=await readFile(new URL('../public/profile-pages.js',import.meta.url),'utf8');
  const ids=new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]));
  for(const match of js.matchAll(/\$\('([^']+)'\)/g))assert.ok(ids.has(match[1]),match[1]);
  assert.ok(js.includes("audio.addEventListener('ended',()=>setTrack(index+1,true))"));
  assert.ok(js.includes("setTrack(0,true)"));
  assert.ok(js.includes("crypto.getRandomValues"));
  new Function(js);
});
