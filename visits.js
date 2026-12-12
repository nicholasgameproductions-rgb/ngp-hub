const DAY = 86400000;
const json = (body, status = 200) =>
  Response.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
  });

export function validVisit(id) {
  return (
    typeof id === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id)
  );
}

export class Visits {
  constructor(state) {
    this.storage = state.storage;
    this.sql = state.storage.sql;
    this.sql.exec(
      'CREATE TABLE IF NOT EXISTS counter (id INTEGER PRIMARY KEY, total INTEGER NOT NULL)'
    );
    this.sql.exec('INSERT OR IGNORE INTO counter VALUES (1, 0)');
    this.sql.exec(
      'CREATE TABLE IF NOT EXISTS recent (id TEXT PRIMARY KEY, expires INTEGER NOT NULL)'
    );
    this.sql.exec('CREATE INDEX IF NOT EXISTS recent_expiry ON recent(expires)');
    this.sql.exec(
      'CREATE TABLE IF NOT EXISTS visit_daily (day INTEGER PRIMARY KEY, count INTEGER NOT NULL)'
    );
  }

  total() {
    return this.sql.exec('SELECT total FROM counter WHERE id = 1').one().total;
  }

  record(id, now = Date.now()) {
    return this.storage.transactionSync(() => {
      this.sql.exec('DELETE FROM recent WHERE expires <= ?', now);
      const added = this.sql
        .exec('INSERT OR IGNORE INTO recent VALUES (?, ?) RETURNING id', id, now + DAY)
        .toArray();
      if (added.length) {
        this.sql.exec('UPDATE counter SET total = total + 1 WHERE id = 1');
        const day = Math.floor(now / DAY);
        this.sql.exec('DELETE FROM visit_daily WHERE day<?', day - 89);
        this.sql.exec(
          'INSERT INTO visit_daily VALUES (?,1) ON CONFLICT(day) DO UPDATE SET count=count+1',
          day
        );
      }
      return this.total();
    });
  }

  async fetch(request) {
    if (request.method === 'GET') {
      if (new URL(request.url).searchParams.get('stats') === '1')
        return json({
          total: this.total(),
          daily: this.sql
            .exec(
              'SELECT day,count FROM visit_daily WHERE day>=? ORDER BY day DESC',
              Math.floor(Date.now() / DAY) - 29
            )
            .toArray()
        });
      return json({ total: this.total() });
    }
    if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
    if (request.headers.get('Origin') !== new URL(request.url).origin)
      return json({ error: 'Origin not allowed' }, 403);
    if (!request.headers.get('Content-Type')?.startsWith('application/json'))
      return json({ error: 'JSON required' }, 415);
    const reader = request.body?.getReader();
    if (!reader) return json({ error: 'Missing visit' }, 400);
    let body = '',
      size = 0;
    const decoder = new TextDecoder();
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 256) {
          await reader.cancel();
          return json({ error: 'Too large' }, 413);
        }
        body += decoder.decode(value, { stream: true });
      }
      body += decoder.decode();
      const { id } = JSON.parse(body);
      if (!validVisit(id)) return json({ error: 'Invalid visit' }, 400);
      return json({ total: this.record(id) });
    } catch {
      return json({ error: 'Could not record visit' }, 400);
    }
  }
}

export async function visits(request, env, scope = 'hub') {
  if (!env.VISITS) return json({ error: 'Visit counter unavailable' }, 503);
  return env.VISITS.get(env.VISITS.idFromName(scope)).fetch(request);
}
