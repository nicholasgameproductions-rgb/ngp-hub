const slugPattern=/^[a-z0-9][a-z0-9_-]{2,23}$/;
const keyPattern=/^[a-f0-9]{64}$/;
const reserved=new Set(['nicholasgp','nicholas','ngp','admin','administrator','staff','support','owner','moderator','official','system','root']);
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
function clean(value,max){return typeof value==='string'&&value.length<=max&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(value)?value.trim():null;}
function image(value,max){return value===''||typeof value==='string'&&value.length<=max&&/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value);}
export function validateProfile(p){
  if(!p||typeof p!=='object'||typeof p.slug!=='string'||!slugPattern.test(p.slug)||reserved.has(p.slug))return null;
  const name=clean(p.name,40),bio=clean(p.bio,400);
  if(!name||bio===null||!image(p.avatar,80000)||!image(p.background,200000))return null;
  if(!/^#[0-9a-f]{6}$/i.test(p.accent)||!/^#[0-9a-f]{6}$/i.test(p.color)||!['rain','snow','off'].includes(p.weather)||!['glass','solid','minimal'].includes(p.layout))return null;
  if(!Array.isArray(p.songs)||p.songs.length>2||new Set(p.songs).size!==p.songs.length||p.songs.some(id=>typeof id!=='string'||!/^track-(?:0[1-9]|[1-9][0-9]|1[0-3][0-9]|14[0-5])$/.test(id)))return null;
  if(!Array.isArray(p.links)||p.links.length>6)return null;
  const links=[];
  for(const link of p.links){
    const label=clean(link?.label,32);
    try{const url=new URL(link.url);if(!label||url.protocol!=='https:'||url.username||url.password||url.href.length>400)return null;links.push({label,url:url.href});}catch{return null;}
  }
  return {slug:p.slug,name,bio,avatar:p.avatar,background:p.background,accent:p.accent,color:p.color,weather:p.weather,layout:p.layout,songs:p.songs,links};
}
async function digest(value){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),x=>x.toString(16).padStart(2,'0')).join('');}
async function body(req){
  const reader=req.body?.getReader();if(!reader)throw Error('Missing body');
  let size=0,value='';const decoder=new TextDecoder();
  while(true){const chunk=await reader.read();if(chunk.done)break;size+=chunk.value.byteLength;if(size>310000){await reader.cancel();throw Error('Too large');}value+=decoder.decode(chunk.value,{stream:true});}
  return JSON.parse(value+decoder.decode());
}
export class Profiles{
  constructor(state,env){
    this.sql=state.storage.sql;this.env=env;this.limits=new Map();
    this.sql.exec('CREATE TABLE IF NOT EXISTS profiles (slug TEXT PRIMARY KEY, secret TEXT NOT NULL, data TEXT NOT NULL, updated INTEGER NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS reports (slug TEXT PRIMARY KEY, count INTEGER NOT NULL)');
  }
  row(slug){return this.sql.exec('SELECT * FROM profiles WHERE slug=?',slug).toArray()[0];}
  permit(req,kind,max){
    const now=Date.now(),key=kind+':'+(req.headers.get('CF-Connecting-IP')||'unknown');
    for(const [k,v] of this.limits)if(v.until<=now)this.limits.delete(k);
    if(!this.limits.has(key)){if(this.limits.size>=5000)return false;this.limits.set(key,{until:now+3600000,count:0});}
    return ++this.limits.get(key).count<=max;
  }
  async fetch(req){
    const u=new URL(req.url);
    // /api/profiles/<username>[/report]
    const parts=u.pathname.split('/').filter(Boolean),id=parts[2]||'',op=parts[3]||'';
    const token=(req.headers.get('Authorization')||'').replace(/^Bearer /,'');
    const admin=this.env.GUESTBOOK_ADMIN_TOKEN;
    const isAdmin=async()=>typeof admin==='string'&&admin.length>=24&&token.length<=512&&await digest(token)===await digest(admin);
    if(req.method==='GET'&&id==='admin'){
      if(!await isAdmin())return json({error:'Not authorized'},403);
      return json({reports:this.sql.exec('SELECT slug,count FROM reports ORDER BY count DESC LIMIT 100').toArray()});
    }
    if(!slugPattern.test(id)||reserved.has(id)||parts.length>4)return json({error:'Profile not found or reserved username'},404);
    if(req.method==='GET'&&!op){const row=this.row(id);return row?json({profile:JSON.parse(row.data)}):json({error:'Profile not found'},404);}
    if(req.headers.get('Origin')!==u.origin)return json({error:'Origin not allowed'},403);
    if(op==='report'&&req.method==='POST'){
      if(!this.permit(req,'report',8))return json({error:'Try again later'},429);
      if(!this.row(id))return json({error:'Profile not found'},404);
      this.sql.exec('INSERT INTO reports VALUES (?,1) ON CONFLICT(slug) DO UPDATE SET count=count+1',id);
      return json({ok:true});
    }
    if(op)return json({error:'Not found'},404);
    if(req.method==='DELETE'){
      const row=this.row(id);
      if(!row||(!await isAdmin()&&(!keyPattern.test(token)||await digest(token)!==row.secret)))return json({error:'Not authorized'},403);
      this.sql.exec('DELETE FROM profiles WHERE slug=?',id);this.sql.exec('DELETE FROM reports WHERE slug=?',id);
      return json({ok:true});
    }
    if(!['POST','PUT'].includes(req.method))return json({error:'Method not allowed'},405);
    if(!keyPattern.test(token))return json({error:'Invalid edit key'},401);
    if(!req.headers.get('Content-Type')?.startsWith('application/json'))return json({error:'JSON required'},415);
    if(!this.permit(req,req.method,req.method==='POST'?5:100))return json({error:'Too many requests; try later'},429);
    let p;try{p=validateProfile(await body(req));}catch{return json({error:'Invalid or oversized profile'},400);}
    if(!p||p.slug!==id)return json({error:'Check your username, images, links and songs'},400);
    const secret=await digest(token),row=this.row(id),now=Date.now();
    if(req.method==='POST'){
      if(row)return json({error:'Username already taken'},409);
      if(this.sql.exec('SELECT COUNT(*) AS n FROM profiles').one().n>=1000)return json({error:'Profile capacity reached'},503);
      this.sql.exec('INSERT INTO profiles VALUES (?,?,?,?)',id,secret,JSON.stringify(p),now);
    }else{
      if(!row||row.secret!==secret)return json({error:'Wrong edit key'},403);
      this.sql.exec('UPDATE profiles SET data=?,updated=? WHERE slug=?',JSON.stringify(p),now,id);
    }
    return json({profile:p},req.method==='POST'?201:200);
  }
}
export function profiles(req,env){return env.PROFILES?env.PROFILES.get(env.PROFILES.idFromName('public')).fetch(req):json({error:'Profile service unavailable'},503);}
