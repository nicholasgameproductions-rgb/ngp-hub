const TTL = 90000;
const LIMIT = 5000;
const json = (body, status = 200) =>
  Response.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
  });

export function validTrack(track) {
  return (
    typeof track === 'string' &&
    /^(?:intro-wiv|track-(?:0[1-9]|[1-9][0-9]|1[0-3][0-9]|14[0-4]))$/.test(track)
  );
}

export function cleanName(value) {
  if (typeof value !== 'string') return '';
  const name = value.trim().replace(/\s+/g, ' ');
  return /^[\p{L}\p{N}_. -]{1,24}$/u.test(name) ? name : '';
}

export class ListeningRoom {
  constructor() {
    this.sessions = new Map();
  }

  count(now, track = null) {
    let total = 0,
      same = 0;
    for (const [id, entry] of this.sessions) {
      if (now - entry.time >= TTL) {
        this.sessions.delete(id);
        continue;
      }
      total++;
      if (entry.track === track) same++;
    }
    return { total, same };
  }

  beat(id, track, now = Date.now(), name = '') {
    this.count(now);
    if (track === null) this.sessions.delete(id);
    else if (this.sessions.has(id) || this.sessions.size < LIMIT) {
      this.sessions.set(id, { track, time: now, name: cleanName(name) });
    }
    return this.count(now, track);
  }

  activity(now, track = null) {
    const counts = this.count(now, track);
    const groups = new Map();
    for (const entry of this.sessions.values()) {
      if (!groups.has(entry.track))
        groups.set(entry.track, { track: entry.track, count: 0, names: [] });
      const row = groups.get(entry.track);
      row.count++;
      if (entry.name && row.names.length < 12) row.names.push(entry.name);
    }
    return {
      ...counts,
      songs: [...groups.values()]
        .sort((a, b) => b.count - a.count || a.track.localeCompare(b.track))
        .slice(0, 40)
    };
  }

  async fetch(request) {
    if (request.method !== 'POST') return json({ error: 'POST required' }, 405);
    if (request.headers.get('Origin') !== new URL(request.url).origin)
      return json({ error: 'Origin not allowed' }, 403);
    if (!request.headers.get('Content-Type')?.startsWith('application/json'))
      return json({ error: 'JSON required' }, 415);
    const reader = request.body?.getReader();
    if (!reader) return json({ error: 'Missing body' }, 400);
    let size = 0,
      body = '';
    const decoder = new TextDecoder();
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 512) {
          await reader.cancel();
          return json({ error: 'Too large' }, 413);
        }
        body += decoder.decode(value, { stream: true });
      }
      body += decoder.decode();
      const { id, track, view, name } = JSON.parse(body);
      if (view === true) return json(this.activity(Date.now()));
      if (
        typeof id !== 'string' ||
        !/^[a-f0-9-]{36}$/.test(id) ||
        !(track === null || validTrack(track))
      ) {
        return json({ error: 'Invalid heartbeat' }, 400);
      }
      this.beat(id, track, Date.now(), name);
      return json(this.activity(Date.now(), track));
    } catch {
      return json({ error: 'Invalid heartbeat' }, 400);
    }
  }
}

export async function listening(request, env) {
  if (!env.LISTENING) return json({ error: 'Listener count unavailable' }, 503);
  return env.LISTENING.get(env.LISTENING.idFromName('hub')).fetch(request);
}
