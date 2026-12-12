const HUB = 'https://nicholasgp.lol';
const CALLBACK = 'https://chat.nicholasgp.lol/api/oauth/ngp/callback';
const hex64 = /^[a-f0-9]{64}$/;
const rand = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2,'0')).join('');
const hash = async value => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,'0')).join('');
const json = (body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const first=(db,sql,...args)=>db.exec(sql,...args).toArray()[0];

export function setupConnectAuth(db) {
  db.exec('CREATE TABLE IF NOT EXISTS connect_subjects (slug TEXT PRIMARY KEY, subject TEXT UNIQUE NOT NULL)');
  db.exec('CREATE TABLE IF NOT EXISTS connect_codes (code TEXT PRIMARY KEY, slug TEXT NOT NULL, subject TEXT NOT NULL, session TEXT NOT NULL, challenge TEXT NOT NULL, expires INTEGER NOT NULL)');
  db.exec('CREATE TRIGGER IF NOT EXISTS connect_account_delete AFTER DELETE ON accounts BEGIN DELETE FROM connect_codes WHERE slug=OLD.slug; DELETE FROM connect_subjects WHERE slug=OLD.slug; END');
}
function consent(slug,state,challenge) {
  const signed=Boolean(slug);
  const form=signed
    ? '<p>Signed in as @'+slug+'. This authorizes Connect to identify your NGP account. It does not share your password or merge accounts.</p><form method="post"><input type="hidden" name="state" value="'+state+'"><input type="hidden" name="challenge" value="'+challenge+'"><button type="submit">Continue to Connect</button></form>'
    : '<p>Sign in on NGP.lol first, then return to Connect and start again.</p><a href="/profiles/">Sign in</a>';
  return new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Connect account / NGP</title><main><h1>Connect your NGP account</h1>'+form+'<p><a href="https://chat.nicholasgp.lol/">Cancel</a></p></main></html>',{
    headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'none'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"}
  });
}
export async function connectAuth(ctx,req,op,readLimited) {
  if(ctx.env.NGP_SSO_ENABLED!=='1'||new URL(req.url).origin!==HUB)return json({error:'Not found'},404);
  if(!ctx.permit(req,'connect-auth:'+op,20))return json({error:'Try again later'},429);
  const db=ctx.sql,now=Date.now();
  if(op==='authorize'){
    if(req.method==='GET'){
      const params=new URL(req.url).searchParams,state=params.get('state')||'',challenge=params.get('challenge')||'';
      if(!hex64.test(state)||!hex64.test(challenge))return json({error:'Invalid request'},400);
      const session=await ctx.session(req);
      const slug=session?.slug;
      return consent(slug&&/^[a-z0-9][a-z0-9_-]{2,23}$/.test(slug)?slug:'',state,challenge);
    }
    if(req.method!=='POST')return json({error:'Method not allowed'},405);
    if(req.headers.get('Origin')!==HUB||!req.headers.get('Content-Type')?.startsWith('application/x-www-form-urlencoded'))return json({error:'Invalid origin'},403);
    const session=await ctx.session(req);
    if(!session)return json({error:'Sign in first'},401);
    let params;
    try{params=new URLSearchParams(new TextDecoder().decode(await readLimited(req,2048)))}catch{return json({error:'Invalid request'},400)}
    const state=params.get('state')||'',challenge=params.get('challenge')||'';
    if(!hex64.test(state)||!hex64.test(challenge))return json({error:'Invalid request'},400);
    const code=rand(),digest=await hash(code);
    // A username is not an identity. Never auto-link two accounts just because their names match.
    db.exec('INSERT OR IGNORE INTO connect_subjects VALUES (?,?)',session.slug,rand());
    const identity=first(db,'SELECT subject FROM connect_subjects WHERE slug=?',session.slug);
    db.exec('DELETE FROM connect_codes WHERE expires<=?',now);
    db.exec('INSERT INTO connect_codes VALUES (?,?,?,?,?,?)',digest,session.slug,identity.subject,session.token,challenge,now+120000);
    const target=new URL(CALLBACK);target.searchParams.set('state',state);target.searchParams.set('code',code);
    return new Response(null,{status:303,headers:{Location:target.href,'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
  }
  if(op!=='redeem'||req.method!=='POST')return json({error:'Not found'},404);
  if(req.headers.has('Origin')||!req.headers.get('Content-Type')?.startsWith('application/json'))return json({error:'Invalid request'},403);
  let body;
  try{body=JSON.parse(new TextDecoder().decode(await readLimited(req,2048)))}catch{return json({error:'Invalid request'},400)}
  if(typeof body?.code!=='string'||typeof body?.verifier!=='string'||!hex64.test(body.code)||!hex64.test(body.verifier))return json({error:'Invalid proof'},400);
  const [digest,challenge]=await Promise.all([hash(body.code),hash(body.verifier)]);
  // Consume only after matching the proof and the original, still-live hub session.
  const identity=first(db,'DELETE FROM connect_codes WHERE code=? AND challenge=? AND expires>? AND EXISTS(SELECT 1 FROM sessions s WHERE s.token=connect_codes.session AND s.slug=connect_codes.slug AND s.expires>?) AND EXISTS(SELECT 1 FROM connect_subjects i JOIN accounts a ON a.slug=i.slug WHERE i.slug=connect_codes.slug AND i.subject=connect_codes.subject) RETURNING subject',digest,challenge,now,now);
  if(!identity)return json({error:'Expired or invalid code'},403);
  return json({subject:identity.subject});
}
