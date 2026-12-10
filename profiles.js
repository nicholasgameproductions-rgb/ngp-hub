const slugPattern=/^[a-z0-9][a-z0-9_-]{2,23}$/;
const keyPattern=/^[a-f0-9]{64}$/;
const reserved=new Set(['home','play','projects','server','music','tools','workspace','updates','profiles','account','accounts','login','register','dashboard','api','assets','favicon','robots','sitemap','nicholasgp','nicholas','ngp','admin','administrator','staff','support','owner','moderator','official','system','root']);
const json=(data,status=200,cookie)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...(cookie?{'Set-Cookie':cookie}:{})}});
const randomKey=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
const DAY=86400000;
const sessionCookie=(token,age=30*86400)=>'__Host-ngp_session='+token+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+age;
export const validUsername=id=>typeof id==='string'&&slugPattern.test(id)&&!reserved.has(id);
export const validPassword=value=>typeof value==='string'&&value.length>=12&&value.length<=128;
async function passwordHash(password,salt){
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);
 const result=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:new TextEncoder().encode(salt),iterations:100000},key,256);
 return Array.from(new Uint8Array(result),x=>x.toString(16).padStart(2,'0')).join('');
}
function equal(a,b){if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0;}
function clean(value,max){return typeof value==='string'&&value.length<=max&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(value)?value.trim():null;}
function image(value,max){return value===''||typeof value==='string'&&value.length<=max&&/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value);}
export function validateProfile(p){
  if(!p||typeof p!=='object'||typeof p.slug!=='string'||!slugPattern.test(p.slug)||reserved.has(p.slug))return null;
  const name=clean(p.name,40),bio=clean(p.bio,400);
  if(!name||bio===null||!image(p.avatar,80000)||!image(p.background,200000))return null;
  if(!/^#[0-9a-f]{6}$/i.test(p.accent)||!/^#[0-9a-f]{6}$/i.test(p.color)||!['rain','snow','off'].includes(p.weather)||!['glass','solid','minimal'].includes(p.layout))return null;
  if(!Array.isArray(p.songs)||p.songs.length>2||new Set(p.songs).size!==p.songs.length||p.songs.some(id=>typeof id!=='string'||!/^track-(?:0[1-9]|[1-9][0-9]|1[0-3][0-9]|14[0-5])$/.test(id)))return null;
  if(!Array.isArray(p.links)||p.links.length>12)return null;
  const links=[],seen=new Set();
  for(const link of p.links){
    const label=clean(link?.label,48);
    try{
      const url=new URL(link.url);
      if(!label||url.protocol!=='https:'||url.username||url.password||!url.hostname.includes('.')||url.href.length>400||seen.has(url.href))return null;
      seen.add(url.href);
      const item={label,url:url.href};
      if(link.description!==undefined){const d=clean(link.description,100);if(d===null)return null;if(d)item.description=d;}
      if(link.featured!==undefined){if(typeof link.featured!=='boolean')return null;if(link.featured)item.featured=true;}
      links.push(item);
    }catch{return null;}
  }
  const output={slug:p.slug,name,bio,avatar:p.avatar,background:p.background,accent:p.accent,color:p.color,weather:p.weather,layout:p.layout,songs:p.songs,links};
  // Optional settings preserve old profiles and older clients.
  if(p.appearance!==undefined){
    const a=p.appearance;
    if(!a||!['cards','icons','pills'].includes(a.linkStyle)||!['center','left'].includes(a.align)||!['circle','rounded','square'].includes(a.avatarShape)||
      !Number.isInteger(a.opacity)||a.opacity<35||a.opacity>100||!Number.isInteger(a.wallpaperDim)||a.wallpaperDim<0||a.wallpaperDim>85||
      !Number.isInteger(a.volume)||a.volume<0||a.volume>100||typeof a.entry!=='boolean'||typeof a.reactive!=='boolean')return null;
    output.appearance={linkStyle:a.linkStyle,align:a.align,avatarShape:a.avatarShape,opacity:a.opacity,wallpaperDim:a.wallpaperDim,volume:a.volume,entry:a.entry,reactive:a.reactive};
  }
  return output;
}
async function digest(value){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),x=>x.toString(16).padStart(2,'0')).join('');}
async function body(req,max=310000){
  const reader=req.body?.getReader();if(!reader)throw Error('Missing body');
  let size=0,value='';const decoder=new TextDecoder();
  while(true){const chunk=await reader.read();if(chunk.done)break;size+=chunk.value.byteLength;if(size>max){await reader.cancel();throw Error('Too large');}value+=decoder.decode(chunk.value,{stream:true});}
  return JSON.parse(value+decoder.decode());
}
export class Profiles{
  constructor(state,env){
    this.sql=state.storage.sql;this.env=env;this.limits=new Map();
    this.sql.exec('CREATE TABLE IF NOT EXISTS profiles (slug TEXT PRIMARY KEY, secret TEXT NOT NULL, data TEXT NOT NULL, updated INTEGER NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS reports (slug TEXT PRIMARY KEY, count INTEGER NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS accounts (slug TEXT PRIMARY KEY, salt TEXT NOT NULL, password TEXT NOT NULL, recovery TEXT NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, slug TEXT NOT NULL, expires INTEGER NOT NULL)');
    this.sql.exec('CREATE INDEX IF NOT EXISTS sessions_slug ON sessions(slug)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS auth_limits (bucket TEXT PRIMARY KEY, count INTEGER NOT NULL, expires INTEGER NOT NULL)');
  }
  row(slug){return this.sql.exec('SELECT * FROM profiles WHERE slug=?',slug).toArray()[0];}
  permit(req,kind,max){
    const now=Date.now(),key=kind+':'+(req.headers.get('CF-Connecting-IP')||'unknown');
    for(const [k,v] of this.limits)if(v.until<=now)this.limits.delete(k);
    if(!this.limits.has(key)){if(this.limits.size>=5000)return false;this.limits.set(key,{until:now+3600000,count:0});}
    return ++this.limits.get(key).count<=max;
  }
  permitAccount(id,op){
    const now=Date.now(),bucket=op+':'+id;
    this.sql.exec('DELETE FROM auth_limits WHERE expires<=?',now);
    const count=this.sql.exec('SELECT count FROM auth_limits WHERE bucket=?',bucket).toArray()[0]?.count||0;
    if(count>=30)return false;
    if(!count&&this.sql.exec('SELECT COUNT(*) AS n FROM auth_limits').one().n>=10000)return false;
    this.sql.exec('INSERT INTO auth_limits VALUES (?,1,?) ON CONFLICT(bucket) DO UPDATE SET count=count+1',bucket,now+15*60000);
    return true;
  }
  account(id){return this.sql.exec('SELECT * FROM accounts WHERE slug=?',id).toArray()[0];}
  async session(req){
    const token=(req.headers.get('Cookie')||'').split(';').map(v=>v.trim()).find(v=>v.startsWith('__Host-ngp_session='))?.slice('__Host-ngp_session='.length);
    if(!token||!keyPattern.test(token))return null;
    const key=await digest(token);
    const row=this.sql.exec('SELECT * FROM sessions WHERE token=? AND expires>?',key,Date.now()).toArray()[0];
    return row&&this.account(row.slug)?row:null;
  }
  async newSession(id,recovery,expectedPassword){
    const token=randomKey(),secret=await digest(token),now=Date.now();
    if(this.account(id)?.password!==expectedPassword)return json({error:'Account changed. Log in again.'},409);
    this.sql.exec('DELETE FROM sessions WHERE expires<=?',now);
    this.sql.exec('DELETE FROM sessions WHERE slug=? AND token NOT IN (SELECT token FROM sessions WHERE slug=? ORDER BY expires DESC LIMIT 9)',id,id);
    this.sql.exec('INSERT INTO sessions VALUES (?,?,?)',secret,id,now+30*DAY);
    return json({username:id,hasProfile:Boolean(this.row(id)),...(recovery?{recovery}:{})},200,sessionCookie(token));
  }
  async auth(req,op){
    if(op==='me'&&req.method==='GET'){
      const s=await this.session(req);
      return json({username:s?.slug||null,hasProfile:Boolean(s&&this.row(s.slug))});
    }
    if(req.method!=='POST')return json({error:'Method not allowed'},405);
    if(req.headers.get('Origin')!==new URL(req.url).origin)return json({error:'Origin not allowed'},403);
    if(op==='logout'){
      const s=await this.session(req);if(s)this.sql.exec('DELETE FROM sessions WHERE token=?',s.token);
      return json({ok:true},200,sessionCookie('',0));
    }
    if(!['register','login','recover','password'].includes(op))return json({error:'Not found'},404);
    if(!req.headers.get('Content-Type')?.startsWith('application/json'))return json({error:'JSON required'},415);
    if(!this.permit(req,'auth:'+op,op==='register'?5:20))return json({error:'Too many attempts. Try again later.'},429);
    let p;try{p=await body(req,4096);}catch{return json({error:'Invalid request'},400);}
    if(!p||typeof p!=='object')return json({error:'Invalid request'},400);
    const id=typeof p.username==='string'?p.username.trim().toLowerCase():'';
    if(!validUsername(id)||!validPassword(p.password))return json({error:'Use a valid username and a password of 12–128 characters.'},400);
    if(op==='register'){
      if(this.account(id))return json({error:'Username is already taken'},409);
      const old=this.row(id);
      if(old&&(!keyPattern.test(p.editKey||'')||!equal(await digest(p.editKey),old.secret)))return json({error:'This profile already exists. Enter its original edit key to claim it.'},409);
      const salt=randomKey(),recovery=randomKey();
      const password=await passwordHash(p.password,salt),recoveryHash=await digest(recovery);
      // Recheck after asynchronous hashing before claiming the name.
      if(this.account(id))return json({error:'Username is already taken'},409);
      const latest=this.row(id);
      if((latest?.secret||null)!==(old?.secret||null))return json({error:'Profile changed. Try again.'},409);
      if(this.sql.exec('SELECT COUNT(*) AS n FROM accounts').one().n>=1000)return json({error:'Account capacity reached'},503);
      this.sql.exec('INSERT INTO accounts VALUES (?,?,?,?)',id,salt,password,recoveryHash);
      if(latest)this.sql.exec('UPDATE profiles SET secret=? WHERE slug=?','account',id);
      return this.newSession(id,recovery,password);
    }
    const account=this.account(id);
    if((op==='login'||op==='recover')&&!this.permitAccount(id,op))return json({error:'Too many attempts. Try again later.'},429);
    if(op==='login'){
      const computed=await passwordHash(p.password,account?.salt||'0'.repeat(64));
      if(!account||!equal(computed,account.password))return json({error:'Incorrect username or password'},401);
      this.sql.exec('DELETE FROM auth_limits WHERE bucket=?','login:'+id);
      if(this.account(id)?.password!==account.password)return json({error:'Account changed. Try again.'},409);
      return this.newSession(id,undefined,account.password);
    }
    if(op==='recover'){
      if(!account||!keyPattern.test(p.recovery||'')||!equal(await digest(p.recovery),account.recovery))return json({error:'Invalid recovery key'},403);
    }else{
      const s=await this.session(req);
      if(!account||s?.slug!==id||typeof p.current!=='string'||p.current.length>128||!equal(await passwordHash(p.current,account.salt),account.password))return json({error:'Current password is incorrect'},403);
    }
    const salt=randomKey(),recovery=randomKey(),password=await passwordHash(p.password,salt),recoveryHash=await digest(recovery);
    if(this.account(id)?.password!==account.password)return json({error:'Account changed. Try again.'},409);
    this.sql.exec('UPDATE accounts SET salt=?,password=?,recovery=? WHERE slug=?',salt,password,recoveryHash,id);
    this.sql.exec('DELETE FROM sessions WHERE slug=?',id);
    return this.newSession(id,recovery,password);
  }
  async fetch(req){
    const u=new URL(req.url);
    if(u.pathname.startsWith('/api/account/'))return this.auth(req,u.pathname.slice('/api/account/'.length));
    // /api/profiles/<username>[/report]
    const parts=u.pathname.split('/').filter(Boolean),id=parts[2]||'',op=parts[3]||'';
    const token=(req.headers.get('Authorization')||'').replace(/^Bearer /,'');
    const admin=this.env.GUESTBOOK_ADMIN_TOKEN;
    const isAdmin=async()=>typeof admin==='string'&&admin.length>=24&&token.length<=512&&await digest(token)===await digest(admin);
    if(req.method==='GET'&&id==='admin'){
      if(!await isAdmin())return json({error:'Not authorized'},403);
      return json({reports:this.sql.exec('SELECT slug,count FROM reports ORDER BY count DESC LIMIT 100').toArray()});
    }
    if(!slugPattern.test(id)||parts.length>4)return json({error:'Profile not found'},404);
    if(req.method==='GET'&&!op){const row=this.row(id);return row?json({profile:JSON.parse(row.data)}):json({error:'Profile not found'},404);}
    if(req.headers.get('Origin')!==u.origin)return json({error:'Origin not allowed'},403);
    if(!validUsername(id)&&!this.row(id))return json({error:'Reserved username'},400);
    if(op==='report'&&req.method==='POST'){
      if(!this.permit(req,'report',8))return json({error:'Try again later'},429);
      if(!this.row(id))return json({error:'Profile not found'},404);
      this.sql.exec('INSERT INTO reports VALUES (?,1) ON CONFLICT(slug) DO UPDATE SET count=count+1',id);
      return json({ok:true});
    }
    if(op)return json({error:'Not found'},404);
    const session=await this.session(req),account=this.account(id),owner=session?.slug===id;
    if(req.method==='DELETE'){
      const row=this.row(id);
      const adminAllowed=await isAdmin();
      if(!row||(!adminAllowed&&!(account?owner&& (await this.session(req))?.slug===id:keyPattern.test(token)&&equal(await digest(token),row.secret))))return json({error:'Not authorized'},403);
      if(!adminAllowed&&Boolean(this.account(id))!==Boolean(account))return json({error:'Account changed'},409);
      this.sql.exec('DELETE FROM profiles WHERE slug=?',id);this.sql.exec('DELETE FROM reports WHERE slug=?',id);
      return json({ok:true});
    }
    if(!['POST','PUT'].includes(req.method))return json({error:'Method not allowed'},405);
    if(account&&!owner)return json({error:'Log in to your own account first'},401);
    if(!account&&(req.method==='POST'||!keyPattern.test(token)))return json({error:'Create an account or claim an existing profile first'},401);
    if(!req.headers.get('Content-Type')?.startsWith('application/json'))return json({error:'JSON required'},415);
    if(!this.permit(req,req.method,req.method==='POST'?5:100))return json({error:'Too many requests; try later'},429);
    let p;try{p=validateProfile(await body(req));}catch{return json({error:'Invalid or oversized profile'},400);}
    if(!p||p.slug!==id)return json({error:'Check your username, images, links and songs'},400);
    const secret=account?'account':await digest(token);
    if(account&&(await this.session(req))?.slug!==id)return json({error:'Session expired'},401);
    const row=this.row(id),now=Date.now();
    if(Boolean(this.account(id))!==Boolean(account))return json({error:'Account changed. Reload and try again.'},409);
    if(req.method==='POST'){
      if(row)return json({error:'Username already taken'},409);
      if(this.sql.exec('SELECT COUNT(*) AS n FROM profiles').one().n>=1000)return json({error:'Profile capacity reached'},503);
      this.sql.exec('INSERT INTO profiles VALUES (?,?,?,?)',id,secret,JSON.stringify(p),now);
    }else{
      if(!row||(!account&&!equal(row.secret,secret)))return json({error:'Wrong edit key'},403);
      this.sql.exec('UPDATE profiles SET data=?,updated=? WHERE slug=?',JSON.stringify(p),now,id);
    }
    return json({profile:p},req.method==='POST'?201:200);
  }
}
export function profiles(req,env){return env.PROFILES?env.PROFILES.get(env.PROFILES.idFromName('public')).fetch(req):json({error:'Profile service unavailable'},503);}
