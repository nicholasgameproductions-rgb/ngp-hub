import { setupConnectAuth } from './connect-auth.js';
import { setupAiAuth } from './ai-auth.js';
import { discordOrigin, validDiscordId, authorizationURL } from './discord-presence.js';
import { setupFeatures, profileFeature, accountFeature, validExtras } from './profile-features.js';
const slugPattern = /^[a-z0-9][a-z0-9_-]{2,23}$/;
const keyPattern = /^[a-f0-9]{64}$/;
const reserved = new Set([
  'home',
  'play',
  'projects',
  'server',
  'music',
  'tools',
  'typingsvg',
  'workspace',
  'updates',
  'profiles',
  'account',
  'accounts',
  'login',
  'register',
  'dashboard',
  'api',
  'assets',
  'favicon',
  'robots',
  'sitemap',
  'nicholasgp',
  'nicholas',
  'ngp',
  'admin',
  'administrator',
  'staff',
  'support',
  'owner',
  'moderator',
  'official',
  'system',
  'root'
]);
const json = (data, status = 200, cookie) =>
  Response.json(data, {
    status,
    headers: {
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...(cookie ? { 'Set-Cookie': cookie } : {})
    }
  });
const randomKey = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(32)), (x) =>
    x.toString(16).padStart(2, '0')
  ).join('');
const DAY = 86400000;
const sessionCookie = (token, age = 30 * 86400) =>
  '__Host-ngp_session=' + token + '; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=' + age;
export const validUsername = (id) =>
  typeof id === 'string' && slugPattern.test(id) && !reserved.has(id);
export const validPassword = (value) =>
  typeof value === 'string' && value.length >= 8 && value.length <= 128;
async function passwordHash(password, salt) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const result = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 100000 },
    key,
    256
  );
  return Array.from(new Uint8Array(result), (x) => x.toString(16).padStart(2, '0')).join('');
}
function equal(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
function clean(value, max) {
  return typeof value === 'string' &&
    value.length <= max &&
    !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(value)
    ? value.trim()
    : null;
}
function image(value, max) {
  return (
    value === '' ||
    (typeof value === 'string' &&
      value.length <= max &&
      /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value))
  );
}
export function validateProfile(p) {
  if (
    !p ||
    typeof p !== 'object' ||
    typeof p.slug !== 'string' ||
    !slugPattern.test(p.slug) ||
    reserved.has(p.slug)
  )
    return null;
  const name = clean(p.name, 40),
    bio = clean(p.bio, 400);
  if (!name || bio === null || !image(p.avatar, 80000) || !image(p.background, 200000)) return null;
  if (
    !/^#[0-9a-f]{6}$/i.test(p.accent) ||
    !/^#[0-9a-f]{6}$/i.test(p.color) ||
    !['rain', 'snow', 'off'].includes(p.weather) ||
    !['glass', 'solid', 'minimal'].includes(p.layout)
  )
    return null;
  if (
    !Array.isArray(p.songs) ||
    p.songs.length > 5 ||
    new Set(p.songs).size !== p.songs.length ||
    p.songs.some(
      (id) =>
        typeof id !== 'string' ||
        !/^(?:custom-1|track-(?:0[1-9]|[1-9][0-9]|1[0-3][0-9]|14[0-5]))$/.test(id)
    )
  )
    return null;
  if (!Array.isArray(p.links) || p.links.length > 12) return null;
  const links = [],
    seen = new Set();
  for (const link of p.links) {
    const label = clean(link?.label, 48);
    try {
      const url = new URL(link.url);
      if (
        !label ||
        url.protocol !== 'https:' ||
        url.username ||
        url.password ||
        !url.hostname.includes('.') ||
        url.href.length > 400 ||
        seen.has(url.href)
      )
        return null;
      seen.add(url.href);
      const item = { label, url: url.href };
      if (link.description !== undefined) {
        const d = clean(link.description, 100);
        if (d === null) return null;
        if (d) item.description = d;
      }
      if (link.featured !== undefined) {
        if (typeof link.featured !== 'boolean') return null;
        if (link.featured) item.featured = true;
      }
      links.push(item);
    } catch {
      return null;
    }
  }
  const output = {
    slug: p.slug,
    name,
    bio,
    avatar: p.avatar,
    background: p.background,
    accent: p.accent,
    color: p.color,
    weather: p.weather,
    layout: p.layout,
    songs: p.songs,
    links
  };
  // Preserve compatibility with older profiles.
  if (p.appearance !== undefined) {
    const a = p.appearance;
    if (
      !a ||
      !['cards', 'icons', 'pills'].includes(a.linkStyle) ||
      !['center', 'left'].includes(a.align) ||
      !['circle', 'rounded', 'square'].includes(a.avatarShape) ||
      !Number.isInteger(a.opacity) ||
      a.opacity < 35 ||
      a.opacity > 100 ||
      !Number.isInteger(a.wallpaperDim) ||
      a.wallpaperDim < 0 ||
      a.wallpaperDim > 85 ||
      !Number.isInteger(a.volume) ||
      a.volume < 0 ||
      a.volume > 100 ||
      typeof a.entry !== 'boolean' ||
      typeof a.reactive !== 'boolean'
    )
      return null;
    output.appearance = {
      linkStyle: a.linkStyle,
      align: a.align,
      avatarShape: a.avatarShape,
      opacity: a.opacity,
      wallpaperDim: a.wallpaperDim,
      volume: a.volume,
      entry: a.entry,
      reactive: a.reactive
    };
  }
  if (p.extras !== undefined) {
    const extras = validExtras(p.extras);
    if (!extras) return null;
    output.extras = extras;
  }
  return output;
}
async function digest(value) {
  return Array.from(
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))),
    (x) => x.toString(16).padStart(2, '0')
  ).join('');
}
async function body(req, max = 350000) {
  const reader = req.body?.getReader();
  if (!reader) throw Error('Missing body');
  let size = 0,
    value = '';
  const decoder = new TextDecoder();
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    size += chunk.value.byteLength;
    if (size > max) {
      await reader.cancel();
      throw Error('Too large');
    }
    value += decoder.decode(chunk.value, { stream: true });
  }
  return JSON.parse(value + decoder.decode());
}

const GOOGLE_ORIGIN = 'https://ngp-hub.nicholasgameproductions.workers.dev';
const googleCookie = (name, value, age = 600) =>
  '__Host-ngp_' + name + '=' + value + '; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=' + age;
function cookieValue(req, name) {
  return (
    (req.headers.get('Cookie') || '')
      .split(';')
      .map((x) => x.trim())
      .find((x) => x.startsWith('__Host-ngp_' + name + '='))
      ?.slice(('__Host-ngp_' + name + '=').length) || ''
  );
}
function googleRedirect(target, cookies = []) {
  const headers = new Headers({
    Location: target,
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer'
  });
  for (const cookie of cookies) headers.append('Set-Cookie', cookie);
  return new Response(null, { status: 303, headers });
}
function googleConfig(env, req) {
  const origin = env.GOOGLE_ORIGIN || GOOGLE_ORIGIN;
  if (new URL(req.url).origin !== origin || !env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET)
    return null;
  return {
    origin,
    id: env.GOOGLE_CLIENT_ID,
    secret: env.GOOGLE_CLIENT_SECRET,
    redirect: origin + '/api/account/google/callback'
  };
}
export function googleAuthURL(config, state, challenge) {
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  for (const [k, v] of Object.entries({
    client_id: config.id,
    redirect_uri: config.redirect,
    response_type: 'code',
    scope: 'openid',
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    prompt: 'select_account'
  }))
    url.searchParams.set(k, v);
  return url.href;
}
async function googleIdentity(config, code, verifier) {
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: config.id,
      client_secret: config.secret,
      code,
      code_verifier: verifier,
      redirect_uri: config.redirect,
      grant_type: 'authorization_code'
    }),
    redirect: 'error',
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) throw Error('Google sign-in failed');
  const data = await response.json();
  if (typeof data.access_token !== 'string' || data.token_type?.toLowerCase() !== 'bearer')
    throw Error('Google token unavailable');
  const info = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: 'Bearer ' + data.access_token },
    redirect: 'error',
    signal: AbortSignal.timeout(10000)
  });
  if (!info.ok) throw Error('Google identity unavailable');
  const { sub } = await info.json();
  if (typeof sub !== 'string' || !/^\d{1,255}$/.test(sub)) throw Error('Invalid Google identity');
  return sub;
}

const DISCORD_LOGIN_SITE = 'https://nicholasgp.lol';
const DISCORD_LOGIN_CALLBACK_ORIGIN = 'https://ngp-lol.nicholasgameproductions.workers.dev';
const DISCORD_LOGIN_CALLBACK = '/api/account/features/discord-callback';
export function discordLoginConfig(env, req) {
  const requested = new URL(req.url).origin;
  const origin =
    requested === DISCORD_LOGIN_SITE ? requested : discordOrigin(requested, env.DISCORD_ORIGIN);
  if (!origin || !validDiscordId(env.DISCORD_CLIENT_ID) || !env.DISCORD_CLIENT_SECRET) return null;
  const custom = origin === DISCORD_LOGIN_SITE;
  // reuse the callback that's already in discord, no new app needed
  return {
    origin,
    custom,
    id: env.DISCORD_CLIENT_ID,
    secret: env.DISCORD_CLIENT_SECRET,
    redirect: (custom ? DISCORD_LOGIN_CALLBACK_ORIGIN : origin) + DISCORD_LOGIN_CALLBACK
  };
}
export function discordLoginURL(config, state) {
  return authorizationURL(config, (config.custom ? 'login-site-' : 'login-') + state);
}
export function discordLoginRelay(u) {
  if (
    u.origin !== DISCORD_LOGIN_CALLBACK_ORIGIN ||
    u.pathname !== DISCORD_LOGIN_CALLBACK ||
    !/^login-site-[a-f0-9]{64}$/.test(u.searchParams.get('state') || '')
  )
    return null;
  // only send the code back to our own domain, never a URL supplied by the visitor
  const dest = new URL(DISCORD_LOGIN_CALLBACK, DISCORD_LOGIN_SITE);
  const code = u.searchParams.get('code');
  dest.searchParams.set('state', u.searchParams.get('state'));
  if (code && code.length <= 512 && !u.searchParams.has('error'))
    dest.searchParams.set('code', code);
  else
    dest.searchParams.set(
      'error',
      u.searchParams.get('error') === 'access_denied' ? 'access_denied' : 'authorization_failed'
    );
  return dest.href;
}
export async function discordLoginIdentity(config, code, fetcher = fetch) {
  let response;
  try {
    // redirect: error broke on the worker before. don't follow redirects either
    response = await fetcher('https://discord.com/api/v10/oauth2/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Authorization: 'Basic ' + btoa(config.id + ':' + config.secret)
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: config.redirect
      }),
      redirect: 'manual',
      signal: AbortSignal.timeout(12000)
    });
  } catch {
    return { error: 'token-network' };
  }
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    return {
      error:
        data.error === 'invalid_client' || response.status === 401
          ? 'client'
          : data.error === 'invalid_grant' || data.error === 'invalid_request'
            ? 'grant'
            : response.status === 429
              ? 'rate'
              : 'token'
    };
  }
  const token = await response.json().catch(() => null);
  if (typeof token?.access_token !== 'string' || token.token_type?.toLowerCase() !== 'bearer')
    return { error: 'token' };
  try {
    const info = await fetcher('https://discord.com/api/v10/users/@me', {
      headers: { Authorization: 'Bearer ' + token.access_token },
      redirect: 'manual',
      signal: AbortSignal.timeout(12000)
    });
    if (!info.ok) return { error: info.status === 429 ? 'rate' : 'identity' };
    const user = await info.json();
    return validDiscordId(user.id) ? { id: user.id } : { error: 'identity' };
  } catch {
    return { error: 'identity-network' };
  }
}
const passwordless = (account) => /^(google|discord)-only:/.test(account?.password || '');
export class Profiles {
  constructor(state, env) {
    this.sql = state.storage.sql;
    this.storage = state.storage;
    this.env = env;
    this.limits = new Map();
    setupFeatures(this.sql);
    this.sql.exec(
      'CREATE TABLE IF NOT EXISTS profiles (slug TEXT PRIMARY KEY, secret TEXT NOT NULL, data TEXT NOT NULL, updated INTEGER NOT NULL)'
    );
    this.sql.exec(
      'CREATE TABLE IF NOT EXISTS reports (slug TEXT PRIMARY KEY, count INTEGER NOT NULL)'
    );
    this.sql.exec(
      'CREATE TABLE IF NOT EXISTS accounts (slug TEXT PRIMARY KEY, salt TEXT NOT NULL, password TEXT NOT NULL, recovery TEXT NOT NULL)'
    );
    this.sql.exec(
      'CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, slug TEXT NOT NULL, expires INTEGER NOT NULL)'
    );
    this.sql.exec('CREATE INDEX IF NOT EXISTS sessions_slug ON sessions(slug)');
    setupConnectAuth(this.sql);
    setupAiAuth(this.sql);
    this.sql.exec(
      'CREATE TABLE IF NOT EXISTS auth_limits (bucket TEXT PRIMARY KEY, count INTEGER NOT NULL, expires INTEGER NOT NULL)'
    );
    this.sql.exec(
      'CREATE TABLE IF NOT EXISTS google_identities (subject TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE)'
    );
    this.sql.exec(
      'CREATE TABLE IF NOT EXISTS google_flows (token TEXT PRIMARY KEY, verifier TEXT NOT NULL, owner TEXT NOT NULL, expires INTEGER NOT NULL)'
    );
    this.sql.exec(
      'CREATE TABLE IF NOT EXISTS google_pending (token TEXT PRIMARY KEY, subject TEXT NOT NULL, expires INTEGER NOT NULL)'
    );
    this.sql.exec(
      'CREATE TABLE IF NOT EXISTS discord_login_identities (subject TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE)'
    );
    this.sql.exec(
      'CREATE TABLE IF NOT EXISTS discord_login_flows (token TEXT PRIMARY KEY, verifier TEXT NOT NULL, owner TEXT NOT NULL, expires INTEGER NOT NULL)'
    );
    this.sql.exec(
      'CREATE TABLE IF NOT EXISTS discord_login_pending (token TEXT PRIMARY KEY, subject TEXT NOT NULL, expires INTEGER NOT NULL)'
    );
  }
  row(slug) {
    return this.sql.exec('SELECT * FROM profiles WHERE slug=?', slug).toArray()[0];
  }
  permit(req, kind, max) {
    const now = Date.now(),
      key = kind + ':' + (req.headers.get('CF-Connecting-IP') || 'unknown');
    for (const [k, v] of this.limits) if (v.until <= now) this.limits.delete(k);
    if (!this.limits.has(key)) {
      if (this.limits.size >= 5000) return false;
      this.limits.set(key, { until: now + 3600000, count: 0 });
    }
    return ++this.limits.get(key).count <= max;
  }
  permitAccount(id, op) {
    const now = Date.now(),
      bucket = op + ':' + id;
    this.sql.exec('DELETE FROM auth_limits WHERE expires<=?', now);
    const count =
      this.sql.exec('SELECT count FROM auth_limits WHERE bucket=?', bucket).toArray()[0]?.count ||
      0;
    if (count >= 30) return false;
    if (!count && this.sql.exec('SELECT COUNT(*) AS n FROM auth_limits').one().n >= 10000)
      return false;
    this.sql.exec(
      'INSERT INTO auth_limits VALUES (?,1,?) ON CONFLICT(bucket) DO UPDATE SET count=count+1',
      bucket,
      now + 15 * 60000
    );
    return true;
  }
  account(id) {
    return this.sql.exec('SELECT * FROM accounts WHERE slug=?', id).toArray()[0];
  }
  async session(req) {
    const token = (req.headers.get('Cookie') || '')
      .split(';')
      .map((v) => v.trim())
      .find((v) => v.startsWith('__Host-ngp_session='))
      ?.slice('__Host-ngp_session='.length);
    if (!token || !keyPattern.test(token)) return null;
    const key = await digest(token);
    const row = this.sql
      .exec('SELECT * FROM sessions WHERE token=? AND expires>?', key, Date.now())
      .toArray()[0];
    return row && this.account(row.slug) ? row : null;
  }
  async newSession(id, recovery, expectedPassword) {
    const token = randomKey(),
      secret = await digest(token),
      now = Date.now();
    if (this.account(id)?.password !== expectedPassword)
      return json({ error: 'Account changed. Log in again.' }, 409);
    this.sql.exec('DELETE FROM sessions WHERE expires<=?', now);
    this.sql.exec(
      'DELETE FROM sessions WHERE slug=? AND token NOT IN (SELECT token FROM sessions WHERE slug=? ORDER BY expires DESC LIMIT 9)',
      id,
      id
    );
    this.sql.exec('INSERT INTO sessions VALUES (?,?,?)', secret, id, now + 30 * DAY);
    return json(
      {
        username: id,
        hasProfile: Boolean(this.row(id)),
        googleOnly: this.account(id).password.startsWith('google-only:'),
        discordOnly: this.account(id).password.startsWith('discord-only:'),
        ...(recovery ? { recovery } : {})
      },
      200,
      sessionCookie(token)
    );
  }
  googleOwner(sub) {
    return this.sql.exec('SELECT slug FROM google_identities WHERE subject=?', sub).toArray()[0]
      ?.slug;
  }
  googleLinked(slug) {
    return Boolean(
      this.sql.exec('SELECT subject FROM google_identities WHERE slug=?', slug).toArray()[0]
    );
  }
  async google(req, op) {
    const config = googleConfig(this.env, req),
      u = new URL(req.url);
    if (op === 'status' && req.method === 'GET') {
      const s = await this.session(req);
      const pending = cookieValue(req, 'google_pending');
      const row = keyPattern.test(pending)
        ? this.sql
            .exec(
              'SELECT subject FROM google_pending WHERE token=? AND expires>?',
              await digest(pending),
              Date.now()
            )
            .toArray()[0]
        : null;
      return json({
        enabled: Boolean(config),
        linked: Boolean(s && this.googleLinked(s.slug)),
        pending: Boolean(config && row && !s)
      });
    }
    if (!config) return json({ error: 'Google sign-in is not configured yet' }, 503);
    const home = config.origin + '/profiles/';
    if (op === 'callback' && req.method === 'GET') {
      const state = u.searchParams.get('state'),
        browser = cookieValue(req, 'google_state');
      const clear = googleCookie('google_state', '', 0);
      const fail = () => googleRedirect(home + '?google=error', [clear]);
      if (!keyPattern.test(state || '') || !equal(state, browser)) return fail();
      const key = await digest(state);
      const flow = this.sql
        .exec('SELECT * FROM google_flows WHERE token=? AND expires>?', key, Date.now())
        .toArray()[0];
      this.sql.exec('DELETE FROM google_flows WHERE token=?', key);
      const code = u.searchParams.get('code');
      if (!flow || !code || code.length > 2048 || u.searchParams.has('error')) return fail();
      let sub;
      try {
        sub = await googleIdentity(config, code, flow.verifier);
      } catch {
        return fail();
      }
      const current = await this.session(req),
        linked = this.googleOwner(sub);
      if (flow.owner) {
        const [owner, sessionToken] = flow.owner.split(':');
        if (
          current?.slug !== owner ||
          current.token !== sessionToken ||
          !this.account(owner) ||
          (linked && linked !== owner) ||
          (this.googleLinked(owner) && linked !== owner)
        )
          return fail();
        if (!linked) this.sql.exec('INSERT INTO google_identities VALUES (?,?)', sub, owner);
        return googleRedirect(home + '?google=linked', [clear]);
      }
      if (current) return fail();
      if (linked) {
        const account = this.account(linked);
        if (!account) return fail();
        const result = await this.newSession(linked, undefined, account.password);
        if (!result.ok) return fail();
        return googleRedirect(home + '?google=success', [clear, result.headers.get('Set-Cookie')]);
      }
      const pending = randomKey(),
        hash = await digest(pending);
      this.sql.exec('DELETE FROM google_pending WHERE expires<=?', Date.now());
      if (this.sql.exec('SELECT COUNT(*) AS n FROM google_pending').one().n >= 2000) return fail();
      this.sql.exec('INSERT INTO google_pending VALUES (?,?,?)', hash, sub, Date.now() + 600000);
      return googleRedirect(home + '?google=choose', [
        clear,
        googleCookie('google_pending', pending)
      ]);
    }
    if (req.method !== 'POST' || req.headers.get('Origin') !== u.origin)
      return json({ error: 'Invalid request' }, 403);
    if (!req.headers.get('Content-Type')?.startsWith('application/json'))
      return json({ error: 'JSON required' }, 415);
    if (!this.permit(req, 'google:' + op, 20)) return json({ error: 'Try again later' }, 429);
    if (op === 'cancel') {
      const pending = cookieValue(req, 'google_pending');
      if (keyPattern.test(pending))
        this.sql.exec('DELETE FROM google_pending WHERE token=?', await digest(pending));
      return json({ ok: true }, 200, googleCookie('google_pending', '', 0));
    }
    if (op === 'start') {
      const s = await this.session(req);
      let input;
      try {
        input = await body(req, 4096);
      } catch {
        return json({ error: 'Invalid request' }, 400);
      }
      if (s) {
        const account = this.account(s.slug);
        if (this.googleLinked(s.slug)) return json({ error: 'Google is already connected' }, 409);
        if (
          !account ||
          (!passwordless(account) &&
            (typeof input?.current !== 'string' ||
              input.current.length > 128 ||
              !equal(await passwordHash(input.current, account.salt), account.password))) ||
          this.account(s.slug)?.password !== account.password
        )
          return json({ error: 'Enter your current password to connect Google' }, 403);
        if ((await this.session(req))?.token !== s.token)
          return json({ error: 'Session expired' }, 401);
      }
      const state = randomKey(),
        verifier = randomKey(),
        token = await digest(state);
      const challenge = btoa(
        String.fromCharCode(
          ...new Uint8Array(
            await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
          )
        )
      )
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');
      this.sql.exec('DELETE FROM google_flows WHERE expires<=?', Date.now());
      if (this.sql.exec('SELECT COUNT(*) AS n FROM google_flows').one().n >= 2000)
        return json({ error: 'Try again later' }, 429);
      this.sql.exec(
        'INSERT INTO google_flows VALUES (?,?,?,?)',
        token,
        verifier,
        s ? s.slug + ':' + s.token : '',
        Date.now() + 600000
      );
      return json(
        { url: googleAuthURL(config, state, challenge) },
        200,
        googleCookie('google_state', state)
      );
    }
    if (op === 'claim') {
      if (await this.session(req))
        return json({ error: 'Log out before creating another account' }, 409);
      let p;
      try {
        p = await body(req, 4096);
      } catch {
        return json({ error: 'Invalid request' }, 400);
      }
      const id = typeof p?.username === 'string' ? p.username.trim().toLowerCase() : '';
      if (!validUsername(id))
        return json({ error: 'Choose a valid username (3–24 characters)' }, 400);
      const pending = cookieValue(req, 'google_pending');
      if (!keyPattern.test(pending)) return json({ error: 'Sign in with Google again' }, 401);
      const hash = await digest(pending);
      const row = this.sql
        .exec('SELECT subject FROM google_pending WHERE token=? AND expires>?', hash, Date.now())
        .toArray()[0];
      if (!row) return json({ error: 'Sign in with Google again' }, 401);
      if (this.account(id) || this.row(id) || this.googleOwner(row.subject))
        return json(
          {
            error:
              'Username or Google account already in use. Existing users must sign in first and link Google.'
          },
          409
        );
      if (this.sql.exec('SELECT COUNT(*) AS n FROM accounts').one().n >= 1000)
        return json({ error: 'Account capacity reached' }, 503);
      // Google accounts do not require a local password.
      this.sql.exec(
        'INSERT INTO accounts VALUES (?,?,?,?)',
        id,
        randomKey(),
        'google-only:' + randomKey(),
        'google-only'
      );
      this.sql.exec('INSERT INTO google_identities VALUES (?,?)', row.subject, id);
      this.sql.exec('DELETE FROM google_pending WHERE token=?', hash);
      const result = await this.newSession(id, undefined, this.account(id).password);
      const headers = new Headers(result.headers);
      headers.append('Set-Cookie', googleCookie('google_pending', '', 0));
      return new Response(result.body, { status: result.status, headers });
    }
    return json({ error: 'Not found' }, 404);
  }
  discordLoginOwner(sub) {
    return this.sql
      .exec('SELECT slug FROM discord_login_identities WHERE subject=?', sub)
      .toArray()[0]?.slug;
  }
  discordLoginLinked(slug) {
    return Boolean(
      this.sql.exec('SELECT subject FROM discord_login_identities WHERE slug=?', slug).toArray()[0]
    );
  }
  async discordLogin(req, op) {
    const config = discordLoginConfig(this.env, req),
      u = new URL(req.url);
    if (op === 'callback' && req.method === 'GET') {
      const relay = discordLoginRelay(u);
      if (relay) return googleRedirect(relay);
    }
    if (op === 'status' && req.method === 'GET') {
      const s = await this.session(req);
      const pending = cookieValue(req, 'discord_login_pending');
      const row = keyPattern.test(pending)
        ? this.sql
            .exec(
              'SELECT subject FROM discord_login_pending WHERE token=? AND expires>?',
              await digest(pending),
              Date.now()
            )
            .toArray()[0]
        : null;
      return json({
        enabled: Boolean(config),
        linked: Boolean(s && this.discordLoginLinked(s.slug)),
        pending: Boolean(config && row && !s)
      });
    }
    if (!config) {
      if (op === 'callback' && req.method === 'GET')
        return googleRedirect(u.origin + '/profiles/?reason=config&discord=error', [
          googleCookie('discord_login_state', '', 0)
        ]);
      return json({ error: 'Discord sign-in is unavailable right now. (config)' }, 503);
    }
    const home = config.origin + '/profiles/';
    if (op === 'callback' && req.method === 'GET') {
      const raw = u.searchParams.get('state') || '',
        prefix = config.custom ? 'login-site-' : 'login-',
        state = raw.startsWith(prefix) ? raw.slice(prefix.length) : '',
        browser = cookieValue(req, 'discord_login_state');
      const clear = googleCookie('discord_login_state', '', 0);
      const fail = (reason) =>
        googleRedirect(home + '?reason=' + reason + '&discord=error', [clear]);
      if (!keyPattern.test(state || '')) return fail('state');
      if (!keyPattern.test(browser) || !equal(state, browser)) return fail('browser');
      const key = await digest(state);
      const flow = this.sql
        .exec('SELECT * FROM discord_login_flows WHERE token=? AND expires>?', key, Date.now())
        .toArray()[0];
      this.sql.exec('DELETE FROM discord_login_flows WHERE token=?', key);
      const code = u.searchParams.get('code');
      if (!flow) return fail('expired');
      if (flow.verifier !== config.origin && (config.custom || flow.verifier !== ''))
        return fail('origin');
      if (u.searchParams.get('error') === 'access_denied') return fail('cancelled');
      if (!code || code.length > 512 || u.searchParams.has('error')) return fail('grant');
      const identity = await discordLoginIdentity(config, code);
      if (identity.error) return fail(identity.error);
      const sub = identity.id;
      const current = await this.session(req),
        linked = this.discordLoginOwner(sub);
      if (flow.owner) {
        const [owner, sessionToken] = flow.owner.split(':');
        if (current?.slug !== owner || current.token !== sessionToken || !this.account(owner))
          return fail('session');
        if ((linked && linked !== owner) || (this.discordLoginLinked(owner) && linked !== owner))
          return fail('duplicate');
        if (!linked) this.sql.exec('INSERT INTO discord_login_identities VALUES (?,?)', sub, owner);
        return googleRedirect(home + '?discord=linked', [clear]);
      }
      if (current) return fail('session');
      if (linked) {
        const account = this.account(linked);
        if (!account) return fail('account');
        const result = await this.newSession(linked, undefined, account.password);
        if (!result.ok) return fail('session');
        return googleRedirect(home + '?discord=success', [clear, result.headers.get('Set-Cookie')]);
      }
      const pending = randomKey(),
        hash = await digest(pending);
      this.sql.exec('DELETE FROM discord_login_pending WHERE expires<=?', Date.now());
      if (this.sql.exec('SELECT COUNT(*) AS n FROM discord_login_pending').one().n >= 2000)
        return fail('rate');
      this.sql.exec(
        'INSERT INTO discord_login_pending VALUES (?,?,?)',
        hash,
        sub,
        Date.now() + 600000
      );
      return googleRedirect(home + '?discord=choose', [
        clear,
        googleCookie('discord_login_pending', pending)
      ]);
    }
    if (req.method !== 'POST' || req.headers.get('Origin') !== u.origin)
      return json({ error: 'Invalid request' }, 403);
    if (!req.headers.get('Content-Type')?.startsWith('application/json'))
      return json({ error: 'JSON required' }, 415);
    if (!this.permit(req, 'discord-login:' + op, 20))
      return json({ error: 'Try again later' }, 429);
    if (op === 'cancel') {
      const pending = cookieValue(req, 'discord_login_pending');
      if (keyPattern.test(pending))
        this.sql.exec('DELETE FROM discord_login_pending WHERE token=?', await digest(pending));
      return json({ ok: true }, 200, googleCookie('discord_login_pending', '', 0));
    }
    if (op === 'start') {
      const s = await this.session(req);
      let input;
      try {
        input = await body(req, 4096);
      } catch {
        return json({ error: 'Invalid request' }, 400);
      }
      if (s) {
        const account = this.account(s.slug);
        if (this.discordLoginLinked(s.slug))
          return json({ error: 'Discord is already connected' }, 409);
        if (
          !account ||
          (!passwordless(account) &&
            (typeof input?.current !== 'string' ||
              input.current.length > 128 ||
              !equal(await passwordHash(input.current, account.salt), account.password))) ||
          this.account(s.slug)?.password !== account.password
        )
          return json({ error: 'Enter your current password to connect Discord' }, 403);
        if ((await this.session(req))?.token !== s.token)
          return json({ error: 'Session expired' }, 401);
      }
      const state = randomKey(),
        verifier = config.origin,
        token = await digest(state);
      this.sql.exec('DELETE FROM discord_login_flows WHERE expires<=?', Date.now());
      if (this.sql.exec('SELECT COUNT(*) AS n FROM discord_login_flows').one().n >= 2000)
        return json({ error: 'Try again later' }, 429);
      this.sql.exec(
        'INSERT INTO discord_login_flows VALUES (?,?,?,?)',
        token,
        verifier,
        s ? s.slug + ':' + s.token : '',
        Date.now() + 600000
      );
      return json(
        { url: discordLoginURL(config, state) },
        200,
        googleCookie('discord_login_state', state)
      );
    }
    if (op === 'claim') {
      if (await this.session(req))
        return json({ error: 'Log out before creating another account' }, 409);
      let p;
      try {
        p = await body(req, 4096);
      } catch {
        return json({ error: 'Invalid request' }, 400);
      }
      const id = typeof p?.username === 'string' ? p.username.trim().toLowerCase() : '';
      if (!validUsername(id))
        return json({ error: 'Choose a valid username (3–24 characters)' }, 400);
      const pending = cookieValue(req, 'discord_login_pending');
      if (!keyPattern.test(pending)) return json({ error: 'Sign in with Discord again' }, 401);
      const hash = await digest(pending);
      const row = this.sql
        .exec(
          'SELECT subject FROM discord_login_pending WHERE token=? AND expires>?',
          hash,
          Date.now()
        )
        .toArray()[0];
      if (!row) return json({ error: 'Sign in with Discord again' }, 401);
      if (this.account(id) || this.row(id) || this.discordLoginOwner(row.subject))
        return json(
          {
            error:
              'Username or Discord account already in use. Existing users must sign in first and link Discord.'
          },
          409
        );
      if (this.sql.exec('SELECT COUNT(*) AS n FROM accounts').one().n >= 1000)
        return json({ error: 'Account capacity reached' }, 503);
      // Discord accounts do not require a local password.
      this.storage.transactionSync(() => {
        this.sql.exec(
          'INSERT INTO accounts VALUES (?,?,?,?)',
          id,
          randomKey(),
          'discord-only:' + randomKey(),
          'discord-only'
        );
        this.sql.exec('INSERT INTO discord_login_identities VALUES (?,?)', row.subject, id);
        this.sql.exec('DELETE FROM discord_login_pending WHERE token=?', hash);
      });
      const result = await this.newSession(id, undefined, this.account(id).password);
      const headers = new Headers(result.headers);
      headers.append('Set-Cookie', googleCookie('discord_login_pending', '', 0));
      return new Response(result.body, { status: result.status, headers });
    }
    return json({ error: 'Not found' }, 404);
  }
  async auth(req, op) {
    if (
      op === 'features/discord-callback' &&
      new URL(req.url).searchParams.get('state')?.startsWith('login-')
    )
      return this.discordLogin(req, 'callback');
    if (op.startsWith('discord/') && op !== 'discord/callback')
      return this.discordLogin(req, op.slice(8));
    if (op.startsWith('features/')) return accountFeature(this, req, op.slice(9));
    if (op.startsWith('google/')) return this.google(req, op.slice(7));
    if (op === 'me' && req.method === 'GET') {
      const s = await this.session(req);
      return json({
        username: s?.slug || null,
        hasProfile: Boolean(s && this.row(s.slug)),
        googleOnly: Boolean(s && this.account(s.slug)?.password.startsWith('google-only:')),
        discordOnly: Boolean(s && this.account(s.slug)?.password.startsWith('discord-only:'))
      });
    }
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
    if (req.headers.get('Origin') !== new URL(req.url).origin)
      return json({ error: 'Origin not allowed' }, 403);
    if (op === 'logout') {
      const s = await this.session(req);
      if (s) this.sql.exec('DELETE FROM sessions WHERE token=?', s.token);
      return json({ ok: true }, 200, sessionCookie('', 0));
    }
    if (!['register', 'login', 'recover', 'password'].includes(op))
      return json({ error: 'Not found' }, 404);
    if (!req.headers.get('Content-Type')?.startsWith('application/json'))
      return json({ error: 'JSON required' }, 415);
    if (!this.permit(req, 'auth:' + op, op === 'register' ? 5 : 20))
      return json({ error: 'Too many attempts. Try again later.' }, 429);
    let p;
    try {
      p = await body(req, 4096);
    } catch {
      return json({ error: 'Invalid request' }, 400);
    }
    if (!p || typeof p !== 'object') return json({ error: 'Invalid request' }, 400);
    const id = typeof p.username === 'string' ? p.username.trim().toLowerCase() : '';
    if (!validUsername(id) || !validPassword(p.password))
      return json({ error: 'Use a valid username and a password of 8–128 characters.' }, 400);
    if (op === 'register') {
      if (this.account(id)) return json({ error: 'Username is already taken' }, 409);
      const old = this.row(id);
      if (old && (!keyPattern.test(p.editKey || '') || !equal(await digest(p.editKey), old.secret)))
        return json(
          { error: 'This profile already exists. Enter its original edit key to claim it.' },
          409
        );
      const salt = randomKey(),
        recovery = randomKey();
      const password = await passwordHash(p.password, salt),
        recoveryHash = await digest(recovery);
      // Recheck username availability after hashing.
      if (this.account(id)) return json({ error: 'Username is already taken' }, 409);
      const latest = this.row(id);
      if ((latest?.secret || null) !== (old?.secret || null))
        return json({ error: 'Profile changed. Try again.' }, 409);
      if (this.sql.exec('SELECT COUNT(*) AS n FROM accounts').one().n >= 1000)
        return json({ error: 'Account capacity reached' }, 503);
      this.sql.exec('INSERT INTO accounts VALUES (?,?,?,?)', id, salt, password, recoveryHash);
      if (latest) this.sql.exec('UPDATE profiles SET secret=? WHERE slug=?', 'account', id);
      return this.newSession(id, recovery, password);
    }
    const account = this.account(id);
    if ((op === 'login' || op === 'recover') && !this.permitAccount(id, op))
      return json({ error: 'Too many attempts. Try again later.' }, 429);
    if (op === 'login') {
      const computed = await passwordHash(p.password, account?.salt || '0'.repeat(64));
      if (!account || !equal(computed, account.password))
        return json({ error: 'Incorrect username or password' }, 401);
      this.sql.exec('DELETE FROM auth_limits WHERE bucket=?', 'login:' + id);
      if (this.account(id)?.password !== account.password)
        return json({ error: 'Account changed. Try again.' }, 409);
      return this.newSession(id, undefined, account.password);
    }
    if (op === 'recover') {
      if (
        !account ||
        !keyPattern.test(p.recovery || '') ||
        !equal(await digest(p.recovery), account.recovery)
      )
        return json({ error: 'Invalid recovery key' }, 403);
    } else {
      const s = await this.session(req);
      if (
        !account ||
        s?.slug !== id ||
        typeof p.current !== 'string' ||
        p.current.length > 128 ||
        !equal(await passwordHash(p.current, account.salt), account.password)
      )
        return json({ error: 'Current password is incorrect' }, 403);
    }
    const salt = randomKey(),
      recovery = randomKey(),
      password = await passwordHash(p.password, salt),
      recoveryHash = await digest(recovery);
    if (this.account(id)?.password !== account.password)
      return json({ error: 'Account changed. Try again.' }, 409);
    this.sql.exec(
      'UPDATE accounts SET salt=?,password=?,recovery=? WHERE slug=?',
      salt,
      password,
      recoveryHash,
      id
    );
    this.sql.exec('DELETE FROM sessions WHERE slug=?', id);
    return this.newSession(id, recovery, password);
  }
  async fetch(req) {
    const u = new URL(req.url);
    if (u.pathname.startsWith('/api/account/'))
      return this.auth(req, u.pathname.slice('/api/account/'.length));
    // Profile routes, including reports.
    const parts = u.pathname.split('/').filter(Boolean),
      id = parts[2] || '',
      op = parts[3] || '';
    const token = (req.headers.get('Authorization') || '').replace(/^Bearer /, '');
    const admin = this.env.GUESTBOOK_ADMIN_TOKEN;
    const isAdmin = async () =>
      typeof admin === 'string' &&
      Boolean(admin.trim()) &&
      Boolean(token) &&
      this.permit(req, 'legacy-admin', 60) &&
      token.length <= 512 &&
      (await digest(token)) === (await digest(admin));
    if (req.method === 'GET' && id === 'admin') {
      if (!(await isAdmin())) return json({ error: 'Not authorized' }, 403);
      return json({
        reports: this.sql
          .exec('SELECT slug,count FROM reports ORDER BY count DESC LIMIT 100')
          .toArray()
      });
    }
    if (
      slugPattern.test(id) &&
      parts.length === 4 &&
      ['social', 'avatar', 'click', 'audio', 'widgets', 'comments'].includes(op)
    )
      return profileFeature(this, req, id, op);
    if (!slugPattern.test(id) || parts.length > 4) return json({ error: 'Profile not found' }, 404);
    if (req.method === 'GET' && !op) {
      const row = this.row(id);
      return row
        ? json({ profile: JSON.parse(row.data) })
        : json({ error: 'Profile not found' }, 404);
    }
    if (req.headers.get('Origin') !== u.origin) return json({ error: 'Origin not allowed' }, 403);
    if (!validUsername(id) && !this.row(id)) return json({ error: 'Reserved username' }, 400);
    if (op === 'report' && req.method === 'POST') {
      if (!this.permit(req, 'report', 8)) return json({ error: 'Try again later' }, 429);
      if (!this.row(id)) return json({ error: 'Profile not found' }, 404);
      this.sql.exec(
        'INSERT INTO reports VALUES (?,1) ON CONFLICT(slug) DO UPDATE SET count=count+1',
        id
      );
      return json({ ok: true });
    }
    if (op) return json({ error: 'Not found' }, 404);
    const session = await this.session(req),
      account = this.account(id),
      owner = session?.slug === id;
    if (req.method === 'DELETE') {
      const row = this.row(id);
      const adminAllowed = await isAdmin();
      if (
        !row ||
        (!adminAllowed &&
          !(account
            ? owner && (await this.session(req))?.slug === id
            : keyPattern.test(token) && equal(await digest(token), row.secret)))
      )
        return json({ error: 'Not authorized' }, 403);
      if (!adminAllowed && Boolean(this.account(id)) !== Boolean(account))
        return json({ error: 'Account changed' }, 409);
      this.sql.exec(
        'DELETE FROM comment_reports WHERE comment_id IN (SELECT id FROM profile_comments WHERE profile=?)',
        id
      );
      this.sql.exec('DELETE FROM profile_comments WHERE profile=?', id);
      this.sql.exec('DELETE FROM profile_widgets WHERE slug=?', id);
      this.sql.exec('DELETE FROM profiles WHERE slug=?', id);
      this.sql.exec('DELETE FROM reports WHERE slug=?', id);
      return json({ ok: true });
    }
    if (!['POST', 'PUT'].includes(req.method)) return json({ error: 'Method not allowed' }, 405);
    if (account && !owner) return json({ error: 'Log in to your own account first' }, 401);
    if (!account && (req.method === 'POST' || !keyPattern.test(token)))
      return json({ error: 'Create an account or claim an existing profile first' }, 401);
    if (!req.headers.get('Content-Type')?.startsWith('application/json'))
      return json({ error: 'JSON required' }, 415);
    if (!this.permit(req, req.method, req.method === 'POST' ? 5 : 100))
      return json({ error: 'Too many requests; try later' }, 429);
    let p;
    try {
      p = validateProfile(await body(req));
    } catch {
      return json({ error: 'Invalid or oversized profile' }, 400);
    }
    if (!p || p.slug !== id)
      return json({ error: 'Check your username, images, links and songs' }, 400);
    if (
      p.songs.includes('custom-1') &&
      !this.sql.exec('SELECT slug FROM custom_audio WHERE slug=?', id).toArray().length
    )
      return json({ error: 'Upload your custom song before publishing' }, 400);
    const secret = account ? 'account' : await digest(token);
    if (account && (await this.session(req))?.slug !== id)
      return json({ error: 'Session expired' }, 401);
    const row = this.row(id),
      now = Date.now();
    if (Boolean(this.account(id)) !== Boolean(account))
      return json({ error: 'Account changed. Reload and try again.' }, 409);
    if (req.method === 'POST') {
      if (row) return json({ error: 'Username already taken' }, 409);
      if (this.sql.exec('SELECT COUNT(*) AS n FROM profiles').one().n >= 1000)
        return json({ error: 'Profile capacity reached' }, 503);
      this.sql.exec('INSERT INTO profiles VALUES (?,?,?,?)', id, secret, JSON.stringify(p), now);
    } else {
      if (!row || (!account && !equal(row.secret, secret)))
        return json({ error: 'Wrong edit key' }, 403);
      this.sql.exec(
        'UPDATE profiles SET data=?,updated=? WHERE slug=?',
        JSON.stringify(p),
        now,
        id
      );
    }
    return json({ profile: p }, req.method === 'POST' ? 201 : 200);
  }
}
export function profiles(req, env) {
  return env.PROFILES
    ? env.PROFILES.get(env.PROFILES.idFromName('public')).fetch(req)
    : json({ error: 'Profile service unavailable' }, 503);
}
