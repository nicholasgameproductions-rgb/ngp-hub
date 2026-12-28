import { handle as handleTyping } from './typing-svg/worker.js';
const serviceFetch = (url, options) => {
  if (url.startsWith('https://nicholasgp.lol/typingsvg/')) return handleTyping(new Request(url, options));
  return fetch(url, options);
};
const targets = [
  ['connect', 'https://chat.nicholasgp.lol/healthz', 'https://chat.nicholasgp.lol/'],
  ['ai', 'https://ai.nicholasgp.lol/api/status'],
  ['games', 'https://math.nicholasgp.lol/'],
  ['client', 'https://nicholasgameproductions-rgb.github.io/ngpclientfr/'],
  ['typing', 'https://nicholasgp.lol/typingsvg/health', 'https://nicholasgp.lol/typingsvg/']
];

async function probe(url, fetcher, clock, options = {}) {
  const start = clock();
  try {
    // redirect:error is not supported by our older Workers compatibility date.
    // These are fixed public URLs; never forward the admin request or its credentials.
    const response = await fetcher(url, {
      method: 'GET', redirect: 'follow', signal: AbortSignal.timeout(4500)
    });
    const type = response.headers.get('content-type') || '';
    if (response.ok && options.health) {
      let data;
      try {
        data = await boundedJSON(response, 64 * 1024);
      } catch {
        return {state:'unknown', http:response.status, reason:'Invalid health response'};
      }
      const ready = options.health === 'ai' ? data?.ready :
        typeof data?.status === 'string' ? data.status === 'ok' : undefined;
      if (typeof ready !== 'boolean')
        return {state:'unknown', http:response.status, reason:'Missing readiness information'};
      return {state:ready ? 'reachable' : 'unavailable', http:response.status,
        ms:Math.max(0, clock() - start), ...(!ready && {reason:'Service reported it is not ready'})};
    }
    // A failure to discard the body doesn't turn a successful HTTP response into an outage.
    try { await response.body?.cancel(); } catch {}
    const ms = Math.max(0, clock() - start), http = response.status;
    if (response.ok && (!options.type || type.includes(options.type)))
      return {state:'reachable', ms, http};
    if ([401, 403, 429].includes(http))
      return {state:'unknown', ms, http, reason:'Check blocked or rate limited'};
    return {state:'unavailable', ms, http, reason:response.ok ? 'Unexpected response format' : 'HTTP ' + http};
  } catch (error) {
    return {state:'unknown', reason:error?.name === 'TimeoutError' || error?.name === 'AbortError' ? 'Check timed out' : 'Network check failed'};
  }
}

export async function probeServices(fetcher = serviceFetch, clock = Date.now) {
  const results = await Promise.all(targets.map(async ([id, url, fallback]) => {
    let result = await probe(url, fetcher, clock, {health:['ai','connect','typing'].includes(id) ? id : null});
    // An older deployment might not expose its health route yet. Check the real page.
    // Never mask a known 5xx from a health endpoint with a working static homepage.
    if (fallback && [404, 405].includes(result.http)) {
      result = await probe(fallback, fetcher, clock);
      if (result.state === 'reachable') result.reason = 'Homepage reachable; health endpoint missing';
    }
    return {id, ...result};
  }));
  return {checkedAt: new Date(clock()).toISOString(), services: [{id:'hub', state:'reachable'}, ...results]};
}

let cached;
export async function serviceStatus() {
  // Cache plain results, not in-flight fetch promises belonging to another Worker request.
  if (cached && Date.now() - cached.time < 60000) return cached.data;
  const data = await probeServices();
  cached = {time: Date.now(), data};
  return data;
}

// Public diagnostics only. Fixed destinations, no forwarded cookies or credentials.
const detailTargets={
 connect:[['Chat landing page','https://chat.nicholasgp.lol/'],['Database readiness','https://chat.nicholasgp.lol/healthz']],
 ai:[['AI workspace','https://ai.nicholasgp.lol/'],['AI readiness','https://ai.nicholasgp.lol/api/status']],
 games:[['Game library','https://math.nicholasgp.lol/']],
 client:[['WASM launcher','https://nicholasgameproductions-rgb.github.io/ngpclientfr/files/1_1UT12/WASM/'],['JS launcher','https://nicholasgameproductions-rgb.github.io/ngpclientfr/files/1_1UT13/JS/']],
 typing:[['SVG endpoint','https://nicholasgp.lol/typingsvg/api?lines=NGP'],['GIF endpoint','https://nicholasgp.lol/typingsvg/typing.gif?lines=NGP']]
};
async function boundedJSON(response,max){
 if(!response.ok||!response.body)throw Error('Unavailable');
 const reader=response.body.getReader(),decoder=new TextDecoder();let n=0,text='';
 try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>max){await reader.cancel();throw Error('Response too large')}text+=decoder.decode(value,{stream:true})}return JSON.parse(text+decoder.decode())}finally{reader.releaseLock()}
}
export function catalogMetrics(rows){
 if(!Array.isArray(rows))throw Error('Invalid catalog');
 const count=pred=>rows.filter(x=>x&&pred(x)).length;
 return [{label:'Catalog entries',value:rows.length},{label:'Local entries',value:count(x=>x.local===true)},{label:'External launch',value:count(x=>x.launch==='external')},{label:'Marked unavailable',value:count(x=>x.launch==='unavailable')},{label:'Launch unknown',value:count(x=>!x.launch||x.launch==='unknown')}];
}
export async function probeDetail(service,fetcher=serviceFetch,clock=Date.now){
 if(!Object.hasOwn(detailTargets,service))return null;
 const checks=await Promise.all(detailTargets[service].map(async([label,url])=>{
  return {label,...await probe(url,fetcher,clock,{type:service==='typing'?(label.startsWith('SVG')?'image/svg+xml':'image/gif'):undefined,health:label==='Database readiness'?'connect':label==='AI readiness'?'ai':undefined})}
 }));
 let metrics=[];
 if(service==='games'){
  try{const response=await fetcher('https://math.nicholasgp.lol/catalog.json',{signal:AbortSignal.timeout(8000)});metrics=catalogMetrics(await boundedJSON(response,4*1024*1024));checks.push({label:'Catalog JSON',state:'reachable'})}catch{checks.push({label:'Catalog JSON',state:'unknown'})}
 }else if(service==='connect'||service==='ai'){
  metrics=[{label:'Public checks',value:checks.length},{label:'Reachable',value:checks.filter(x=>x.state==='reachable').length}];
 }else if(service==='client')metrics=[{label:'Launcher endpoints',value:checks.length},{label:'Reachable',value:checks.filter(c=>c.state==='reachable').length}];
 else metrics=[{label:'Image formats checked',value:checks.length},{label:'Reachable',value:checks.filter(c=>c.state==='reachable').length}];
 return {checkedAt:new Date(clock()).toISOString(),checks,metrics};
}
const detailCache=new Map();
export async function serviceDetail(service){
 if(!Object.hasOwn(detailTargets,service))return null;
 const cached=detailCache.get(service);if(cached&&Date.now()-cached.at<60000)return cached.value;
 const value=await probeDetail(service);detailCache.set(service,{at:Date.now(),value});return value;
}
