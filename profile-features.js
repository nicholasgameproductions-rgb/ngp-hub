import { connectAuth } from './connect-auth.js';
import { aiAuth } from './ai-auth.js';
import {
  setupCommunity,
  communityProfile,
  communityAccount,
  communityAdmin,
  blocked
} from './profile-community.js';
import {
  setupDiscord,
  publicDiscord,
  manageDiscord,
  discordCallback,
  discordBridge
} from './discord-presence.js';
const json = (x, status = 200) =>
  Response.json(x, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
  });
const slugRE = /^[a-z0-9][a-z0-9_-]{2,23}$/;
const badgeCatalog = [
  [
    "Team",
    [
      [
        "Owner",
        "#f4b96b"
      ],
      [
        "Co-owner",
        "#efaa73"
      ],
      [
        "Manager",
        "#e7a1ba"
      ],
      [
        "Administrator",
        "#ed8c8c"
      ],
      [
        "Developer",
        "#bba1ed"
      ],
      [
        "Moderator",
        "#8ac7a0"
      ],
      [
        "Helper",
        "#8cbce6"
      ],
      [
        "Designer",
        "#e1a4d4"
      ]
    ]
  ],
  [
    "Community",
    [
      [
        "Verified",
        "#91c8ed"
      ],
      [
        "Early supporter",
        "#e4c38e"
      ],
      [
        "Contributor",
        "#a5c5a1"
      ],
      [
        "VIP",
        "#d8b0ef"
      ],
      [
        "Supporter",
        "#e9a9c3"
      ],
      [
        "Beta tester",
        "#b4c7ed"
      ],
      [
        "Bug hunter",
        "#a5cba3"
      ],
      [
        "Veteran",
        "#d5c4a7"
      ]
    ]
  ],
  [
    "Creators",
    [
      [
        "Content creator",
        "#eda8a0"
      ],
      [
        "Artist",
        "#e8a5d2"
      ],
      [
        "Musician",
        "#a6cbd8"
      ],
      [
        "Builder",
        "#a3d0b7"
      ],
      [
        "Partner",
        "#b5b0ed"
      ],
      [
        "Event host",
        "#e5bd87"
      ]
    ]
  ]
];
const badges = badgeCatalog.flatMap(([group, items]) => items.map(([name, color]) => ({ name, color, group })));
const badgeByName = new Map(badges.map(badge => [badge.name, badge]));
const DAY = 86400000,
  MAX_AUDIO = 4 * 1024 * 1024,
  CHUNK = 256 * 1024;
const one = (db, q, ...a) => db.exec(q, ...a).toArray()[0];
const rows = (db, q, ...a) => db.exec(q, ...a).toArray();
export function typingImage(value) {
  if (typeof value !== 'string' || value.length > 4200) return null;
  let url = value.trim();
  if (!url) return { url: '', text: '' };
  const markdown = /^!\[[^\]\r\n]*\]\((https:\/\/[^\r\n]+)\)$/.exec(url);
  if (markdown) url = markdown[1];
  const match = /^https:\/\/(?:ngp-typing-svg\.nicholasgameproductions\.workers\.dev\/|nicholasgp\.lol\/typingsvg\/)(?:api\/?|svg\/?|typing\.svg|gif\/?|typing\.gif|api\.gif)?\?([^\s<>"'#]+)$/.exec(url);
  if (!match || url.length > 4096) return null;
  try {
    const params = new Map();
    for (const field of match[1].split('&')) {
      const i = field.indexOf('=');
      if (i < 1) return null;
      const key = decodeURIComponent(field.slice(0, i).replace(/\+/g, ' '));
      const val = decodeURIComponent(field.slice(i + 1).replace(/\+/g, ' '));
      if (params.has(key)) return null;
      params.set(key, val);
    }
    const lines = params.get('lines') || '';
    const separator = params.get('separator') || ';';
    if (!lines.trim() || lines.length > 3000 || separator.length > 20) return null;
    const phrases = lines.split(separator).filter(s => s.trim());
    if (!phrases.length || phrases.length > 16 || phrases.some(s => Array.from(s).length > 100)) return null;
    return { url, text: phrases.join('\n') };
  } catch {
    return null;
  }
}
export function validExtras(x) {
  if (
    !x ||
    !['none', 'type', 'fade'].includes(x.bioEffect) ||
    !['default', 'crosshair', 'pointer', 'custom'].includes(x.cursor) ||
    typeof x.cursorImage !== 'string' ||
    x.cursorImage.length > 24000 ||
    !Number.isInteger(x.hotX) ||
    !Number.isInteger(x.hotY) ||
    x.hotX < 0 ||
    x.hotX > 31 ||
    x.hotY < 0 ||
    x.hotY > 31 ||
    (x.cursorSize !== undefined &&
      (!Number.isInteger(x.cursorSize) || x.cursorSize < 2 || x.cursorSize > 150))
  )
    return null;
  if (x.cursorImage && !/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(x.cursorImage))
    return null;
  if (x.cursor === 'custom' && !x.cursorImage) return null;
  const result = {
    bioEffect: x.bioEffect,
    cursor: x.cursor,
    cursorImage: x.cursorImage,
    hotX: x.hotX,
    hotY: x.hotY
  };
  if (x.cursorSize !== undefined) result.cursorSize = x.cursorSize;
  if (x.typingImage !== undefined) {
    const image = typingImage(x.typingImage);
    if (!image) return null;
    if (image.url) result.typingImage = image.url;
  }
  const enums = {
    font: ['system', 'mono', 'serif', 'rounded'],
    nameEffect: ['none', 'glow', 'shimmer'],
    cardWidth: ['compact', 'normal', 'wide'],
    linkMotion: ['none', 'lift', 'underline']
  };
  for (const [key, values] of Object.entries(enums)) {
    if (x[key] !== undefined) {
      if (!values.includes(x[key])) return null;
      result[key] = x[key];
    }
  }
  for (const [key, max] of [
    ['radius', 32],
    ['blur', 24]
  ]) {
    if (x[key] !== undefined) {
      if (!Number.isInteger(x[key]) || x[key] < 0 || x[key] > max) return null;
      result[key] = x[key];
    }
  }
  if (x.discover !== undefined) {
    if (typeof x.discover !== 'boolean') return null;
    result.discover = x.discover;
  }
  return result;
}
export function setupFeatures(db) {
  setupDiscord(db);
  setupCommunity(db);
  for (const q of [
    'CREATE TABLE IF NOT EXISTS user_settings (slug TEXT PRIMARY KEY, presence INTEGER NOT NULL DEFAULT 0, requests INTEGER NOT NULL DEFAULT 1)',
    'CREATE TABLE IF NOT EXISTS user_badges (slug TEXT NOT NULL, badge TEXT NOT NULL, PRIMARY KEY(slug,badge))',
    'CREATE TABLE IF NOT EXISTS friendships (a TEXT NOT NULL,b TEXT NOT NULL,state TEXT NOT NULL, sender TEXT NOT NULL, PRIMARY KEY(a,b))',
    'CREATE TABLE IF NOT EXISTS user_presence (slug TEXT PRIMARY KEY, track TEXT NOT NULL, expires INTEGER NOT NULL)',
    'CREATE TABLE IF NOT EXISTS link_clicks (slug TEXT NOT NULL, url TEXT NOT NULL, day INTEGER NOT NULL, count INTEGER NOT NULL, PRIMARY KEY(slug,url,day))',
    'CREATE TABLE IF NOT EXISTS custom_audio (slug TEXT PRIMARY KEY, title TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL, updated INTEGER NOT NULL)',
    'CREATE TABLE IF NOT EXISTS audio_chunks (slug TEXT NOT NULL, part INTEGER NOT NULL, bytes BLOB NOT NULL, PRIMARY KEY(slug,part))'
  ])
    db.exec(q);
}
async function limited(req, max) {
  const reader = req.body?.getReader();
  if (!reader) throw Error('Missing body');
  let n = 0,
    parts = [];
  try {
    while (true) {
      const x = await reader.read();
      if (x.done) break;
      n += x.value.byteLength;
      if (n > max) {
        await reader.cancel();
        throw Error('Too large');
      }
      parts.push(x.value);
    }
  } finally {
    reader.releaseLock();
  }
  const data = new Uint8Array(n);
  let offset = 0;
  for (const part of parts) {
    data.set(part, offset);
    offset += part.length;
  }
  return data;
}
async function payload(req) {
  if (!req.headers.get('Content-Type')?.startsWith('application/json'))
    throw Error('JSON required');
  return JSON.parse(new TextDecoder().decode(await limited(req, 4096)));
}
const settings = (db, id) =>
  one(db, 'SELECT presence,requests FROM user_settings WHERE slug=?', id) || {
    presence: 0,
    requests: 1
  };
const audioMeta = (db, id) =>
  one(db, 'SELECT title,mime,size,updated FROM custom_audio WHERE slug=?', id) || null;
const pair = (a, b) => (a < b ? [a, b] : [b, a]);
function profileData(ctx, id) {
  const row = ctx.row(id);
  return row ? JSON.parse(row.data) : null;
}
function trackName(v) {
  return typeof v === 'string' && v.length <= 100 && !/[\x00-\x1f\x7f]/.test(v) ? v.trim() : '';
}
export function audioType(b) {
  if (b.length < 12) return '';
  const str = (a, n) => String.fromCharCode(...b.subarray(a, a + n));
  if (str(0, 4) === 'OggS') return 'audio/ogg';
  if (str(0, 3) === 'ID3' || (b[0] === 255 && (b[1] & 224) === 224)) return 'audio/mpeg';
  if (str(0, 4) === 'RIFF' && str(8, 4) === 'WAVE') return 'audio/wav';
  if (str(4, 4) === 'ftyp') return 'audio/mp4';
  return '';
}
function binary(data, type, req, updated) {
  const size = data.byteLength,
    range = req.headers.get('Range');
  let start = 0,
    end = size - 1,
    status = 200;
  const headers = {
    'Content-Type': type,
    'Accept-Ranges': 'bytes',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox",
    'Cache-Control': 'private, no-cache'
  };
  if (updated) headers.ETag = '"' + updated + '"';
  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!m || (!m[1] && !m[2]))
      return new Response(null, {
        status: 416,
        headers: { ...headers, 'Content-Range': 'bytes */' + size }
      });
    if (!m[1]) {
      start = Math.max(0, size - Number(m[2]));
    } else {
      start = Number(m[1]);
      if (m[2]) end = Math.min(end, Number(m[2]));
    }
    if (
      !Number.isSafeInteger(start) ||
      !Number.isSafeInteger(end) ||
      start < 0 ||
      end < start ||
      start >= size
    )
      return new Response(null, {
        status: 416,
        headers: { ...headers, 'Content-Range': 'bytes */' + size }
      });
    status = 206;
    headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + size;
  }
  headers['Content-Length'] = String(end - start + 1);
  return new Response(req.method === 'HEAD' ? null : data.slice(start, end + 1), {
    status,
    headers
  });
}
export async function profileFeature(ctx, req, id, op) {
  const db = ctx.sql,
    p = profileData(ctx, id),
    session = await ctx.session(req);
  if (['widgets', 'comments'].includes(op))
    return communityProfile(ctx, req, id, op, session, payload);
  if (op === 'social' && req.method === 'GET') {
    if (!p) return json({ error: 'Profile not found' }, 404);
    const cfg = settings(db, id),
      presence = cfg.presence
        ? one(
            db,
            'SELECT track,expires FROM user_presence WHERE slug=? AND expires>?',
            id,
            Date.now()
          )
        : null;
    const relation =
      session && session.slug !== id
        ? one(
            db,
            'SELECT state,sender FROM friendships WHERE a=? AND b=?',
            ...pair(session.slug, id)
          )
        : null;
    const assigned = new Set(rows(db, 'SELECT badge FROM user_badges WHERE slug=?', id).map(x => x.badge));
    const badgeDetails = badges.filter(badge => assigned.has(badge.name));
    return json({
      badges: badgeDetails.map(badge => badge.name),
      badgeDetails,
      online: Boolean(presence),
      track: presence?.track || '',
      relationship: relation || null,
      canRequest: Boolean(
        session && session.slug !== id && cfg.requests && !blocked(db, session.slug, id)
      ),
      custom: p.songs.includes('custom-1') ? audioMeta(db, id) : null
    });
  }
  if (op === 'avatar' && ['GET', 'HEAD'].includes(req.method)) {
    if (!p?.avatar) return json({ error: 'Image unavailable' }, 404);
    const m = /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/.exec(p.avatar);
    if (!m) return json({ error: 'Image unavailable' }, 404);
    return binary(
      Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0)),
      m[1],
      req
    );
  }
  if (op === 'audio' && ['GET', 'HEAD'].includes(req.method)) {
    if (!p?.songs.includes('custom-1') && session?.slug !== id)
      return json({ error: 'Audio unavailable' }, 404);
    const meta = audioMeta(db, id);
    if (!meta) return json({ error: 'Audio unavailable' }, 404);
    const data = new Uint8Array(meta.size);
    let pos = 0;
    for (const row of rows(db, 'SELECT bytes FROM audio_chunks WHERE slug=? ORDER BY part', id)) {
      const bytes = new Uint8Array(row.bytes);
      data.set(bytes, pos);
      pos += bytes.length;
    }
    if (pos !== meta.size) return json({ error: 'Audio unavailable' }, 503);
    return binary(data, meta.mime, req, meta.updated);
  }
  if (op === 'click' && req.method === 'POST') {
    if (!p || req.headers.get('Origin') !== new URL(req.url).origin)
      return json({ error: 'Not allowed' }, 403);
    if (session?.slug === id) return json({ ok: true });
    if (!ctx.permit(req, 'click:' + id, 120)) return json({ error: 'Too many requests' }, 429);
    try {
      const { url } = await payload(req);
      if (!p.links.some((x) => x.url === url)) return json({ error: 'Unknown link' }, 400);
      const day = Math.floor(Date.now() / DAY);
      db.exec('DELETE FROM link_clicks WHERE day<?', day - 90);
      db.exec(
        'INSERT INTO link_clicks VALUES (?,?,?,1) ON CONFLICT(slug,url,day) DO UPDATE SET count=count+1',
        id,
        url,
        day
      );
      return json({ ok: true });
    } catch {
      return json({ error: 'Invalid request' }, 400);
    }
  }
  return json({ error: 'Not found' }, 404);
}
export async function accountFeature(ctx, req, op) {
  if (op.startsWith('connect/')) return connectAuth(ctx, req, op.slice(8), limited);
  if (op.startsWith('ai/')) return aiAuth(ctx, req, op.slice(3), limited);
  if (op === 'discord-callback') return discordCallback(ctx, req);
  if (op === 'discord-bridge') return discordBridge(ctx, req);
  const db = ctx.sql,
    session = await ctx.session(req),
    id = session?.slug,
    method = req.method;
  const origin = new URL(req.url).origin;
  if (op === 'discord-public' && method === 'GET') {
    const target = new URL(req.url).searchParams.get('profile') || '';
    if (target === 'home') return publicDiscord(ctx, '@home');
    if (!slugRE.test(target) || !ctx.row(target)) return json({ linked: false });
    return publicDiscord(ctx, target);
  }
  if (op === 'discover' && method === 'GET') {
    const q = (new URL(req.url).searchParams.get('q') || '').trim().toLowerCase().slice(0, 40);
    const matches = rows(
      db,
      `SELECT slug, json_extract(data,'$.name') AS name, json_extract(data,'$.bio') AS bio,
    CASE WHEN length(json_extract(data,'$.avatar'))>0 THEN 1 ELSE 0 END AS avatar
    FROM profiles WHERE json_extract(data,'$.extras.discover')=1
    AND (instr(slug,?)>0 OR instr(lower(json_extract(data,'$.name')),?)>0) ORDER BY updated DESC, slug LIMIT 30`,
      q,
      q
    );
    return json({
      profiles: matches.map((x) => ({
        slug: x.slug,
        name: x.name,
        bio: String(x.bio || '').slice(0, 120),
        avatar: Boolean(x.avatar)
      }))
    });
  }
  if (method !== 'GET' && (method !== 'POST' || req.headers.get('Origin') !== origin))
    return json({ error: 'Not allowed' }, 403);
  if (op.startsWith('admin/')) {
    if (!ctx.permit(req, 'admin-feature', 120)) return json({ error: 'Try again later' }, 429);
    const secret = ctx.env.GUESTBOOK_ADMIN_TOKEN,
      provided = (req.headers.get('Authorization') || '').replace(/^Bearer /, '');
    if (
      typeof secret !== 'string' ||
      !secret.trim() ||
      provided.length !== secret.length ||
      !crypto.subtle ||
      !(await sameSecret(secret, provided))
    )
      return json({ error: 'Not authorized' }, 403);
    if (op === 'admin/comment-reports') return communityAdmin(ctx, req, 'comment-reports', payload);
    if (op.startsWith('admin/discord/'))
      return manageDiscord(ctx, req, '@home', op.slice('admin/discord/'.length));
    if (op === 'admin/list' && method === 'GET')
      return json({
        accounts: rows(
          db,
          'SELECT a.slug, p.updated, COALESCE(r.count,0) AS reports FROM accounts a LEFT JOIN profiles p ON p.slug=a.slug LEFT JOIN reports r ON r.slug=a.slug ORDER BY a.slug LIMIT 1000'
        ),
        badgeCatalog: badges,
        badges: rows(db, 'SELECT slug,badge FROM user_badges ORDER BY slug'),
        reports: rows(db, 'SELECT slug,count FROM reports ORDER BY count DESC LIMIT 100')
      });
    if (op === 'admin/badge' && method === 'POST') {
      try {
        const x = await payload(req);
        if (
          !slugRE.test(x.slug) ||
          !ctx.account(x.slug) ||
          !badgeByName.has(x.badge) ||
          typeof x.enabled !== 'boolean'
        )
          return json({ error: 'Invalid badge' }, 400);
        if (x.enabled) db.exec('INSERT OR IGNORE INTO user_badges VALUES (?,?)', x.slug, x.badge);
        else db.exec('DELETE FROM user_badges WHERE slug=? AND badge=?', x.slug, x.badge);
        return json({ ok: true });
      } catch {
        return json({ error: 'Invalid request' }, 400);
      }
    }
    return json({ error: 'Not found' }, 404);
  }
  if (!id) return json({ error: 'Sign in first' }, 401);
  if (['widgets', 'comment-settings', 'blocks', 'inbox', 'messages'].includes(op))
    return communityAccount(ctx, req, session, op, payload);
  if (op.startsWith('discord/')) return manageDiscord(ctx, req, id, op.slice(8), session);
  if (op === 'settings' && method === 'GET') {
    const cfg = settings(db, id);
    return json({
      presence: Boolean(cfg.presence),
      requests: Boolean(cfg.requests),
      audio: audioMeta(db, id)
    });
  }
  if (op === 'security' && method === 'GET')
    return json({
      sessions: rows(
        db,
        'SELECT token,expires FROM sessions WHERE slug=? AND expires>? ORDER BY expires DESC',
        id,
        Date.now()
      ).map((x) => ({ current: x.token === session.token, expires: x.expires }))
    });
  if (op === 'analytics' && method === 'GET')
    return json({
      clicks: rows(
        db,
        'SELECT url, SUM(count) AS count FROM link_clicks WHERE slug=? GROUP BY url ORDER BY count DESC LIMIT 100',
        id
      ),
      daily: rows(
        db,
        'SELECT day,SUM(count) AS count FROM link_clicks WHERE slug=? GROUP BY day ORDER BY day DESC LIMIT 30',
        id
      )
    });
  if (op === 'friends' && method === 'GET') {
    const all = rows(db, 'SELECT a,b,state,sender FROM friendships WHERE a=? OR b=?', id, id);
    return json({
      friends: all.map((x) => {
        const user = x.a === id ? x.b : x.a;
        const presence =
          x.state === 'accepted' && settings(db, user).presence
            ? one(
                db,
                'SELECT track FROM user_presence WHERE slug=? AND expires>?',
                user,
                Date.now()
              )
            : null;
        return {
          username: user,
          state: x.state,
          incoming: x.sender !== id,
          online: Boolean(presence),
          track: presence?.track || ''
        };
      })
    });
  }
  if (method !== 'POST') return json({ error: 'Not found' }, 404);
  if (!ctx.permit(req, 'feature:' + op, op === 'upload' ? 8 : 120))
    return json({ error: 'Too many requests' }, 429);
  try {
    if (op === 'upload') {
      const data = await limited(req, MAX_AUDIO),
        mime = audioType(data),
        title = trackName(decodeURIComponent(req.headers.get('X-Track-Title') || ''));
      if (!mime || !title)
        return json(
          { error: 'Choose a valid MP3, OGG, WAV or M4A file and title (4 MiB max).' },
          400
        );
      if ((await ctx.session(req))?.token !== session.token)
        return json({ error: 'Session expired' }, 401);
      const updated = Date.now();
      ctx.storage.transactionSync(() => {
        db.exec('DELETE FROM audio_chunks WHERE slug=?', id);
        for (let i = 0; i < data.length; i += CHUNK)
          db.exec(
            'INSERT INTO audio_chunks VALUES (?,?,?)',
            id,
            i / CHUNK,
            data.slice(i, i + CHUNK).buffer
          );
        db.exec(
          'INSERT INTO custom_audio VALUES (?,?,?,?,?) ON CONFLICT(slug) DO UPDATE SET title=excluded.title,mime=excluded.mime,size=excluded.size,updated=excluded.updated',
          id,
          title,
          mime,
          data.length,
          updated
        );
      });
      return json({ audio: { title, mime, size: data.length, updated } });
    }
    const x = await payload(req);
    if ((await ctx.session(req))?.token !== session.token)
      return json({ error: 'Session expired' }, 401);
    if (op === 'settings') {
      if (typeof x.presence !== 'boolean' || typeof x.requests !== 'boolean')
        return json({ error: 'Invalid settings' }, 400);
      db.exec(
        'INSERT INTO user_settings VALUES (?,?,?) ON CONFLICT(slug) DO UPDATE SET presence=excluded.presence,requests=excluded.requests',
        id,
        +x.presence,
        +x.requests
      );
      if (!x.presence) db.exec('DELETE FROM user_presence WHERE slug=?', id);
      return json({ ok: true });
    }
    if (op === 'heartbeat') {
      if (!settings(db, id).presence) return json({ ok: true });
      const track = trackName(x.track);
      db.exec(
        'INSERT INTO user_presence VALUES (?,?,?) ON CONFLICT(slug) DO UPDATE SET track=excluded.track,expires=excluded.expires',
        id,
        track,
        Date.now() + 90000
      );
      return json({ ok: true });
    }
    if (op === 'security/revoke') {
      db.exec('DELETE FROM sessions WHERE slug=? AND token<>?', id, session.token);
      return json({ ok: true });
    }
    if (op === 'friends') {
      const other = x.username;
      if (typeof other !== 'string' || !slugRE.test(other) || other === id || !ctx.account(other))
        return json({ error: 'Account not found' }, 404);
      const [a, b] = pair(id, other),
        old = one(db, 'SELECT state,sender FROM friendships WHERE a=? AND b=?', a, b);
      if (x.action === 'remove') {
        db.exec('DELETE FROM friendships WHERE a=? AND b=?', a, b);
        return json({ ok: true });
      }
      if (x.action === 'accept' && old?.state === 'pending' && old.sender !== id) {
        db.exec("UPDATE friendships SET state='accepted' WHERE a=? AND b=?", a, b);
        return json({ ok: true });
      }
      if (
        x.action === 'request' &&
        !old &&
        !blocked(db, id, other) &&
        settings(db, other).requests
      ) {
        if (
          rows(db, 'SELECT a FROM friendships WHERE a=? OR b=? LIMIT 100', id, id).length >= 100 ||
          rows(db, 'SELECT a FROM friendships WHERE a=? OR b=? LIMIT 100', other, other).length >=
            100
        )
          return json({ error: 'Friend limit reached' }, 409);
        db.exec("INSERT INTO friendships VALUES (?,?,'pending',?)", a, b, id);
        return json({ ok: true });
      }
      return json({ error: 'Request not available' }, 409);
    }
    if (op === 'audio/remove') {
      if (profileData(ctx, id)?.songs.includes('custom-1'))
        return json({ error: 'Remove the song from your published playlist first' }, 409);
      ctx.storage.transactionSync(() => {
        db.exec('DELETE FROM audio_chunks WHERE slug=?', id);
        db.exec('DELETE FROM custom_audio WHERE slug=?', id);
      });
      return json({ ok: true });
    }
  } catch {
    return json({ error: 'Could not complete request. Check the input or file size.' }, 400);
  }
  return json({ error: 'Not found' }, 404);
}
async function sameSecret(a, b) {
  const enc = new TextEncoder(),
    x = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(a))),
    y = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(b)));
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}
