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

const get=(db,q,...a)=>db.exec(q,...a).toArray()[0];
const rows=(db,q,...a)=>db.exec(q,...a).toArray();
const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
const hex=/^[a-f0-9]{64}$/;
const origin='https://ngp-hub.nicholasgameproductions.workers.dev',callback='/api/account/features/discord-callback';
async function digest(s){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,'0')).join('');}
function config(ctx,req){const base=ctx.env.DISCORD_ORIGIN||origin;if(new URL(req.url).origin!==base||!validDiscordId(ctx.env.DISCORD_CLIENT_ID)||!ctx.env.DISCORD_CLIENT_SECRET)return null;return {id:ctx.env.DISCORD_CLIENT_ID,secret:ctx.env.DISCORD_CLIENT_SECRET,redirect:base+callback};}
export function authorizationURL(c,state){const url=new URL('https://discord.com/oauth2/authorize');url.search=new URLSearchParams({client_id:c.id,response_type:'code',redirect_uri:c.redirect,scope:'identify',state,prompt:'consent'}).toString();return url.href;}
export function setupDiscord(db){
 db.exec('CREATE TABLE IF NOT EXISTS discord_links (slug TEXT PRIMARY KEY, discord_id TEXT NOT NULL UNIQUE)');
 db.exec('CREATE TABLE IF NOT EXISTS discord_oauth (state TEXT PRIMARY KEY, slug TEXT NOT NULL, binding TEXT NOT NULL, browser TEXT NOT NULL, expires INTEGER NOT NULL)');
 db.exec('CREATE TABLE IF NOT EXISTS discord_live (discord_id TEXT PRIMARY KEY, username TEXT NOT NULL, status TEXT NOT NULL, activity TEXT NOT NULL, expires INTEGER NOT NULL)');
}
function resultPage(ok){return new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>NGP Discord</title><body style="background:#151517;color:#eee;font:16px system-ui;padding:32px"><h1>'+(ok?'Discord connected':'Connection unsuccessful')+'</h1><p>'+(ok?'Return to NGP Hub and select Refresh connection.':'Return to NGP Hub and try connecting again.')+'</p></body></html>',{status:ok?200:400,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",'Set-Cookie':'__Host-ngp_discord_flow=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0'}});}
export async function discordCallback(ctx,req){
 if(req.method!=='GET')return json({error:'Method not allowed'},405);
 const c=config(ctx,req),u=new URL(req.url),state=u.searchParams.get('state')||'',code=u.searchParams.get('code')||'';
 if(!c||!hex.test(state)||!code||code.length>512)return resultPage(false);
 const flow=get(ctx.sql,'SELECT * FROM discord_oauth WHERE state=? AND expires>?',state,Date.now());
 const browser=(req.headers.get('Cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('__Host-ngp_discord_flow='))?.split('=')[1]||'';
 if(!flow||!hex.test(browser)||await digest(browser)!==flow.browser)return resultPage(false);
 async function authorized(){return flow.slug==='@home'?typeof ctx.env.GUESTBOOK_ADMIN_TOKEN==='string'&&await digest(ctx.env.GUESTBOOK_ADMIN_TOKEN)===flow.binding:(await ctx.session(req))?.token===flow.binding;}
 if(!await authorized())return resultPage(false);
 if(!ctx.sql.exec('DELETE FROM discord_oauth WHERE state=? RETURNING state',state).toArray().length)return resultPage(false);
 try{
  const response=await fetch('https://discord.com/api/v10/oauth2/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:c.id,client_secret:c.secret,grant_type:'authorization_code',code,redirect_uri:c.redirect}),redirect:'error',signal:AbortSignal.timeout(8000)});
  if(!response.ok)return resultPage(false);const t=await response.json();if(typeof t.access_token!=='string'||t.token_type?.toLowerCase()!=='bearer')return resultPage(false);
  const user=await fetch('https://discord.com/api/v10/users/@me',{headers:{Authorization:'Bearer '+t.access_token},redirect:'error',signal:AbortSignal.timeout(8000)});
  if(!user.ok)return resultPage(false);const data=await user.json();if(!validDiscordId(data.id)||!await authorized())return resultPage(false);
  const used=get(ctx.sql,'SELECT slug FROM discord_links WHERE discord_id=?',data.id);if(used&&used.slug!==flow.slug)return resultPage(false);
  ctx.sql.exec('INSERT INTO discord_links VALUES (?,?) ON CONFLICT(slug) DO UPDATE SET discord_id=excluded.discord_id',flow.slug,data.id);
  return resultPage(true);
 }catch{return resultPage(false);}
}
export async function publicDiscord(ctx,slug){
 const link=get(ctx.sql,'SELECT discord_id FROM discord_links WHERE slug=?',slug);if(!link)return json({linked:false});
 const p=get(ctx.sql,'SELECT username,status,activity FROM discord_live WHERE discord_id=? AND expires>?',link.discord_id,Date.now());
 return json({linked:true,presence:p?{username:p.username,status:p.status,activity:JSON.parse(p.activity)}:null});
}
export async function manageDiscord(ctx,req,slug,action,session=null){
 const db=ctx.sql,method=req.method,c=config(ctx,req);
 if(action==='status'&&method==='GET'){const link=get(db,'SELECT discord_id FROM discord_links WHERE slug=?',slug);return json({linked:link?.discord_id||null,enabled:Boolean(c)});}
 if(method!=='POST')return json({error:'Method not allowed'},405);
 if(req.headers.get('Origin')!==new URL(req.url).origin)return json({error:'Not allowed'},403);
 if(!ctx.permit(req,'discord-link',30))return json({error:'Try again later'},429);
 if(session&&(await ctx.session(req))?.token!==session.token)return json({error:'Session expired'},401);
 if(action==='unlink'){db.exec('DELETE FROM discord_links WHERE slug=?',slug);db.exec('DELETE FROM discord_oauth WHERE slug=?',slug);return json({ok:true});}
 if(action!=='start')return json({error:'Unknown action'},404);
 if(!c)return json({error:'Discord connection is not configured'},503);
 const state=random(),browser=random(),browserHash=await digest(browser),binding=session?.token||await digest(ctx.env.GUESTBOOK_ADMIN_TOKEN);
 if(session&&(await ctx.session(req))?.token!==session.token)return json({error:'Session expired'},401);
 db.exec('DELETE FROM discord_oauth WHERE expires<=? OR slug=?',Date.now(),slug);
 db.exec('INSERT INTO discord_oauth VALUES (?,?,?,?,?)',state,slug,binding,browserHash,Date.now()+600000);
 const res=json({url:authorizationURL(c,state)});res.headers.set('Set-Cookie','__Host-ngp_discord_flow='+browser+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=600');return res;
}
export function validateSnapshot(p){
 if(!p||!validDiscordId(p.id)||!['online','idle','dnd','offline'].includes(p.status))return null;
 const username=clean(p.username,80);if(!username)return null;
 let activity=null;if(p.status!=='offline'&&p.activity&&['playing','listening'].includes(p.activity.type)&&clean(p.activity.name)){activity={type:p.activity.type,name:clean(p.activity.name),detail:p.activity.type==='listening'?clean(p.activity.detail):''};}
 return {id:p.id,username,status:p.status,activity};
}
export async function discordBridge(ctx,req){
 const secret=ctx.env.DISCORD_BRIDGE_SECRET,provided=(req.headers.get('Authorization')||'').replace(/^Bearer /,'');
 if(typeof secret!=='string'||secret.length<32||provided.length!==secret.length||await digest(provided)!==await digest(secret))return json({error:'Not authorized'},403);
 if(!ctx.permit(req,'discord-bridge',2400))return json({error:'Rate limited'},429);
 const db=ctx.sql;
 if(req.method==='GET')return json({ids:rows(db,'SELECT DISTINCT discord_id FROM discord_links ORDER BY discord_id LIMIT 1001').map(x=>x.discord_id)});
 if(req.method!=='POST'||!req.headers.get('Content-Type')?.startsWith('application/json'))return json({error:'Invalid request'},400);
 try{const reader=req.body?.getReader();if(!reader)throw Error();let raw='',size=0;const decoder=new TextDecoder();try{while(true){const chunk=await reader.read();if(chunk.done)break;size+=chunk.value.byteLength;if(size>180000){await reader.cancel();throw Error();}raw+=decoder.decode(chunk.value,{stream:true});}raw+=decoder.decode();}finally{reader.releaseLock();}
 const data=JSON.parse(raw);if(!Array.isArray(data)||data.length>1001)return json({error:'Invalid snapshot'},400);
 const now=Date.now();db.exec('DELETE FROM discord_live WHERE expires<=?',now);
 for(const value of data){const p=validateSnapshot(value);if(!p||!get(db,'SELECT slug FROM discord_links WHERE discord_id=?',p.id))continue;db.exec('INSERT INTO discord_live VALUES (?,?,?,?,?) ON CONFLICT(discord_id) DO UPDATE SET username=excluded.username,status=excluded.status,activity=excluded.activity,expires=excluded.expires',p.id,p.username,p.status,JSON.stringify(p.activity),now+75000);}
 return json({ok:true});
 }catch{return json({error:'Invalid snapshot'},400);}
}
