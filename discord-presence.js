const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export const validDiscordId=id=>typeof id==='string'&&/^\d{17,20}$/.test(id);
const clean=(x,n=100)=>typeof x==='string'?x.replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,n):'';
export function normalizeDiscord(data,id){
 if(!data||data.discord_user?.id!==id||!['online','idle','dnd','offline'].includes(data.discord_status))return null;
 const status=data.discord_status,username=clean(data.discord_user.global_name||data.discord_user.username,80);
 let activity=null;
 if(status!=='offline'){
  const game=Array.isArray(data.activities)?data.activities.find(a=>a&&a.type===0&&clean(a.name)):null;
  if(data.listening_to_spotify&&clean(data.spotify?.song))activity={type:'listening',name:clean(data.spotify.song),detail:clean(data.spotify.artist)};
  else if(game)activity={type:'playing',name:clean(game.name),detail:''};
 }
 return {username,status,activity};
}
export function setupDiscord(db){
 db.exec('CREATE TABLE IF NOT EXISTS discord_links (slug TEXT PRIMARY KEY, discord_id TEXT NOT NULL UNIQUE)');
 db.exec('CREATE TABLE IF NOT EXISTS discord_challenges (slug TEXT PRIMARY KEY, discord_id TEXT NOT NULL, code TEXT NOT NULL, expires INTEGER NOT NULL)');
}
const get=(db,q,...a)=>db.exec(q,...a).toArray()[0];
async function upstream(id,fetcher=fetch){
 if(!validDiscordId(id))return null;
 const res=await fetcher('https://api.lanyard.rest/v1/users/'+id,{headers:{Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(5000)});
 if(!res.ok)return null;
 const d=await res.json();
 return d.success===true&&d.data?.discord_user?.id===id?d.data:null;
}
const cache=new Map(),pending=new Map();
export async function publicDiscord(ctx,slug){
 const link=get(ctx.sql,'SELECT discord_id FROM discord_links WHERE slug=?',slug);
 if(!link)return json({linked:false});
 const id=link.discord_id,now=Date.now(),cached=cache.get(id);
 if(cached&&cached.until>now)return json({linked:true,presence:cached.value});
 let work=pending.get(id);
 if(!work){if(pending.size>=40)return json({linked:true,presence:null});work=(async()=>{let value=null;try{value=normalizeDiscord(await upstream(id),id);}catch{}if(cache.size>=1000)cache.delete(cache.keys().next().value);cache.set(id,{value,until:Date.now()+(value?25000:15000)});return value;})();pending.set(id,work);}
 let value;try{value=await work;}finally{if(pending.get(id)===work)pending.delete(id);}
 // An unlink or relink during the provider request must take effect immediately.
 if(get(ctx.sql,'SELECT discord_id FROM discord_links WHERE slug=?',slug)?.discord_id!==id)return json({linked:false});
 return json({linked:true,presence:value});
}
export async function manageDiscord(ctx,req,slug,action,session=null){
 const db=ctx.sql,method=req.method;
 if(action==='status'&&method==='GET'){
  const link=get(db,'SELECT discord_id FROM discord_links WHERE slug=?',slug);
  const pending=get(db,'SELECT discord_id,code,expires FROM discord_challenges WHERE slug=? AND expires>?',slug,Date.now());
  return json({linked:link?.discord_id||null,pending:pending||null});
 }
 if(method!=='POST')return json({error:'Method not allowed'},405);
 if(req.headers.get('Origin')!==new URL(req.url).origin)return json({error:'Not allowed'},403);
 if(!ctx.permit(req,'discord-link',30))return json({error:'Try again later'},429);
 if(action==='unlink'){
  db.exec('DELETE FROM discord_links WHERE slug=?',slug);db.exec('DELETE FROM discord_challenges WHERE slug=?',slug);return json({ok:true});
 }
 if(action==='begin'){
  if(!req.headers.get('Content-Type')?.startsWith('application/json'))return json({error:'JSON required'},415);
  let x;try{const reader=req.body?.getReader();if(!reader)throw Error();let size=0,raw='';const decoder=new TextDecoder();try{while(true){const chunk=await reader.read();if(chunk.done)break;size+=chunk.value.byteLength;if(size>512){await reader.cancel();throw Error();}raw+=decoder.decode(chunk.value,{stream:true});}raw+=decoder.decode();}finally{reader.releaseLock();}x=JSON.parse(raw);}catch{return json({error:'Invalid input'},400);}
  if(!validDiscordId(x?.id))return json({error:'Enter your Discord user ID'},400);
  if(session&&(await ctx.session(req))?.token!==session.token)return json({error:'Session expired'},401);
  const used=get(db,'SELECT slug FROM discord_links WHERE discord_id=?',x.id);if(used&&used.slug!==slug)return json({error:'Discord account already linked'},409);
  const code=crypto.randomUUID(),expires=Date.now()+10*60000;
  db.exec('DELETE FROM discord_challenges WHERE expires<=?',Date.now());
  db.exec('INSERT INTO discord_challenges VALUES (?,?,?,?) ON CONFLICT(slug) DO UPDATE SET discord_id=excluded.discord_id,code=excluded.code,expires=excluded.expires',slug,x.id,code,expires);
  return json({code,expires});
 }
 if(action==='verify'){
  const challenge=get(db,'SELECT discord_id,code,expires FROM discord_challenges WHERE slug=? AND expires>?',slug,Date.now());
  if(!challenge)return json({error:'Start a new verification first'},409);
  let data;try{data=await upstream(challenge.discord_id);}catch{}
  if(data?.kv?.ngp_verify!==challenge.code)return json({error:'Verification not found. Join Lanyard, run the /set command and retry.'},409);
  if(session&&(await ctx.session(req))?.token!==session.token)return json({error:'Session expired'},401);
  const latest=get(db,'SELECT discord_id,code,expires FROM discord_challenges WHERE slug=? AND expires>?',slug,Date.now());
  if(latest?.code!==challenge.code)return json({error:'Verification expired or changed'},409);
  const used=get(db,'SELECT slug FROM discord_links WHERE discord_id=?',challenge.discord_id);
  if(used&&used.slug!==slug)return json({error:'Discord account already linked'},409);
  db.exec('INSERT INTO discord_links VALUES (?,?) ON CONFLICT(slug) DO UPDATE SET discord_id=excluded.discord_id',slug,challenge.discord_id);
  db.exec('DELETE FROM discord_challenges WHERE slug=?',slug);cache.delete(challenge.discord_id);
  return json({ok:true});
 }
 return json({error:'Unknown action'},404);
}
