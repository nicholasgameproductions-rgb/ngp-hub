const DEFAULT_INVITE = 'hNwd7EcJH';
let saved = null;
let pending = null;

export function inviteCode(value) {
  return typeof value === 'string' && /^[a-zA-Z0-9_-]{2,64}$/.test(value) ? value : null;
}

export function discordData(data, code) {
  const count = (n) => (Number.isSafeInteger(n) && n >= 0 ? n : null);
  if (!data?.guild || typeof data.guild.name !== 'string') throw Error('Invalid Discord invite');
  return {
    available: true,
    name: data.guild.name,
    members: count(data.approximate_member_count),
    online: count(data.approximate_presence_count),
    invite: 'https://discord.gg/' + code
  };
}

export async function discordStatus(request, env, fetcher = fetch) {
  const code = inviteCode(env.DISCORD_INVITE_CODE || DEFAULT_INVITE);
  if (!code) return Response.json({ available: false, invite: null });
  const key = new Request(new URL('/api/discord-cache/' + code, request.url));
  const cache = globalThis.caches?.default;
  const now = Date.now();
  if (saved?.code === code && saved.until > now) return Response.json(saved.data);
  if (cache) {
    try {
      const hit = await cache.match(key);
      if (hit) return hit;
    } catch {}
  }
  if (pending?.code === code) return Response.json(await pending.promise);
  const promise = (async () => {
    let data,
      ttl = 300;
    try {
      const res = await fetcher(
        'https://discord.com/api/v10/invites/' + code + '?with_counts=true',
        {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(5000)
        }
      );
      if (!res.ok) {
        ttl =
          res.status === 429
            ? Math.max(300, Math.min(3600, Number(res.headers.get('Retry-After')) || 300))
            : 120;
        throw Error('Discord unavailable');
      }
      data = discordData(await res.json(), code);
    } catch {
      data = { available: false, invite: 'https://discord.gg/' + code };
    }
    saved = { code, until: Date.now() + ttl * 1000, data };
    if (cache) {
      try {
        await cache.put(
          key,
          Response.json(data, { headers: { 'Cache-Control': 'public, max-age=' + ttl } })
        );
      } catch {}
    }
    return data;
  })();
  pending = { code, promise };
  try {
    return Response.json(await promise, { headers: { 'Cache-Control': 'no-store' } });
  } finally {
    if (pending?.promise === promise) pending = null;
  }
}
