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
