const json = (data, status = 200) =>
  Response.json(data, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
  });

const DAY = 86400000;
const MAX_PENDING = 100;
const MAX_APPROVED = 300;

export function validateEntry(data) {
  if (!data || typeof data.name !== 'string' || typeof data.message !== 'string') return null;
  const name = data.name.trim();
  const message = data.message.trim();
  if (!name || name.length > 24 || !message || message.length > 280) return null;
  if (/[\x00-\x1f\x7f]/.test(name) || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(message)) return null;
  if (/(?:https?:\/\/|www\.|discord\.gg\/)/i.test(name + ' ' + message)) return null;
  return { name, message };
}

async function digest(value) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
}

async function isAdmin(request, env) {
  const token = env.GUESTBOOK_ADMIN_TOKEN;
  if (typeof token !== 'string' || !token.trim()) return false;
  const supplied = request.headers.get('Authorization') || '';
  if (supplied.length > 512) return false;
  const a = await digest(supplied);
  const b = await digest('Bearer ' + token);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export class Guestbook {
  constructor(state, env) {
    this.storage = state.storage;
    this.env = env;
  }

  async fetch(request) {
    const path = new URL(request.url).pathname;
    const method = request.method;
    try {
      if (path === '/api/guestbook' && method === 'GET') {
        const rows = (await this.storage.get('entries')) || [];
        return json({
          entries: rows
            .filter((e) => e.approved)
            .slice(0, 60)
            .map(({ id, name, message, time }) => ({ id, name, message, time }))
        });
      }

      if (path === '/api/guestbook' && method === 'POST') {
        if (typeof this.env.GUESTBOOK_ADMIN_TOKEN !== 'string' || !this.env.GUESTBOOK_ADMIN_TOKEN.trim()) {
          return json({ error: 'Guestbook submissions are not open yet.' }, 503);
        }
        if (!request.headers.get('Content-Type')?.includes('application/json'))
          return json({ error: 'JSON required.' }, 415);
        // Bound the request before parsing, even when Content-Length is absent.
        const reader = request.body?.getReader();
        if (!reader) return json({ error: 'Missing entry.' }, 400);
        const decoder = new TextDecoder();
        let body = '',
          size = 0;
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > 4096) {
            await reader.cancel();
            return json({ error: 'Entry is too large.' }, 413);
          }
          body += decoder.decode(value, { stream: true });
        }
        body += decoder.decode();
        let data;
        try {
          data = JSON.parse(body);
        } catch {
          return json({ error: 'Invalid entry.' }, 400);
        }
        if (data?.website) return json({ error: 'Entry rejected.' }, 400);
        const entry = validateEntry(data);
        if (!entry)
          return json(
            { error: 'Use a name (1–24 chars) and a message (1–280 chars), without links.' },
            400
          );

        const now = Date.now();
        const day = Math.floor(now / DAY);
        const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
        const key = await digest(this.env.GUESTBOOK_ADMIN_TOKEN + ':' + day + ':' + ip);

        const result = await this.storage.transaction(async (tx) => {
          const rows = (await tx.get('entries')) || [];
          const limits = (await tx.get('limits')) || {};
          for (const id of Object.keys(limits)) if (limits[id].day !== day) delete limits[id];
          const limit = limits[key] || { day, count: 0, last: 0 };
          if (limit.count >= 5 || now - limit.last < 60000) return 429;
          if (rows.filter((e) => !e.approved).length >= MAX_PENDING) return 503;
          if (Object.keys(limits).length >= 5000 && !limits[key]) return 503;
          if (
            rows.some(
              (e) => e.name === entry.name && e.message === entry.message && now - e.time < DAY
            )
          )
            return 409;
          rows.unshift({ ...entry, id: crypto.randomUUID(), time: now, approved: false });
          limits[key] = { day, count: limit.count + 1, last: now };
          await tx.put('entries', rows);
          await tx.put('limits', limits);
          return 201;
        });
        if (result === 201) return json({ ok: true, pending: true }, 201);
        return json(
          {
            error:
              result === 429
                ? 'Slow down and try again later.'
                : result === 409
                  ? 'That message was already submitted.'
                  : 'Guestbook is full for now.'
          },
          result
        );
      }

      if (path === '/api/guestbook/admin') {
        if (!(await isAdmin(request, this.env))) {
          const minute = Math.floor(Date.now() / 60000);
          const key = await digest(request.headers.get('CF-Connecting-IP') || 'unknown');
          const allowed = await this.storage.transaction(async tx => {
            let limits = await tx.get('adminFailures');
            if (limits?.minute !== minute) limits = { minute, counts: {} };
            if (Object.keys(limits.counts).length >= 1000 && !limits.counts[key]) return false;
            const count = (limits.counts[key] || 0) + 1;
            if (count > 8) return false;
            limits.counts[key] = count;
            await tx.put('adminFailures', limits);
            return true;
          });
          return json({ error: allowed ? 'Unauthorized.' : 'Try again later.' }, allowed ? 401 : 429);
        }
        if (method === 'GET') return json({ entries: (await this.storage.get('entries')) || [] });
        if (method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
        const raw = await request.text();
        if (raw.length > 1024) return json({ error: 'Invalid action.' }, 400);
        let data;
        try {
          data = JSON.parse(raw);
        } catch {
          return json({ error: 'Invalid action.' }, 400);
        }
        if (!data || typeof data.id !== 'string' || !['approve', 'delete'].includes(data.action))
          return json({ error: 'Invalid action.' }, 400);
        const found = await this.storage.transaction(async (tx) => {
          let rows = (await tx.get('entries')) || [];
          if (!rows.some((e) => e.id === data.id)) return false;
          if (data.action === 'delete') rows = rows.filter((e) => e.id !== data.id);
          else {
            rows = rows.map((e) => (e.id === data.id ? { ...e, approved: true } : e));
            let approved = 0;
            rows = rows.filter((e) => !e.approved || ++approved <= MAX_APPROVED);
          }
          await tx.put('entries', rows);
          return true;
        });
        return json(found ? { ok: true } : { error: 'Entry not found.' }, found ? 200 : 404);
      }
      return json({ error: 'Method not allowed.' }, 405);
    } catch {
      return json({ error: 'Guestbook temporarily unavailable.' }, 503);
    }
  }
}

export async function guestbook(request, env) {
  if (!env.GUESTBOOK) return json({ error: 'Guestbook is not configured.' }, 503);
  if (request.method !== 'GET' && request.headers.get('Origin') !== new URL(request.url).origin) {
    return json({ error: 'Invalid origin.' }, 403);
  }
  try {
    const id = env.GUESTBOOK.idFromName('public');
    return await env.GUESTBOOK.get(id).fetch(request);
  } catch {
    return json({ error: 'Guestbook temporarily unavailable.' }, 503);
  }
}
