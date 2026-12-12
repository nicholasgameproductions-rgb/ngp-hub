const targets = [
  ['connect', 'https://chat.nicholasgp.lol/healthz'],
  ['games', 'https://math.nicholasgp.lol/favicon.svg'],
  ['client', 'https://nicholasgameproductions-rgb.github.io/ngpclientfr/favicon.png'],
  ['typing', 'https://ngp-typing-svg.nicholasgameproductions.workers.dev/health']
];

export async function probeServices(fetcher = fetch, clock = Date.now) {
  const results = await Promise.all(targets.map(async ([id, url]) => {
    const start = clock();
    try {
      const response = await fetcher(url, {signal: AbortSignal.timeout(5000), redirect: 'error'});
      await response.body?.cancel();
      return {id, state: response.ok ? 'reachable' : 'unavailable', ms: Math.max(0, clock() - start)};
    } catch {
      return {id, state: 'unknown'};
    }
  }));
  return {checkedAt: new Date(clock()).toISOString(), services: [{id:'hub', state:'reachable'}, ...results]};
}

let cached, pending;
export async function serviceStatus() {
  // Don't hammer four other sites every time someone mashes refresh.
  if (cached && Date.now() - cached.time < 60000) return cached.data;
  if (!pending) pending = probeServices().then(data => {
    cached = {time: Date.now(), data};
    return data;
  }).finally(() => {pending = null});
  return pending;
}


// Public diagnostics only. Fixed destinations, no forwarded cookies or credentials.
const detailTargets={
 games:[['Game library','https://math.nicholasgp.lol/']],
 client:[['WASM launcher','https://nicholasgameproductions-rgb.github.io/ngpclientfr/files/1_1UT12/WASM/'],['JS launcher','https://nicholasgameproductions-rgb.github.io/ngpclientfr/files/1_1UT13/JS/']],
 typing:[['SVG endpoint','https://ngp-typing-svg.nicholasgameproductions.workers.dev/api?lines=NGP'],['GIF endpoint','https://ngp-typing-svg.nicholasgameproductions.workers.dev/typing.gif?lines=NGP']]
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
export async function probeDetail(service,fetcher=fetch,clock=Date.now){
 if(!Object.hasOwn(detailTargets,service))return null;
 const checks=await Promise.all(detailTargets[service].map(async([label,url])=>{
  const start=clock();try{const response=await fetcher(url,{method:'HEAD',redirect:'follow',signal:AbortSignal.timeout(6000)});await response.body?.cancel();const type=response.headers.get('content-type')||'';const matches=service!=='typing'||type.includes(label.startsWith('SVG')?'image/svg+xml':'image/gif');return {label,state:response.ok&&matches?'reachable':'unavailable',ms:Math.max(0,clock()-start)}}catch{return {label,state:'unknown'}}
 }));
 let metrics=[];
 if(service==='games'){
  try{const response=await fetcher('https://math.nicholasgp.lol/catalog.json',{signal:AbortSignal.timeout(8000)});metrics=catalogMetrics(await boundedJSON(response,4*1024*1024));checks.push({label:'Catalog JSON',state:'reachable'})}catch{checks.push({label:'Catalog JSON',state:'unknown'})}
 }else if(service==='client')metrics=[{label:'Launcher endpoints',value:checks.length},{label:'Reachable',value:checks.filter(c=>c.state==='reachable').length}];
 else metrics=[{label:'Image formats checked',value:checks.length},{label:'Reachable',value:checks.filter(c=>c.state==='reachable').length}];
 return {checkedAt:new Date(clock()).toISOString(),checks,metrics};
}
const detailCache=new Map(),detailPending=new Map();
export async function serviceDetail(service){
 if(!Object.hasOwn(detailTargets,service))return null;
 const cached=detailCache.get(service);if(cached&&Date.now()-cached.at<60000)return cached.value;
 if(!detailPending.has(service))detailPending.set(service,probeDetail(service).then(value=>{detailCache.set(service,{at:Date.now(),value});return value}).finally(()=>detailPending.delete(service)));
 return detailPending.get(service);
}
