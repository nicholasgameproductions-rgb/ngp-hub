const sources = {
  '/api/status': 'https://topeaglerservers.com/api/status/nicholasgp',
  '/api/repos': 'https://api.github.com/users/nicholasgameproductions-rgb/repos?sort=pushed&direction=desc&per_page=30'
};
const publicProjects = new Set(['ngpclientfr','nicholasSMPstatus','ngp-typing-svg','Eagler1.12ngp','eaglerubg','ngp-hub']);
export default { async fetch(request, env, ctx) {
  const url = new URL(request.url), source = sources[url.pathname];
  if (!source) {
    if (url.pathname.startsWith('/api/')) return Response.json({error:'Not found'},{status:404});
    return env.ASSETS.fetch(request);
  }
  if (request.method !== 'GET') return new Response('Method not allowed', {status:405,headers:{Allow:'GET'}});
  const key = new Request(url.origin + url.pathname), cache = caches.default;
  const cached = await cache.match(key); if(cached) return cached;
  try {
    const upstream = await fetch(source,{headers:{Accept:'application/json','User-Agent':'NGP-Hub/1.0'},signal:AbortSignal.timeout(7000)});
    if(!upstream.ok) throw Error('Upstream unavailable');
    const data = await upstream.json();
    let result;
    if(url.pathname==='/api/status') {
      const s=data.server;
      if(data.success!==true||!s||typeof s.online!=='boolean') throw Error('Unexpected status response');
      result={success:true,timestamp:data.timestamp,server:{online:s.online,players:{online:s.players?.online,max:s.players?.max},ping:{time:s.ping?.time},version:s.version,lastChecked:s.lastChecked}};
    } else {
      if(!Array.isArray(data)) throw Error('Unexpected GitHub response');
      result=data.filter(r=>publicProjects.has(r.name)&&!r.private).map(r=>({name:r.name,description:r.description,pushed_at:r.pushed_at,private:false}));
    }
    const response=Response.json(result,{headers:{'Cache-Control':url.pathname==='/api/status'?'public, max-age=30':'public, max-age=180','X-Content-Type-Options':'nosniff'}});
    ctx.waitUntil(cache.put(key,response.clone()));return response;
  } catch { return Response.json({success:false,error:'Public upstream unavailable'},{status:502,headers:{'Cache-Control':'no-store'}}); }
}};
