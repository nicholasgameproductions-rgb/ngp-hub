const json = (data, status = 200) =>
  Response.json(data, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
  });
export const validDiscordId = (id) => typeof id === 'string' && /^\d{17,20}$/.test(id);
const clean = (x, n = 100) =>
  typeof x === 'string'
    ? x
        .replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g, '')
        .trim()
        .slice(0, n)
    : '';
const get = (db, q, ...a) => db.exec(q, ...a).toArray()[0];
const rows = (db, q, ...a) => db.exec(q, ...a).toArray();
const random = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(32)), (x) =>
    x.toString(16).padStart(2, '0')
  ).join('');
const hex = /^[a-f0-9]{64}$/;
const origin = 'https://ngp-hub.nicholasgameproductions.workers.dev',
  callback = '/api/account/features/discord-callback';
async function digest(s) {
  return Array.from(
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))),
    (x) => x.toString(16).padStart(2, '0')
  ).join('');
}
export function discordOrigin(requestOrigin, configuredOrigin) {
  const allowed = new Set(['https://ngp-lol.nicholasgameproductions.workers.dev', origin]);
  if (typeof configuredOrigin === 'string' && configuredOrigin.startsWith('https://')) {
    try {
      const url = new URL(configuredOrigin);
      if (url.origin === configuredOrigin) allowed.add(url.origin);
    } catch {}
  }
  return allowed.has(requestOrigin) ? requestOrigin : null;
}
function config(ctx, req) {
  const base = discordOrigin(new URL(req.url).origin, ctx.env.DISCORD_ORIGIN);
  if (!base || !validDiscordId(ctx.env.DISCORD_CLIENT_ID) || !ctx.env.DISCORD_CLIENT_SECRET)
    return null;
  return {
    id: ctx.env.DISCORD_CLIENT_ID,
    secret: ctx.env.DISCORD_CLIENT_SECRET,
    redirect: base + callback
  };
}
export function authorizationURL(c, state) {
  const url = new URL('https://discord.com/oauth2/authorize');
  url.search = new URLSearchParams({
    client_id: c.id,
    response_type: 'code',
    redirect_uri: c.redirect,
    scope: 'identify',
    state,
    prompt: 'consent'
  }).toString();
  return url.href;
}
export function setupDiscord(db) {
  db.exec(
    'CREATE TABLE IF NOT EXISTS discord_links (slug TEXT PRIMARY KEY, discord_id TEXT NOT NULL UNIQUE)'
  );
  // Store owner aliases separately from regular links.
  db.exec(
    'CREATE TABLE IF NOT EXISTS discord_owner_links (slug TEXT PRIMARY KEY, discord_id TEXT NOT NULL)'
  );
  db.exec('CREATE INDEX IF NOT EXISTS discord_owner_links_id ON discord_owner_links(discord_id)');
  db.exec(
    'CREATE VIEW IF NOT EXISTS discord_all_links AS SELECT slug, discord_id FROM discord_links UNION ALL SELECT slug, discord_id FROM discord_owner_links'
  );
  db.exec(
    'CREATE TABLE IF NOT EXISTS discord_oauth (state TEXT PRIMARY KEY, slug TEXT NOT NULL, binding TEXT NOT NULL, browser TEXT NOT NULL, expires INTEGER NOT NULL)'
  );
  db.exec(
    'CREATE TABLE IF NOT EXISTS discord_identity (discord_id TEXT PRIMARY KEY, username TEXT NOT NULL)'
  );
  db.exec(
    'CREATE TABLE IF NOT EXISTS discord_profile_details (discord_id TEXT PRIMARY KEY, handle TEXT NOT NULL, avatar TEXT NOT NULL)'
  );
  db.exec(
    'CREATE TABLE IF NOT EXISTS discord_display (slug TEXT PRIMARY KEY, presence INTEGER NOT NULL DEFAULT 1)'
  );
  db.exec(
    'CREATE TABLE IF NOT EXISTS discord_live (discord_id TEXT PRIMARY KEY, username TEXT NOT NULL, status TEXT NOT NULL, activity TEXT NOT NULL, expires INTEGER NOT NULL)'
  );
}
const callbackMessages = {
  success: "You're connected. Close this tab and return to your profile.",
  denied: 'You cancelled the connection.',
  config: 'Discord linking is unavailable right now.',
  request: 'This link expired. Try again.',
  expired: 'This request expired. Start again from your profile.',
  browser:
    'The browser did not return the connection cookie. Use the same browser, allow first-party cookies for NGP Hub, and start again.',
  session: 'The NGP authorization session changed. Sign in again and start a new connection.',
  client:
    'Discord rejected the OAuth client credentials. Check the application ID and OAuth2 client secret in Cloudflare.',
  grant:
    'Discord rejected the authorization code. Check the exact redirect URL and start a fresh connection.',
  token: 'Discord could not exchange the authorization code.',
  identity: 'Discord did not return a valid account identity.',
  duplicate: 'That Discord account is linked to another profile.',
  unavailable: "Couldn't connect. Try again.",
  'token-network': 'The server could not reach the Discord token endpoint.',
  'identity-network': 'The server could not reach the Discord identity endpoint.',
  'save-link': 'The account was authorized, but the connection could not be saved.',
  'state-check': 'The server could not validate the connection request.'
};
function resultPage(reason) {
  const ok = reason === 'success';
  const message = callbackMessages[reason] || callbackMessages.unavailable;
  return new Response(
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Discord / NGP.lol</title><body style="background:#141416;color:#e7e7e9;font:14px system-ui;padding:48px 24px;max-width:420px;margin:auto"><div style="font-size:12px;color:#a4a4aa;margin-bottom:24px">NGP.lol / Discord</div><h1 style="font-size:23px;font-weight:600;margin:0 0 12px">' +
      (ok ? 'Discord connected' : "Couldn't connect") +
      '</h1><p>' +
      message +
      '</p><p style="font-size:11px;color:#888">Code: ' +
      (callbackMessages[reason] ? reason : 'unavailable') +
      '</p></body></html>',
    {
      status: ok ? 200 : 400,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
        'Content-Security-Policy':
          "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'"
      }
    }
  );
}
// Verify Discord ownership before granting owner access.
export function canLinkDiscord(slug, id, linkedSlugs, homeId) {
  return (
    linkedSlugs.length === 0 ||
    linkedSlugs.every((x) => x === slug) ||
    linkedSlugs.includes(slug) ||
    slug === '@home' ||
    id === homeId
  );
}
export async function discordCallback(ctx, req) {
  if (req.method !== 'GET') return json({ error: 'Method not allowed' }, 405);
  let stage = 'state-check';
  try {
    const c = config(ctx, req),
      u = new URL(req.url),
      state = u.searchParams.get('state') || '',
      code = u.searchParams.get('code') || '';
    if (!c) return resultPage('config');
    if (u.searchParams.get('error') === 'access_denied') return resultPage('denied');
    if (!hex.test(state) || !code || code.length > 512) return resultPage('request');
    const flow = get(
      ctx.sql,
      'SELECT * FROM discord_oauth WHERE state=? AND expires>?',
      state,
      Date.now()
    );
    if (!flow) return resultPage('expired');
    const browser =
      (req.headers.get('Cookie') || '')
        .split(';')
        .map((x) => x.trim())
        .find((x) => x.startsWith('__Host-ngp_discord_flow='))
        ?.split('=')[1] || '';
    if (!hex.test(browser) || (await digest(browser)) !== flow.browser)
      return resultPage('browser');
    async function authorized() {
      return flow.slug === '@home'
        ? typeof ctx.env.GUESTBOOK_ADMIN_TOKEN === 'string' &&
            (await digest(ctx.env.GUESTBOOK_ADMIN_TOKEN)) === flow.binding
        : (await ctx.session(req))?.token === flow.binding;
    }
    if (!(await authorized())) return resultPage('session');
    if (
      !ctx.sql.exec('DELETE FROM discord_oauth WHERE state=? RETURNING state', state).toArray()
        .length
    )
      return resultPage('expired');
    stage = 'token-network';
    const response = await fetch('https://discord.com/api/v10/oauth2/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Authorization: 'Basic ' + btoa(c.id + ':' + c.secret)
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: c.redirect
      }).toString(),
      redirect: 'manual',
      signal: AbortSignal.timeout(12000)
    });
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      return resultPage(
        error.error === 'invalid_client' || response.status === 401
          ? 'client'
          : error.error === 'invalid_grant' || error.error === 'invalid_request'
            ? 'grant'
            : 'token'
      );
    }
    const t = await response.json();
    if (typeof t.access_token !== 'string' || t.token_type?.toLowerCase() !== 'bearer')
      return resultPage('token');
    stage = 'identity-network';
    const user = await fetch('https://discord.com/api/v10/users/@me', {
      headers: { Authorization: 'Bearer ' + t.access_token },
      redirect: 'manual',
      signal: AbortSignal.timeout(12000)
    });
    if (!user.ok) return resultPage('identity');
    const data = await user.json();
    if (!validDiscordId(data.id)) return resultPage('identity');
    if (!(await authorized())) return resultPage('session');
    stage = 'save-link';
    const saved = ctx.storage.transactionSync(() => {
      const used = rows(
        ctx.sql,
        'SELECT slug FROM discord_all_links WHERE discord_id=?',
        data.id
      ).map((x) => x.slug);
      const home = get(
        ctx.sql,
        "SELECT discord_id FROM discord_all_links WHERE slug='@home'"
      )?.discord_id;
      if (!canLinkDiscord(flow.slug, data.id, used, home)) return false;
      // Discord links are unique except for verified owner aliases.
      const primary = get(ctx.sql, 'SELECT slug FROM discord_links WHERE discord_id=?', data.id);
      const table = primary && primary.slug !== flow.slug ? 'discord_owner_links' : 'discord_links';
      ctx.sql.exec('DELETE FROM discord_links WHERE slug=?', flow.slug);
      ctx.sql.exec('DELETE FROM discord_owner_links WHERE slug=?', flow.slug);
      ctx.sql.exec('INSERT INTO ' + table + ' (slug,discord_id) VALUES (?,?)', flow.slug, data.id);
      const name = clean(data.global_name || data.username, 80);
      if (name)
        ctx.sql.exec(
          'INSERT INTO discord_identity VALUES (?,?) ON CONFLICT(discord_id) DO UPDATE SET username=excluded.username',
          data.id,
          name
        );
      const avatar =
        typeof data.avatar === 'string' && /^(?:a_)?[a-f0-9]{32}$/.test(data.avatar)
          ? data.avatar
          : '';
      ctx.sql.exec(
        'INSERT INTO discord_profile_details VALUES (?,?,?) ON CONFLICT(discord_id) DO UPDATE SET handle=excluded.handle,avatar=excluded.avatar',
        data.id,
        clean(data.username, 32),
        avatar
      );
      return true;
    });
    return resultPage(saved ? 'success' : 'duplicate');
  } catch (error) {
    console.warn('Discord OAuth failed', stage, error?.name || 'Error');
    return resultPage(stage);
  }
}
export async function publicDiscord(ctx, slug) {
  const link = get(ctx.sql, 'SELECT discord_id FROM discord_all_links WHERE slug=?', slug);
  if (!link) return json({ linked: false });
  const p = get(
    ctx.sql,
    'SELECT username,status,activity FROM discord_live WHERE discord_id=? AND expires>?',
    link.discord_id,
    Date.now()
  );
  const identity = get(
    ctx.sql,
    'SELECT username FROM discord_identity WHERE discord_id=?',
    link.discord_id
  );
  const details = get(
    ctx.sql,
    'SELECT handle,avatar FROM discord_profile_details WHERE discord_id=?',
    link.discord_id
  );
  const showPresence =
    get(ctx.sql, 'SELECT presence FROM discord_display WHERE slug=?', slug)?.presence !== 0;
  return json({
    linked: true,
    username: p?.username || identity?.username || '',
    handle: details?.handle || '',
    avatar:
      details?.avatar && /^(?:a_)?[a-f0-9]{32}$/.test(details.avatar)
        ? 'https://cdn.discordapp.com/avatars/' +
          link.discord_id +
          '/' +
          details.avatar +
          '.png?size=128'
        : '',
    profileUrl: details ? 'https://discord.com/users/' + link.discord_id : '',
    showPresence,
    presence:
      showPresence && p
        ? { username: p.username, status: p.status, activity: JSON.parse(p.activity) }
        : null
  });
}
export async function manageDiscord(ctx, req, slug, action, session = null) {
  const db = ctx.sql,
    method = req.method,
    c = config(ctx, req);
  if (action === 'status' && method === 'GET') {
    const link = get(db, 'SELECT discord_id FROM discord_all_links WHERE slug=?', slug);
    const live =
      link &&
      get(
        db,
        'SELECT status FROM discord_live WHERE discord_id=? AND expires>?',
        link.discord_id,
        Date.now()
      );
    const identity =
      link && get(db, 'SELECT username FROM discord_identity WHERE discord_id=?', link.discord_id);
    const details =
      link &&
      get(db, 'SELECT handle FROM discord_profile_details WHERE discord_id=?', link.discord_id);
    return json({
      linked: Boolean(link),
      username: identity?.username || '',
      handle: details?.handle || '',
      enabled: Boolean(c),
      live: Boolean(live && live.status !== 'unavailable'),
      showPresence:
        get(db, 'SELECT presence FROM discord_display WHERE slug=?', slug)?.presence !== 0
    });
  }
  if (method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  if (req.headers.get('Origin') !== new URL(req.url).origin)
    return json({ error: 'Not allowed' }, 403);
  if (!ctx.permit(req, 'discord-link', 30)) return json({ error: 'Try again later' }, 429);
  if (session && (await ctx.session(req))?.token !== session.token)
    return json({ error: 'Session expired' }, 401);
  if (action === 'display') {
    if (!get(db, 'SELECT discord_id FROM discord_all_links WHERE slug=?', slug))
      return json({ error: 'Connect Discord first' }, 400);
    let data;
    try {
      data = await req.json();
    } catch {
      return json({ error: 'Invalid request' }, 400);
    }
    if (typeof data?.showPresence !== 'boolean') return json({ error: 'Invalid preference' }, 400);
    if (session && (await ctx.session(req))?.token !== session.token)
      return json({ error: 'Session expired' }, 401);
    db.exec(
      'INSERT INTO discord_display VALUES (?,?) ON CONFLICT(slug) DO UPDATE SET presence=excluded.presence',
      slug,
      Number(data.showPresence)
    );
    return json({ ok: true });
  }
  if (action === 'unlink') {
    db.exec('DELETE FROM discord_links WHERE slug=?', slug);
    db.exec('DELETE FROM discord_owner_links WHERE slug=?', slug);
    db.exec('DELETE FROM discord_oauth WHERE slug=?', slug);
    db.exec('DELETE FROM discord_display WHERE slug=?', slug);
    return json({ ok: true });
  }
  if (action !== 'start') return json({ error: 'Unknown action' }, 404);
  if (!c) return json({ error: 'Discord connection is not configured' }, 503);
  const state = random(),
    browser = random(),
    browserHash = await digest(browser),
    binding = session?.token || (await digest(ctx.env.GUESTBOOK_ADMIN_TOKEN));
  if (session && (await ctx.session(req))?.token !== session.token)
    return json({ error: 'Session expired' }, 401);
  db.exec('DELETE FROM discord_oauth WHERE expires<=? OR slug=?', Date.now(), slug);
  db.exec(
    'INSERT INTO discord_oauth VALUES (?,?,?,?,?)',
    state,
    slug,
    binding,
    browserHash,
    Date.now() + 600000
  );
  const res = json({ url: authorizationURL(c, state) });
  res.headers.set(
    'Set-Cookie',
    '__Host-ngp_discord_flow=' + browser + '; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=600'
  );
  return res;
}
export function validateSnapshot(p) {
  if (
    !p ||
    !validDiscordId(p.id) ||
    !['online', 'idle', 'dnd', 'offline', 'unavailable'].includes(p.status)
  )
    return null;
  const username = clean(p.username, 80);
  if (!username) return null;
  let activity = null;
  if (
    !['offline', 'unavailable'].includes(p.status) &&
    p.activity &&
    ['playing', 'listening'].includes(p.activity.type) &&
    clean(p.activity.name)
  ) {
    activity = {
      type: p.activity.type,
      name: clean(p.activity.name),
      detail: p.activity.type === 'listening' ? clean(p.activity.detail) : ''
    };
  }
  return { id: p.id, username, status: p.status, activity };
}
export async function discordBridge(ctx, req) {
  const secret = ctx.env.DISCORD_BRIDGE_SECRET,
    provided = (req.headers.get('Authorization') || '').replace(/^Bearer /, '');
  if (
    typeof secret !== 'string' ||
    secret.length < 32 ||
    provided.length !== secret.length ||
    (await digest(provided)) !== (await digest(secret))
  )
    return json({ error: 'Not authorized' }, 403);
  if (!ctx.permit(req, 'discord-bridge', 2400)) return json({ error: 'Rate limited' }, 429);
  const db = ctx.sql;
  if (req.method === 'GET') {
    const users = rows(
      db,
      "SELECT DISTINCT l.discord_id AS id, COALESCE(i.username,'') AS username FROM discord_all_links l LEFT JOIN discord_identity i ON i.discord_id=l.discord_id ORDER BY l.discord_id LIMIT 1001"
    );
    return json({ ids: users.map((x) => x.id), users });
  }
  if (req.method !== 'POST' || !req.headers.get('Content-Type')?.startsWith('application/json'))
    return json({ error: 'Invalid request' }, 400);
  try {
    const reader = req.body?.getReader();
    if (!reader) throw Error();
    let raw = '',
      size = 0;
    const decoder = new TextDecoder();
    try {
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        size += chunk.value.byteLength;
        if (size > 180000) {
          await reader.cancel();
          throw Error();
        }
        raw += decoder.decode(chunk.value, { stream: true });
      }
      raw += decoder.decode();
    } finally {
      reader.releaseLock();
    }
    const data = JSON.parse(raw);
    if (!Array.isArray(data) || data.length > 1001) return json({ error: 'Invalid snapshot' }, 400);
    const now = Date.now();
    db.exec('DELETE FROM discord_live WHERE expires<=?', now);
    for (const value of data) {
      const p = validateSnapshot(value);
      if (!p || !get(db, 'SELECT slug FROM discord_all_links WHERE discord_id=?', p.id)) continue;
      db.exec(
        'INSERT INTO discord_live VALUES (?,?,?,?,?) ON CONFLICT(discord_id) DO UPDATE SET username=excluded.username,status=excluded.status,activity=excluded.activity,expires=excluded.expires',
        p.id,
        p.username,
        p.status,
        JSON.stringify(p.activity),
        now + 150000
      );
    }
    return json({ ok: true });
  } catch {
    return json({ error: 'Invalid snapshot' }, 400);
  }
}
