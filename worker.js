const BASE='https://topeaglerservers.com/api/status/';
const identifiers=['nicholasgp.englishisfun.site','nicholasgp','nicholasgp.eagler.host'];
const repos='https://api.github.com/users/nicholasgameproductions-rgb/repos?sort=pushed&direction=desc&per_page=30';
const allowed=new Set(['ngpclientfr','nicholasSMPstatus','ngp-typing-svg','Eagler1.12ngp','eaglerubg','ngp-hub']);
const headers={'X-Content-Type-Options':'nosniff','Cache-Control':'no-store'};
const num=x=>x===null||x===undefined||x===''?null:Number.isFinite(Number(x))?Number(x):null;
export function normalizeStatus(data,id,now=Date.now()){
 const s=data?.server;
 if(data?.success===false||!s||typeof s.online!=='boolean')throw Error('Invalid status payload');
 const timestamp=s.lastChecked??data.timestamp??null;
 const time=timestamp===null?NaN:new Date(timestamp).getTime();
 if(Number.isFinite(time)&&now-time>180000)throw Error('Status provider returned old data');
 return {success:true,source:id,timestamp,server:{online:s.online,players:{online:num(s.players?.online),max:num(s.players?.max)},ping:{time:num(typeof s.ping==='object'?s.ping?.time:s.ping)},version:typeof s.version==='string'?s.version:null,lastChecked:s.lastChecked??null}};
}
async function getJSON(url,fetcher=fetch){
 const r=await fetcher(url,{headers:{Accept:'application/json','User-Agent':'NicholasSMP-Status/6.0'},signal:AbortSignal.timeout(4500)});
 if(!r.ok)throw Error('HTTP '+r.status);
 return r.json();
}
export async function queryStatus(fetcher=fetch){
 const failures=[];
 for(const id of identifiers){try{return normalizeStatus(await getJSON(BASE+encodeURIComponent(id),fetcher),id)}catch(e){failures.push({source:id,reason:String(e.message||e).slice(0,100)})}}
 return {success:false,error:'Status provider unavailable',attempts:failures};
}
export default {async fetch(request,env,ctx){
 const url=new URL(request.url);
 if(!url.pathname.startsWith('/api/'))return env.ASSETS.fetch(request);
 if(request.method!=='GET')return new Response('Method not allowed',{status:405,headers:{Allow:'GET'}});
 if(url.pathname==='/api/health')return Response.json({ok:true,service:'ngp-hub',version:'1.4.0'}, {headers});
 if(url.pathname==='/api/intro-audio'){
   try {
     // An authorized, owner-supplied full track takes precedence over the official preview.
     const asset=await env.ASSETS.fetch(new Request(url.origin+'/audio/i-love-u.mp3',{method:'HEAD'}));
     if(asset.ok&&/^audio\//i.test(asset.headers.get('content-type')||''))return Response.redirect(url.origin+'/audio/i-love-u.mp3',302);
   } catch {}
   try {
     const data=await getJSON('https://itunes.apple.com/lookup?id=1848468354&country=US');
     const track=data?.results?.find(t=>String(t.trackId)==='1848468354');
     if(!track?.previewUrl)throw Error('No official preview');
     const preview=new URL(track.previewUrl);
     if(preview.protocol!=='https:'||!/(^|\.)(apple\.com|itunes\.apple\.com|mzstatic\.com)$/i.test(preview.hostname))throw Error('Unrecognized preview host');
     return new Response(null,{status:302,headers:{Location:preview.href,'Cache-Control':'public,max-age=900'}});
   } catch {return Response.json({error:'Official preview unavailable',listen:'https://music.apple.com/us/song/1848468354'},{status:503,headers});}
 }
 if(url.pathname==='/api/status'){
   const cache=globalThis.caches?.default, key=new Request(url.origin+'/api/status');
   if(cache&&!url.searchParams.has('refresh')){try{const r=await cache.match(key);if(r)return r}catch{}}
   const data=await queryStatus();
   if(!data.success)return Response.json(data,{status:502,headers});
   const response=Response.json(data,{headers:{...headers,'Cache-Control':'public, max-age=20'}});
   if(cache&&ctx?.waitUntil)ctx.waitUntil(cache.put(key,response.clone()).catch(()=>{}));
   return response;
 }
 if(url.pathname==='/api/repos'){
   try{const data=await getJSON(repos);if(!Array.isArray(data))throw Error('Unexpected response');return Response.json(data.filter(r=>allowed.has(r.name)&&!r.private).map(r=>({name:r.name,description:r.description,pushed_at:r.pushed_at,private:false})),{headers:{...headers,'Cache-Control':'public,max-age=180'}})}catch{return Response.json({success:false,error:'GitHub unavailable'},{status:502,headers})}
 }
 return Response.json({error:'Not found'},{status:404,headers});
}};
