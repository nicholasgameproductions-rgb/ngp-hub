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
 if(request.method!=='GET'&&!(request.method==='HEAD'&&url.pathname==='/api/intro-audio'))return new Response('Method not allowed',{status:405,headers:{Allow:'GET'}});
 if(url.pathname==='/api/health')return Response.json({ok:true,service:'ngp-hub',version:'2.0.0'}, {headers});
 if(url.pathname==='/api/intro-audio'){
   const sources=[
     'https://raw.githubusercontent.com/nicholasgameproductions-rgb/ngpclientfr/main/music/track-145.ogg',
     'https://cdn.jsdelivr.net/gh/nicholasgameproductions-rgb/ngpclientfr@main/music/track-145.ogg',
     'https://nicholasgameproductions-rgb.github.io/ngpclientfr/music/track-145.ogg'
   ];
   const range=request.headers.get('Range');
   for(const source of sources){
     try{
       const upstream=await fetch(source,{method:request.method,headers:range?{Range:range}:{},signal:AbortSignal.timeout(10000)});
       if(upstream.status!==200&&upstream.status!==206){upstream.body?.cancel();continue}
       const type=upstream.headers.get('Content-Type')||'';
       if(/text\/html|application\/json/i.test(type)){upstream.body?.cancel();continue}
       const responseHeaders=new Headers({'Content-Type':'audio/ogg','Cache-Control':'public, max-age=3600','X-Content-Type-Options':'nosniff'});
       for(const key of ['Content-Length','Content-Range','Accept-Ranges','ETag','Last-Modified']){const v=upstream.headers.get(key);if(v)responseHeaders.set(key,v)}
       return new Response(request.method==='HEAD'?null:upstream.body,{status:upstream.status,headers:responseHeaders});
     }catch{}
   }
   return Response.json({error:'NGP Client intro track unavailable'},{status:502,headers});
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
