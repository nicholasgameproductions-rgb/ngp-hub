import { blockedSiteAsset, secureSiteAsset } from './site-protection.js';
import { handle as handleTyping } from './typing-svg/worker.js';
import { serviceStatus, serviceDetail } from './service-status.js';
import { profiles, validUsername } from './profiles.js';
export { Profiles } from './profiles.js';
import { tickDiscord, discordGatewayHealth } from './discord-gateway.js';
export { DiscordGateway } from './discord-gateway.js';
import { live } from './live.js';
export { HubLive } from './live.js';
import { visits } from './visits.js';
export { Visits } from './visits.js';
import { listening } from './listening.js';
export { ListeningRoom } from './listening.js';
import { guestbook } from './guestbook.js';
import { discordStatus } from './discord.js';
export { Guestbook } from './guestbook.js';

const BASE = 'https://topeaglerservers.com/api/status/';
const identifiers = ['play.nicholasgp.lol', 'nicholasgp.eagler.host'];
const repos =
  'https://api.github.com/users/nicholasgameproductions-rgb/repos?sort=pushed&direction=desc&per_page=30';
const allowed = new Set([
  'ngpmath',
  'ngp-connect',
  'ngpclientfr',
  'nicholasSMPstatus',
  'ngp-typing-svg',
  'ngp-ai',
  'eaglerubg',
  'ngp-hub'
]);
let repoActivitySnapshot = null;
const headers = { 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' };
const num = (x) =>
  x === null || x === undefined || x === '' ? null : Number.isFinite(Number(x)) ? Number(x) : null;
export function normalizeStatus(data, id, now = Date.now()) {
  const s = data?.server;
  if (data?.success === false || !s || typeof s.online !== 'boolean')
    throw Error('Invalid status payload');
  const timestamp = s.lastChecked ?? data.timestamp ?? null;
  const time = timestamp === null ? NaN : new Date(timestamp).getTime();
  if (Number.isFinite(time) && now - time > 180000)
    throw Error('Status provider returned old data');
  return {
    success: true,
    source: id,
    timestamp,
    server: {
      online: s.online,
      players: { online: num(s.players?.online), max: num(s.players?.max) },
      ping: { time: num(typeof s.ping === 'object' ? s.ping?.time : s.ping) },
      version: typeof s.version === 'string' ? s.version : null,
      lastChecked: s.lastChecked ?? null
    }
  };
}
async function getJSON(url, fetcher = fetch) {
  const r = await fetcher(url, {
    headers: { Accept: 'application/json', 'User-Agent': 'NicholasSMP-Status/6.0' },
    signal: AbortSignal.timeout(4500)
  });
  if (!r.ok) throw Error('HTTP ' + r.status);
  return r.json();
}

export function retryDelay(value, now = Date.now()) {
  const s = String(value ?? '').trim();
  const parsed = /^\d+$/.test(s) ? Number(s) * 1000 : Date.parse(s) - now;
  return Math.max(300000, Number.isFinite(parsed) ? parsed : 0);
}
export async function queryStatus(fetcher = fetch, now = Date.now()) {
  const failures = [];
  for (const id of identifiers) {
    try {
      const r = await fetcher(BASE + encodeURIComponent(id), {
        headers: { Accept: 'application/json', 'User-Agent': 'NicholasSMP-Status/7.0' },
        signal: AbortSignal.timeout(4500)
      });
      if (r.status === 429)
        return {
          success: false,
          rateLimited: true,
          retryMs: retryDelay(r.headers.get('Retry-After'), now),
          error: 'Status provider rate limited',
          attempts: [...failures, { source: id, reason: 'HTTP 429' }]
        };
      if (r.status === 404) {
        failures.push({ source: id, reason: 'HTTP 404' });
        continue;
      }
      if (!r.ok) throw Error('HTTP ' + r.status);
      return normalizeStatus(await r.json(), id, now);
    } catch (e) {
      failures.push({ source: id, reason: String(e.message || e).slice(0, 100) });
      break;
    }
  }
  return { success: false, error: 'Status provider unavailable', attempts: failures };
}
// One status request at a time. No need to DDOS the damn status API ourselves.
export function createStatusService({ query = queryStatus, clock = Date.now } = {}) {
  let memory = null,
    inFlight = null;
  return async function status(cache, key) {
    if (inFlight) return inFlight;
    inFlight = (async () => {
      let entry = memory;
      if (cache)
        try {
          const r = await cache.match(key);
          if (r) {
            const cached = await r.json();
            if (
              cached &&
              Number.isFinite(cached.checkedAt) &&
              (!entry || cached.checkedAt > entry.checkedAt)
            )
              entry = cached;
          }
        } catch {}
      let now = clock();
      if (!entry || now >= entry.nextAt) {
        const data = await query();
        now = clock();
        const good = data.success
          ? { ...data, timestamp: data.timestamp ?? new Date(now).toISOString() }
          : (entry?.good ?? null);
        const delay = data.success
          ? 120000
          : data.rateLimited
            ? Math.max(300000, data.retryMs || 0)
            : 120000;
        entry = {
          checkedAt: now,
          nextAt: now + delay,
          good,
          failed: !data.success,
          rateLimited: data.rateLimited === true
        };
        memory = entry;
        if (cache)
          try {
            await cache.put(
              key,
              Response.json(entry, { headers: { 'Cache-Control': 'public, max-age=86400' } })
            );
          } catch {}
      } else memory = entry;
      const remaining = Math.max(1, Math.ceil((entry.nextAt - clock()) / 1000));
      const meta = { retryAfterSeconds: remaining, rateLimited: entry.rateLimited };
      if (entry.good) return { ...entry.good, ...meta, stale: entry.failed };
      return {
        success: false,
        error: entry.rateLimited ? 'Status provider rate limited' : 'Status provider unavailable',
        ...meta
      };
    })();
    try {
      return await inFlight;
    } finally {
      inFlight = null;
    }
  };
}
const getStatus = createStatusService();
// User-generated content requires a restrictive CSP.
function secureProfilePage(response) {
  const headers = new Headers(response.headers);
  headers.set(
    'Content-Security-Policy',
    "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://cdn.discordapp.com https://ngp-typing-svg.nicholasgameproductions.workers.dev; media-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
  );
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Cross-Origin-Resource-Policy', 'same-origin');
  headers.set('Referrer-Policy', 'no-referrer');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  headers.set('Cache-Control', 'no-cache');
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}
const clientOrigin = 'https://nicholasgameproductions-rgb.github.io';
const clientPrefix = '/ngpclientfr/';
const clientRootFiles = new Set([
  'client-ui.css',
  'controller.js',
  'favicon.png',
  'files.css',
  'friends.js',
  'hub-embed.js',
  'java-bridge.js',
  'java-setup.html',
  'js-startup.js',
  'loading-preview.png',
  'logo.png',
  'music.js',
  'ngskin.png',
  'presence-config.json',
  'presence.js',
  'server-directory-r17.json',
  'server-directory.js',
  'settings.js',
  'shell.js',
  'skin-patch.js',
  'skin-tools.js',
  'sound-preview.png',
  'splashes-r20.txt',
  'startup-assets.js',
  'themes.js',
  'wasm-screens.js',
  'wasm-worlds.js',
  'world-shaders.js',
  'THIRD-PARTY-NOTICES.txt'
]);
export function clientLink(url) {
  if (/^\/(?:client|play)\/admin\/?$/.test(url.pathname)) return url.origin + '/admin/?service=client';
  if (url.pathname === '/client/') return url.origin + '/play/' + url.search;
  const path = url.pathname.replace(/\/+$/, '');
  const build =
    path === '/client/wasm' ? '1_1UT12/WASM/' : path === '/client/js' ? '1_1UT13/JS/' : null;
  if (!build) return null;
  const target = new URL('/client/files/' + build, url.origin);
  target.searchParams.set('build', 'r20-world-height');
  if (url.searchParams.get('java') !== '1') target.searchParams.set('java', '0');
  if (url.searchParams.get('join') === 'smp') target.searchParams.set('server', 'wss://nicholasgp.eagler.host');
  return target.href;
}
export function clientAsset(url) {
  if (!url.pathname.startsWith('/client/')) return null;
  const path = url.pathname.slice(8);
  // only public game files, not the rest of the repository
  if (blockedSiteAsset(url.pathname)) return null;
  if (!/^[a-zA-Z0-9_./-]+$/.test(path) || path.split('/').some((p) => p === '.' || p === '..'))
    return null;
  const build = /^files\/(?:1_1UT12\/WASM|1_1UT13\/JS)\/(?:[a-zA-Z0-9_./-]*)$/.test(path);
  const shared = /^(?:music|themes|lan)\/[a-zA-Z0-9_./-]+$/.test(path);
  if (!build && !shared && !clientRootFiles.has(path)) return null;
  return new URL(
    clientPrefix + path + (build && path.endsWith('/') ? 'index.html' : '') + url.search,
    clientOrigin
  );
}
// Stream the big files. The Worker does not need to eat 12 MB for every download.
export async function serveClient(request, url, fetcher = fetch) {
  let target = clientAsset(url);
  if (!target) return new Response('Client asset not found', { status: 404 });
  const requestHeaders = new Headers();
  for (const name of ['accept', 'range', 'if-range', 'if-none-match', 'if-modified-since']) {
    const value = request.headers.get(name);
    if (value) requestHeaders.set(name, value);
  }
  let upstream;
  try {
    for (let i = 0; i < 3; i++) {
      upstream = await fetcher(target.href, {
        method: request.method,
        headers: requestHeaders,
        redirect: 'manual'
      });
      if (![301, 302, 303, 307, 308].includes(upstream.status)) break;
      const location = upstream.headers.get('location');
      if (!location) throw Error('Missing redirect');
      const next = new URL(location, target);
      if (next.origin !== clientOrigin || !next.pathname.startsWith(clientPrefix))
        throw Error('Unexpected asset redirect');
      const local = new URL(
        '/client/' + next.pathname.slice(clientPrefix.length) + next.search,
        url.origin
      );
      if (!clientAsset(local)) throw Error('Unexpected asset path');
      target = next;
    }
    if ([301, 302, 303, 307, 308].includes(upstream.status))
      throw Error('Too many asset redirects');
  } catch {
    return new Response('NGP Client assets are temporarily unavailable. Try again.', {
      status: 502,
      headers: { 'Cache-Control': 'no-store' }
    });
  }
  if (!upstream.ok && upstream.status !== 304 && upstream.status !== 416)
    return new Response('Client asset unavailable', {
      status: upstream.status,
      headers: { 'Cache-Control': 'no-store' }
    });
  const out = new Headers();
  for (const name of [
    'content-type',
    'content-range',
    'accept-ranges',
    'etag',
    'last-modified',
    'cache-control',
    'content-encoding',
    'vary'
  ]) {
    const value = upstream.headers.get(name);
    if (value) out.set(name, value);
  }
  const path = target.pathname;
  if (/\.m?js$/.test(path)) out.set('content-type', 'text/javascript; charset=utf-8');
  else if (/\.wasm$/.test(path)) out.set('content-type', 'application/wasm');
  else if (/\.(?:epk|epw)\.\d+$/.test(path)) out.set('content-type', 'application/octet-stream');
  else if (/(?:\/|\.html)$/.test(path)) {
    out.set('content-type', 'text/html; charset=utf-8');
    out.set('cache-control', 'no-cache');
  }
  out.set('X-Content-Type-Options', 'nosniff');
  out.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  // no upstream cookies or service worker scope headers
  return new Response(request.method === 'HEAD' || upstream.status === 304 ? null : upstream.body, {
    status: upstream.status,
    headers: out
  });
}
export default {
  scheduled(controller, env, ctx) {
    ctx.waitUntil(tickDiscord(env));
  },
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/typingsvg' || url.pathname.startsWith('/typingsvg/')) return handleTyping(request);
    if (['GET', 'HEAD'].includes(request.method)) {
      const target = clientLink(url);
      if (target) return Response.redirect(target, 302);
      // directory URLs need the trailing slash for relative game files
      if (/^\/client\/files\/(?:1_1UT12\/WASM|1_1UT13\/JS)$/.test(url.pathname))
        return Response.redirect(url.origin + url.pathname + '/' + url.search, 302);
      if (url.pathname.startsWith('/client/')) return serveClient(request, url);
    }
    if (url.pathname === '/api/discord/health' && request.method === 'GET') {
      return Response.json(await discordGatewayHealth(env), { headers });
    }
    if (!url.pathname.startsWith('/api/')) {
      if (blockedSiteAsset(url.pathname)) return new Response('Not found', {status: 404, headers});
      const asset = await env.ASSETS.fetch(request);
      if (asset.status !== 404 || !['GET', 'HEAD'].includes(request.method))
        return /^\/(?:profiles|admin)\/?(?:index\.html)?$/.test(url.pathname) && asset.ok
          ? secureProfilePage(asset)
          : secureSiteAsset(asset);
      const match = /^\/([a-zA-Z0-9][a-zA-Z0-9_-]{2,23})\/?$/.exec(url.pathname);
      if (!match || !validUsername(match[1].toLowerCase())) return secureSiteAsset(asset);
      const slug = match[1].toLowerCase();
      if (url.pathname !== '/' + slug) return Response.redirect(url.origin + '/' + slug, 308);
      const target = new URL('/profiles/', url.origin);
      const check = await profiles(new Request(new URL('/api/profiles/' + slug, url.origin)), env);
      if (check.status !== 200 && check.status !== 404)
        return new Response('Profile service unavailable', { status: 503 });
      const page = await env.ASSETS.fetch(new Request(target, { method: request.method }));
      if (check.status === 404 && page.ok)
        return secureProfilePage(new Response(page.body, { status: 404, headers: page.headers }));
      if (page.ok && check.ok && request.method === 'GET' && typeof HTMLRewriter !== 'undefined') {
        const { profile: p } = await check.json();
        const publicOrigin =
          url.origin === 'https://ngp-lol.nicholasgameproductions.workers.dev'
            ? 'https://nicholasgp.lol'
            : url.origin;
        const canonical = publicOrigin + '/' + slug;
        const meta = [
          ['og:title', p.name + ' (@' + slug + ')'],
          ['og:description', p.bio || 'NGP profile'],
          ['og:url', canonical],
          ['og:type', 'profile'],
          [
            'og:image',
            p.avatar
              ? publicOrigin + '/api/profiles/' + slug + '/avatar'
              : publicOrigin + '/nicholasgp-avatar.png'
          ]
        ];
        const rewriter = new HTMLRewriter()
          .on('title', {
            element(el) {
              el.setInnerContent(p.name + ' / NGP');
            }
          })
          .on('link[rel="canonical"]', {
            element(el) {
              el.setAttribute('href', canonical);
            }
          })
          .on('meta[name="description"]', {
            element(el) {
              el.setAttribute('content', p.bio || 'NGP profile');
            }
          });
        for (const [key, value] of meta)
          rewriter.on('meta[property="' + key + '"]', {
            element(el) {
              el.setAttribute('content', value);
            }
          });
        return secureProfilePage(rewriter.transform(page));
      }
      return page.ok ? secureProfilePage(page) : page;
    }
    if (url.pathname.startsWith('/api/profiles/') || url.pathname.startsWith('/api/account/'))
      return profiles(request, env);
    if (url.pathname === '/api/presence' || url.pathname.startsWith('/api/voice/'))
      return live(request, env);
    if (url.pathname === '/api/visits') return visits(request, env);
    const profileVisit = /^\/api\/profile-views\/([a-z0-9][a-z0-9_-]{2,23})$/.exec(url.pathname);
    if (profileVisit) {
      const slug = profileVisit[1];
      if (!['GET', 'POST'].includes(request.method))
        return Response.json({ error: 'Method not allowed' }, { status: 405, headers });
      const check = await profiles(new Request(new URL('/api/profiles/' + slug, url.origin)), env);
      if (!check.ok)
        return Response.json({ error: 'Profile unavailable' }, { status: check.status, headers });
      if (request.method === 'GET' && url.searchParams.get('stats') === '1') {
        const session = await profiles(
          new Request(new URL('/api/account/me', url.origin), {
            headers: { Cookie: request.headers.get('Cookie') || '' }
          }),
          env
        );
        if (!session.ok || (await session.json()).username !== slug)
          return Response.json({ error: 'Not authorized' }, { status: 403, headers });
      }
      if (request.method === 'POST') {
        if (request.headers.get('Origin') !== url.origin)
          return Response.json({ error: 'Origin not allowed' }, { status: 403, headers });
        const session = await profiles(
          new Request(new URL('/api/account/me', url.origin), {
            headers: { Cookie: request.headers.get('Cookie') || '' }
          }),
          env
        );
        if (!session.ok)
          return Response.json({ error: 'Account service unavailable' }, { status: 503, headers });
        if ((await session.json()).username === slug)
          return visits(new Request(new URL(url.pathname, url.origin)), env, 'profile:' + slug);
      }
      return visits(request, env, 'profile:' + slug);
    }
    if (url.pathname === '/api/listening') return listening(request, env);
    if (url.pathname === '/api/guestbook' || url.pathname === '/api/guestbook/admin')
      return guestbook(request, env);
    if (url.pathname === '/api/discord' && request.method === 'GET')
      return discordStatus(request, env);
    if (
      request.method !== 'GET' &&
      !(
        request.method === 'HEAD' &&
        (url.pathname === '/api/intro-audio' || url.pathname.startsWith('/api/audio/'))
      )
    )
      return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET' } });
    if (url.pathname === '/api/services/detail') {
      const detail = await serviceDetail(url.searchParams.get('service'));
      return Response.json(detail || {error:'Unknown service'}, {status:detail?200:404,headers});
    }
    if (url.pathname === '/api/services')
      return Response.json(await serviceStatus(), { headers });
    if (url.pathname === '/api/health')
      return Response.json({ ok: true, service: 'ngp-hub', version: '3.2.0' }, { headers });
    if (url.pathname === '/api/intro-audio' || url.pathname.startsWith('/api/audio/')) {
      const file =
        url.pathname === '/api/intro-audio'
          ? 'track-145.ogg'
          : url.pathname.slice('/api/audio/'.length);
      if (!/^track-(?:0[1-9]|[1-9][0-9]|1[0-3][0-9]|14[0-5])\.(?:ogg|m4a)$/.test(file))
        return Response.json({ error: 'Track not found' }, { status: 404, headers });
      const sources = [
        'https://raw.githubusercontent.com/nicholasgameproductions-rgb/ngpclientfr/main/music/' +
          file,
        'https://cdn.jsdelivr.net/gh/nicholasgameproductions-rgb/ngpclientfr@main/music/' + file,
        'https://nicholasgameproductions-rgb.github.io/ngpclientfr/music/' + file
      ];
      const range = request.headers.get('Range');
      for (const source of sources) {
        try {
          const upstream = await fetch(source, {
            method: request.method,
            headers: range ? { Range: range } : {},
            signal: AbortSignal.timeout(10000)
          });
          if (upstream.status !== 200 && upstream.status !== 206) {
            upstream.body?.cancel();
            continue;
          }
          const type = upstream.headers.get('Content-Type') || '';
          if (/text\/html|application\/json/i.test(type)) {
            upstream.body?.cancel();
            continue;
          }
          const responseHeaders = new Headers({
            'Content-Type': file.endsWith('.m4a') ? 'audio/mp4' : 'audio/ogg',
            'Cache-Control': 'public, max-age=3600',
            'X-Content-Type-Options': 'nosniff'
          });
          for (const key of [
            'Content-Length',
            'Content-Range',
            'Accept-Ranges',
            'ETag',
            'Last-Modified'
          ]) {
            const v = upstream.headers.get(key);
            if (v) responseHeaders.set(key, v);
          }
          return new Response(request.method === 'HEAD' ? null : upstream.body, {
            status: upstream.status,
            headers: responseHeaders
          });
        } catch {}
      }
      return Response.json({ error: 'Track unavailable' }, { status: 502, headers });
    }
    if (url.pathname === '/api/status') {
      // Ignore query parameters when building the cache key.
      const cache = globalThis.caches?.default,
        key = new Request(url.origin + '/api/status-cache-v3');
      const data = await getStatus(cache, key);
      return Response.json(data, { headers });
    }
    if (url.pathname === '/api/repos') {
      try {
        const force = url.searchParams.get('refresh') === '1';
        if (!force && repoActivitySnapshot && repoActivitySnapshot.expiresAt > Date.now())
          return Response.json(repoActivitySnapshot.items, {
            headers: { ...headers, 'Cache-Control': 'public,max-age=180' }
          });
        const data = await getJSON(repos);
        if (!Array.isArray(data)) throw Error('Unexpected response');
        const items = data
          .filter((r) => allowed.has(r.name) && !r.private)
          .map((r) => ({
            name: r.name,
            description: r.description,
            pushed_at: r.pushed_at,
            private: false
          }));
        const enriched = await Promise.all(items.map(async (r) => {
          const previous = repoActivitySnapshot?.items.find(item => item.name === r.name);
          if (!force && previous?.latest_commit && previous.pushed_at === r.pushed_at)
            return { ...r, latest_commit: previous.latest_commit, commit_sha: previous.commit_sha };
          try {
            const [head] = await getJSON(
              'https://api.github.com/repos/nicholasgameproductions-rgb/' +
              encodeURIComponent(r.name) + '/commits?per_page=1'
            );
            return { ...r, latest_commit: head.commit.message.trim().split(/\r?\n/, 1)[0],
              commit_sha: head.sha };
          } catch {
            return { ...r, latest_commit: '' };
          }
        }));
        repoActivitySnapshot = { items: enriched, expiresAt: Date.now() + 600000 };
        return Response.json(enriched, {
          headers: { ...headers, 'Cache-Control': 'public,max-age=180' }
        });
      } catch {
        return Response.json(
          { success: false, error: 'GitHub unavailable' },
          { status: 502, headers }
        );
      }
    }
    return Response.json({ error: 'Not found' }, { status: 404, headers });
  }
};
