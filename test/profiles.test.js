import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateProfile,
  Profiles,
  validUsername,
  validPassword,
  googleAuthURL
} from '../profiles.js';
import { readFile } from 'node:fs/promises';

const sample = {
  slug: 'test-user',
  name: 'Test',
  bio: 'Hello',
  avatar: '',
  background: '',
  accent: '#dcb6c9',
  color: '#190d14',
  weather: 'rain',
  layout: 'glass',
  songs: ['track-01', 'track-145'],
  links: [{ label: 'GitHub', url: 'https://github.com/' }]
};
test('Profile fields, reserved names, image types and five-song cap are validated', () => {
  assert.deepEqual(validateProfile(sample), sample);
  for (const p of [
    { ...sample, slug: 'nicholasgp' },
    { ...sample, avatar: 'data:image/svg+xml;base64,AAAA' },
    { ...sample, links: [{ label: 'Unsafe', url: 'javascript:alert(1)' }] },
    { ...sample, links: [{ label: 'Unsafe', url: 'https://user:pass@example.com/' }] },
    { ...sample, songs: ['track-01', 'track-02', 'track-03', 'track-04', 'track-05', 'track-06'] },
    { ...sample, songs: ['track-01', 'track-01'] },
    { ...sample, color: 'red; background:url(x)' }
  ])
    assert.equal(validateProfile(p), null);
});
function mockStorage() {
  const rows = new Map(),
    accounts = new Map(),
    sessions = new Map(),
    limits = new Map(),
    reports = new Map(),
    googleIdentities = new Map(),
    googleFlows = new Map(),
    googlePending = new Map(),
    discordIdentities = new Map(),
    discordFlows = new Map(),
    discordPending = new Map();
  const result = (values) => ({ toArray: () => values, one: () => values[0] });
  return {
    rows,
    accounts,
    sessions,
    googleIdentities,
    googleFlows,
    googlePending,
    discordIdentities,
    discordFlows,
    discordPending,
    transactionSync(fn) {
      return fn();
    },
    sql: {
      exec(q, ...a) {
        if (q.startsWith('CREATE ')) return result([]);
        if (q.includes('discord_login_')) {
          if (q.includes('COUNT(*)'))
            return result([{ n: (q.endsWith('flows') ? discordFlows : discordPending).size }]);
          if (q.startsWith('SELECT slug FROM'))
            return result(
              discordIdentities.has(a[0]) ? [{ slug: discordIdentities.get(a[0]) }] : []
            );
          if (q.startsWith('SELECT subject FROM discord_login_identities'))
            return result(
              [...discordIdentities]
                .filter(([, slug]) => slug === a[0])
                .map(([subject]) => ({ subject }))
            );
          if (q.startsWith('INSERT INTO discord_login_identities')) {
            if (discordIdentities.has(a[0]) || [...discordIdentities.values()].includes(a[1]))
              throw Error('duplicate identity');
            discordIdentities.set(a[0], a[1]);
            return result([]);
          }
          const flows = q.includes('discord_login_flows'),
            map = flows ? discordFlows : discordPending;
          if (q.startsWith('SELECT')) {
            const v = map.get(a[0]);
            return result(v && v.expires > a[1] ? [v] : []);
          }
          if (q.startsWith('INSERT')) {
            const [token, value, ownerOrExpires, expires] = a;
            map.set(
              token,
              flows
                ? { token, verifier: value, owner: ownerOrExpires, expires }
                : { token, subject: value, expires: ownerOrExpires }
            );
            return result([]);
          }
          if (q.includes('WHERE expires')) {
            for (const [k, v] of map) if (v.expires <= a[0]) map.delete(k);
            return result([]);
          }
          if (q.startsWith('DELETE')) {
            map.delete(a[0]);
            return result([]);
          }
        }
        if (q.startsWith('SELECT * FROM profiles'))
          return result(rows.has(a[0]) ? [rows.get(a[0])] : []);
        if (q.startsWith('SELECT * FROM accounts'))
          return result(accounts.has(a[0]) ? [accounts.get(a[0])] : []);
        if (q.startsWith('SELECT * FROM sessions')) {
          const row = sessions.get(a[0]);
          return result(row && row.expires > a[1] ? [row] : []);
        }
        if (q.startsWith('SELECT count FROM auth_limits'))
          return result(limits.has(a[0]) ? [limits.get(a[0])] : []);
        if (q.includes('SELECT COUNT(*) AS n FROM '))
          return result([
            {
              n: {
                profiles: rows,
                accounts,
                auth_limits: limits,
                google_flows: googleFlows,
                google_pending: googlePending
              }[q.split(' ').at(-1)].size
            }
          ]);
        if (q.startsWith('SELECT slug FROM google_identities'))
          return result(googleIdentities.has(a[0]) ? [{ slug: googleIdentities.get(a[0]) }] : []);
        if (q.startsWith('SELECT subject FROM google_identities'))
          return result(
            [...googleIdentities]
              .filter(([, slug]) => slug === a[0])
              .map(([subject]) => ({ subject }))
          );
        if (q.startsWith('INSERT INTO google_identities')) {
          googleIdentities.set(a[0], a[1]);
          return result([]);
        }
        if (q.startsWith('SELECT * FROM google_flows')) {
          const v = googleFlows.get(a[0]);
          return result(v && v.expires > a[1] ? [v] : []);
        }
        if (q.startsWith('SELECT subject FROM google_pending')) {
          const v = googlePending.get(a[0]);
          return result(v && v.expires > a[1] ? [v] : []);
        }
        if (q.startsWith('INSERT INTO google_flows')) {
          const [token, verifier, owner, expires] = a;
          googleFlows.set(token, { token, verifier, owner, expires });
          return result([]);
        }
        if (q.startsWith('INSERT INTO google_pending')) {
          const [token, subject, expires] = a;
          googlePending.set(token, { token, subject, expires });
          return result([]);
        }
        if (
          q.startsWith('DELETE FROM google_flows WHERE expires') ||
          q.startsWith('DELETE FROM google_pending WHERE expires')
        ) {
          const map = q.includes('google_flows') ? googleFlows : googlePending;
          for (const [k, v] of map) if (v.expires <= a[0]) map.delete(k);
          return result([]);
        }
        if (
          q.startsWith('DELETE FROM google_flows WHERE token') ||
          q.startsWith('DELETE FROM google_pending WHERE token')
        ) {
          (q.includes('google_flows') ? googleFlows : googlePending).delete(a[0]);
          return result([]);
        }
        if (q.startsWith('INSERT INTO accounts')) {
          const [slug, salt, password, recovery] = a;
          accounts.set(slug, { slug, salt, password, recovery });
          return result([]);
        }
        if (q.startsWith('UPDATE accounts')) {
          const [salt, password, recovery, slug] = a;
          Object.assign(accounts.get(slug), { salt, password, recovery });
          return result([]);
        }
        if (q.startsWith('INSERT INTO sessions')) {
          const [token, slug, expires] = a;
          sessions.set(token, { token, slug, expires });
          return result([]);
        }
        if (q.startsWith('DELETE FROM sessions WHERE expires')) {
          for (const [k, v] of sessions) if (v.expires <= a[0]) sessions.delete(k);
          return result([]);
        }
        if (q.includes('token NOT IN')) {
          const keep = [...sessions.values()]
            .filter((v) => v.slug === a[0])
            .sort((a, b) => b.expires - a.expires)
            .slice(0, 9);
          for (const [k, v] of sessions)
            if (v.slug === a[0] && !keep.includes(v)) sessions.delete(k);
          return result([]);
        }
        if (q.startsWith('DELETE FROM sessions WHERE slug=')) {
          for (const [k, v] of sessions) if (v.slug === a[0]) sessions.delete(k);
          return result([]);
        }
        if (q.startsWith('DELETE FROM sessions WHERE token=')) {
          sessions.delete(a[0]);
          return result([]);
        }
        if (q.startsWith('DELETE FROM auth_limits WHERE expires')) {
          for (const [k, v] of limits) if (v.expires <= a[0]) limits.delete(k);
          return result([]);
        }
        if (q.startsWith('DELETE FROM auth_limits WHERE bucket')) {
          limits.delete(a[0]);
          return result([]);
        }
        if (q.startsWith('INSERT INTO auth_limits')) {
          const v = limits.get(a[0]);
          if (v) v.count++;
          else limits.set(a[0], { count: 1, expires: a[1] });
          return result([]);
        }
        if (q.startsWith('INSERT INTO profiles')) {
          const [slug, secret, data, updated] = a;
          rows.set(slug, { slug, secret, data, updated });
          return result([]);
        }
        if (q.startsWith('UPDATE profiles SET secret=')) {
          rows.get(a[1]).secret = a[0];
          return result([]);
        }
        if (q.startsWith('UPDATE profiles')) {
          const [data, updated, slug] = a;
          Object.assign(rows.get(slug), { data, updated });
          return result([]);
        }
        if (q.startsWith('DELETE FROM profiles')) {
          rows.delete(a[0]);
          return result([]);
        }
        if (q.startsWith('DELETE FROM reports')) {
          reports.delete(a[0]);
          return result([]);
        }
        if (q.startsWith('INSERT INTO reports')) {
          reports.set(a[0], (reports.get(a[0]) || 0) + 1);
          return result([]);
        }
        if (q.startsWith('SELECT slug,count FROM reports'))
          return result([...reports].map(([slug, count]) => ({ slug, count })));
        throw Error('Unexpected query ' + q);
      }
    }
  };
}
const origin = 'https://hub.example';
const pass = 'correct horse battery staple';
function request(path, method = 'GET', data, options = {}) {
  return new Request(origin + path, {
    method,
    headers: {
      Origin: options.origin || origin,
      Cookie: options.cookie || '',
      Authorization: options.token ? 'Bearer ' + options.token : '',
      'Content-Type': 'application/json'
    },
    body: data === undefined ? undefined : JSON.stringify(data)
  });
}
const cookie = (r) => r.headers.get('Set-Cookie')?.split(';')[0];
test('Accounts require strong passwords and reserve site routes', () => {
  for (const name of ['music', 'profiles', 'nicholasgp', 'admin', 'api', 'a.b', '../x'])
    assert.equal(validUsername(name), false);
  assert.equal(validUsername('test-user'), true);
  assert.equal(validPassword('short'), false);
  assert.equal(validPassword('1234567'), false);
  assert.equal(validPassword('12345678'), true);
  assert.equal(validPassword('a'.repeat(128)), true);
  assert.equal(validPassword('a'.repeat(129)), false);
});
test('Register, login, profile authorization, recovery and logout', async () => {
  const storage = mockStorage(),
    profiles = new Profiles({ storage }, {});
  const auth = (op, data, opts) =>
    profiles.fetch(request('/api/account/' + op, 'POST', data, opts));
  const api = (method, data, opts) =>
    profiles.fetch(request('/api/profiles/' + sample.slug, method, data, opts));
  assert.equal((await api('POST', sample)).status, 401);
  assert.equal(
    (
      await auth(
        'register',
        { username: sample.slug, password: pass },
        { origin: 'https://other.example' }
      )
    ).status,
    403
  );
  const created = await auth('register', { username: sample.slug, password: pass });
  assert.equal(created.status, 200);
  assert.ok(created.headers.get('Set-Cookie').includes('HttpOnly'));
  assert.ok(created.headers.get('Set-Cookie').includes('Secure'));
  const token = cookie(created),
    data = await created.json();
  assert.ok(/^[a-f0-9]{64}$/.test(data.recovery));
  assert.ok(storage.accounts.get(sample.slug).password !== pass);
  assert.equal((await auth('register', { username: sample.slug, password: pass })).status, 409);
  assert.equal(
    (await auth('login', { username: sample.slug, password: 'wrong password123' })).status,
    401
  );
  assert.equal((await api('POST', sample, { cookie: token })).status, 201);
  assert.deepEqual(await (await api('GET')).json(), { profile: sample });
  assert.equal((await api('PUT', { ...sample, bio: 'Other' })).status, 401);
  const other = await auth('register', { username: 'other-user', password: pass });
  assert.equal((await api('PUT', sample, { cookie: cookie(other) })).status, 401);
  assert.equal((await api('PUT', { ...sample, bio: 'Updated' }, { cookie: token })).status, 200);
  assert.equal((await api('DELETE', undefined, { cookie: cookie(other) })).status, 403);
  const login = await auth('login', { username: sample.slug, password: pass });
  assert.equal(login.status, 200);
  const recovered = await auth('recover', {
    username: sample.slug,
    password: 'new long password!',
    recovery: data.recovery
  });
  assert.equal(recovered.status, 200);
  const rotated = cookie(recovered);
  assert.equal((await api('PUT', sample, { cookie: token })).status, 401);
  assert.equal((await api('PUT', sample, { cookie: cookie(login) })).status, 401);
  assert.equal(
    (await auth('recover', { username: sample.slug, password: pass, recovery: data.recovery }))
      .status,
    403
  );
  assert.equal((await auth('login', { username: sample.slug, password: pass })).status, 401);
  assert.equal((await api('PUT', sample, { cookie: rotated })).status, 200);
  assert.equal((await auth('logout', {}, { cookie: rotated })).status, 200);
  assert.equal((await api('PUT', sample, { cookie: rotated })).status, 401);
});
test('Existing profiles can be claimed only using their original key', async () => {
  const storage = mockStorage(),
    profiles = new Profiles({ storage }, {});
  const key = 'a'.repeat(64);
  const secret = Array.from(
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key))),
    (x) => x.toString(16).padStart(2, '0')
  ).join('');
  storage.rows.set(sample.slug, {
    slug: sample.slug,
    secret,
    data: JSON.stringify(sample),
    updated: 0
  });
  const register = (editKey) =>
    profiles.fetch(
      request('/api/account/register', 'POST', { username: sample.slug, password: pass, editKey })
    );
  assert.equal((await register('b'.repeat(64))).status, 409);
  const claimed = await register(key);
  assert.equal(claimed.status, 200);
  assert.equal(storage.rows.get(sample.slug).secret, 'account');
  assert.equal(
    (await profiles.fetch(request('/api/profiles/' + sample.slug, 'PUT', sample, { token: key })))
      .status,
    401
  );
  assert.equal(
    (
      await profiles.fetch(
        request('/api/profiles/' + sample.slug, 'PUT', sample, { cookie: cookie(claimed) })
      )
    ).status,
    200
  );
});
test('The standalone editor has all referenced controls and supports ordered playlists', async () => {
  const html = await readFile(new URL('../public/profiles/index.html', import.meta.url), 'utf8');
  const js = await readFile(new URL('../public/profile-pages.js', import.meta.url), 'utf8');
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
  for (const match of js.matchAll(/\$\('([^']+)'\)/g)) assert.ok(ids.has(match[1]), match[1]);
  assert.ok(js.includes("audio.addEventListener('ended', () => setTrack(index + 1, true))"));
  assert.ok(js.includes('void autoplayProfile(saved)'));
  assert.ok(js.includes('await audio.play()'));
  assert.ok(js.includes('NotAllowedError'));
  assert.ok(js.includes("credentials: 'same-origin'"));
  assert.ok(js.includes("location.origin + '/' + encodeURIComponent(slug)"));
  new Function(js);
});

test('Expanded links preserve optional subtitles and featured flags; reject duplicates and limits', () => {
  const link = {
    label: 'My project',
    url: 'https://github.com/example',
    description: 'Open source stuff',
    featured: true
  };
  const links = Array.from({ length: 12 }, (_, i) => ({
    ...link,
    url: 'https://github.com/example/' + i
  }));
  assert.deepEqual(validateProfile({ ...sample, links }).links, links);
  assert.equal(
    validateProfile({
      ...sample,
      links: [...links, { label: 'Extra', url: 'https://example.org/' }]
    }),
    null
  );
  assert.equal(validateProfile({ ...sample, links: [link, link] }), null);
  assert.equal(
    validateProfile({ ...sample, links: [{ ...link, description: 'x'.repeat(101) }] }),
    null
  );
  assert.equal(validateProfile({ ...sample, links: [{ ...link, featured: 'true' }] }), null);
  assert.equal(
    validateProfile({ ...sample, links: [{ ...link, url: 'https://localhost/' }] }),
    null
  );
});
test('Appearance settings round trip while old profiles remain valid', () => {
  const appearance = {
    linkStyle: 'icons',
    align: 'left',
    avatarShape: 'rounded',
    opacity: 65,
    wallpaperDim: 40,
    volume: 35,
    entry: false,
    reactive: true
  };
  assert.deepEqual(validateProfile({ ...sample, appearance }).appearance, appearance);
  assert.deepEqual(validateProfile(sample), sample);
  for (const invalid of [
    { opacity: 101 },
    { opacity: 34 },
    { wallpaperDim: -1 },
    { volume: 101 },
    { linkStyle: 'script' },
    { entry: 'false' }
  ]) {
    assert.equal(validateProfile({ ...sample, appearance: { ...appearance, ...invalid } }), null);
  }
});
test('Smart link recognition uses exact hosts or subdomains and rejects unsafe URLs', async () => {
  const js = await readFile(new URL('../public/profile-pages.js', import.meta.url), 'utf8');
  const { safeLink, platform } = new Function(
    js.slice(js.indexOf('const platforms ='), js.indexOf('const iconPaths =')) +
      ';return {safeLink,platform}'
  )();
  assert.equal(safeLink('github.com/example'), 'https://github.com/example');
  assert.equal(platform(safeLink('github.com/example'))[0], 'GitHub');
  assert.equal(platform('https://youtu.be/example')[0], 'YouTube');
  assert.equal(platform('https://github.com.evil.example/')[3], 'link');
  assert.equal(safeLink('javascript:alert(1)'), '');
  assert.equal(safeLink('https://user:pass@example.com/'), '');
  assert.equal(safeLink('https://localhost/'), '');
});

test('Google authorization uses a fixed callback, minimal scope and PKCE', () => {
  const u = new URL(
    googleAuthURL(
      { id: 'test-client', redirect: origin + '/api/account/google/callback' },
      'state',
      'challenge'
    )
  );
  assert.equal(u.origin, 'https://accounts.google.com');
  assert.equal(u.searchParams.get('scope'), 'openid');
  assert.equal(u.searchParams.get('state'), 'state');
  assert.equal(u.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(u.searchParams.get('redirect_uri'), origin + '/api/account/google/callback');
  assert.equal(u.searchParams.has('client_secret'), false);
});
test('Google sign-in is disabled safely without configured secrets', async () => {
  const profiles = new Profiles({ storage: mockStorage() }, {});
  assert.deepEqual(await (await profiles.fetch(request('/api/account/google/status'))).json(), {
    enabled: false,
    linked: false,
    pending: false
  });
  assert.equal(
    (await profiles.fetch(request('/api/account/google/start', 'POST', {}))).status,
    503
  );
});
test('Google signup, replay prevention, returning login and protected account linking', async (t) => {
  const storage = mockStorage(),
    profiles = new Profiles(
      { storage },
      {
        GOOGLE_ORIGIN: origin,
        GOOGLE_CLIENT_ID: 'test-client',
        GOOGLE_CLIENT_SECRET: 'test-secret'
      }
    );
  let sub = '123456',
    requests = 0;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    requests++;
    if (url === 'https://oauth2.googleapis.com/token') {
      assert.equal(options.body.get('client_secret'), 'test-secret');
      assert.ok(options.body.get('code_verifier'));
      return Response.json({ access_token: 'test-access', token_type: 'Bearer' });
    }
    assert.equal(url, 'https://openidconnect.googleapis.com/v1/userinfo');
    assert.equal(options.headers.Authorization, 'Bearer test-access');
    return Response.json({ sub });
  });
  const post = (op, data = {}, opts = {}) =>
    profiles.fetch(request('/api/account/' + op, 'POST', data, opts));
  const status = (opts) =>
    profiles.fetch(request('/api/account/google/status', 'GET', undefined, opts));
  const start = async (opts) => {
    const r = await post('google/start', opts?.data || {}, opts);
    assert.equal(r.status, 200);
    return { cookie: cookie(r), state: new URL((await r.json()).url).searchParams.get('state') };
  };
  const callback = (flow, cookies = flow.cookie) =>
    profiles.fetch(
      request('/api/account/google/callback?code=test&state=' + flow.state, 'GET', undefined, {
        cookie: cookies
      })
    );
  const cookieOf = (r, name) => {
    const raw = r.headers.getSetCookie?.() || [r.headers.get('Set-Cookie') || ''];
    return raw
      .flatMap((v) => v.split(/,\s*(?=__Host-)/))
      .map((v) => v.split(';')[0])
      .find((v) => v.startsWith('__Host-ngp_' + name + '='));
  };
  assert.equal((await post('google/start', {}, { origin: 'https://other.example' })).status, 403);
  const flow = await start();
  const bad = await callback(flow, '__Host-ngp_google_state=' + 'a'.repeat(64));
  assert.ok(bad.headers.get('Location').endsWith('google=error'));
  assert.equal(requests, 0);
  const first = await callback(flow);
  assert.ok(first.headers.get('Location').endsWith('google=choose'));
  const pending = cookieOf(first, 'google_pending');
  assert.ok(pending);
  assert.equal((await (await status({ cookie: pending })).json()).pending, true);
  assert.equal(
    (await post('google/claim', { username: 'admin' }, { cookie: pending })).status,
    400
  );
  const claimed = await post('google/claim', { username: 'google-user' }, { cookie: pending });
  assert.equal(claimed.status, 200);
  assert.equal((await claimed.json()).googleOnly, true);
  const session = cookieOf(claimed, 'session');
  assert.ok(session);
  assert.equal((await (await status({ cookie: session })).json()).linked, true);
  assert.equal(
    (await post('google/claim', { username: 'another-user' }, { cookie: pending })).status,
    401
  );
  assert.ok((await callback(flow)).headers.get('Location').endsWith('google=error'));
  const returning = await callback(await start());
  assert.ok(returning.headers.get('Location').endsWith('google=success'));
  assert.ok(cookieOf(returning, 'session'));
  const registered = await post('register', { username: 'password-user', password: pass });
  assert.equal(registered.status, 200);
  const oldSession = cookie(registered);
  assert.equal((await post('google/start', {}, { cookie: oldSession })).status, 403);
  const conflict = await start({ cookie: oldSession, data: { current: pass } });
  assert.ok(
    (await callback(conflict, conflict.cookie + '; ' + oldSession)).headers
      .get('Location')
      .endsWith('google=error')
  );
  sub = '654321';
  const link = await start({ cookie: oldSession, data: { current: pass } });
  assert.ok(
    (await callback(link, link.cookie + '; ' + oldSession)).headers
      .get('Location')
      .endsWith('google=linked')
  );
  assert.equal(storage.googleIdentities.get(sub), 'password-user');
  assert.equal((await (await status({ cookie: oldSession })).json()).linked, true);
});

test('Profile loading has a visible fallback and emits independent view events', async () => {
  const html = await readFile(new URL('../public/profiles/index.html', import.meta.url), 'utf8');
  const js = await readFile(new URL('../public/profile-pages.js', import.meta.url), 'utf8');
  const views = await readFile(new URL('../public/profile-views.js', import.meta.url), 'utf8');
  assert.ok(html.includes('id="startupStatus"'));
  assert.ok(html.includes('id="profileViewCount"'));
  assert.ok(js.includes('ngp-profile-ready'));
  assert.ok(views.includes('/api/profile-views/'));
});

test('Profile views are initialized before the editor and refreshed on publish', async () => {
  const html = await readFile(new URL('../public/profiles/index.html', import.meta.url), 'utf8');
  const js = await readFile(new URL('../public/profile-pages.js', import.meta.url), 'utf8');
  assert.ok(html.indexOf('/profile-views.js') < html.indexOf('/profile-pages.js'));
  assert.ok(js.includes('countVisit: false'));
  assert.ok(html.includes('id="findUsername"'));
});

test('Five ordered songs round-trip and a sixth is rejected', () => {
  const songs = ['track-01', 'track-02', 'track-03', 'track-04', 'track-145'];
  assert.deepEqual(validateProfile({ ...sample, songs }).songs, songs);
  assert.equal(validateProfile({ ...sample, songs: [...songs, 'track-05'] }), null);
});

test('Profile creation is available before authentication', async () => {
  const html = await readFile(new URL('../public/profiles/index.html', import.meta.url), 'utf8');
  const js = await readFile(new URL('../public/profile-pages.js', import.meta.url), 'utf8');
  const home = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.match(home, /href="\/profiles\/\?create=1"/);
  assert.match(html, /id="welcomeRegister"[^>]*>Create a profile</);
  assert.match(js, /welcomeRegister'\)\.onclick\s*=\s*\(\)\s*=>\s*beginProfile\(\)/);
  assert.match(js, /function beginProfile\([\s\S]*?showWelcome\(false\);\s*edit\(true\)/);
  assert.match(js, /openAuth\('register',\s*p.slug\)/);
  assert.match(html, /id="builderPreview"/);
});

test('Discord OAuth signup, login, state and replay protection, and existing-account linking', async (t) => {
  const storage = mockStorage(),
    profiles = new Profiles(
      { storage },
      {
        DISCORD_ORIGIN: origin,
        DISCORD_CLIENT_ID: '123456789012345678',
        DISCORD_CLIENT_SECRET: 'test-secret'
      }
    );
  let id = '123456789012345678',
    calls = 0;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls++;
    assert.equal(options.redirect, 'manual');
    if (url.endsWith('/oauth2/token')) {
      assert.equal(
        options.body.get('redirect_uri'),
        origin + '/api/account/features/discord-callback'
      );
      return Response.json({ access_token: 'test-token', token_type: 'Bearer' });
    }
    assert.equal(url, 'https://discord.com/api/v10/users/@me');
    assert.equal(options.headers.Authorization, 'Bearer test-token');
    return Response.json({ id });
  });
  const post = (op, data = {}, opts = {}) =>
    profiles.fetch(request('/api/account/' + op, 'POST', data, opts));
  const status = (opts) =>
    profiles.fetch(request('/api/account/discord/status', 'GET', undefined, opts));
  const named = (r, name) =>
    (r.headers.getSetCookie?.() || [r.headers.get('Set-Cookie') || ''])
      .flatMap((v) => v.split(/,\s*(?=__Host-)/))
      .map((v) => v.split(';')[0])
      .find((v) => v.startsWith('__Host-ngp_' + name + '='));
  const start = async (opts = {}) => {
    const r = await post('discord/start', opts.data || {}, opts);
    assert.equal(r.status, 200);
    return { cookie: cookie(r), state: new URL((await r.json()).url).searchParams.get('state') };
  };
  const callback = (flow, cookies = flow.cookie) =>
    profiles.fetch(
      request(
        '/api/account/features/discord-callback?code=test&state=' + flow.state,
        'GET',
        undefined,
        { cookie: cookies }
      )
    );
  assert.equal((await post('discord/start', {}, { origin: 'https://other.example' })).status, 403);
  const flow = await start();
  assert.ok(
    (await callback(flow, '__Host-ngp_discord_login_state=' + 'a'.repeat(64))).headers
      .get('Location')
      .endsWith('reason=browser&discord=error')
  );
  assert.equal(calls, 0);
  const first = await callback(flow);
  assert.ok(first.headers.get('Location').endsWith('discord=choose'));
  const pending = named(first, 'discord_login_pending');
  assert.ok(pending);
  assert.equal((await (await status({ cookie: pending })).json()).pending, true);
  assert.equal(
    (await post('discord/claim', { username: 'admin' }, { cookie: pending })).status,
    400
  );
  const claimed = await post('discord/claim', { username: 'discord-user' }, { cookie: pending });
  assert.equal(claimed.status, 200);
  assert.equal((await claimed.json()).discordOnly, true);
  const session = named(claimed, 'session');
  assert.ok(session);
  assert.equal((await (await status({ cookie: session })).json()).linked, true);
  assert.equal(
    (await post('discord/claim', { username: 'another-user' }, { cookie: pending })).status,
    401
  );
  assert.ok(
    (await callback(flow)).headers.get('Location').endsWith('reason=expired&discord=error')
  );
  const returning = await callback(await start());
  assert.ok(returning.headers.get('Location').endsWith('discord=success'));
  assert.ok(named(returning, 'session'));
  const registered = await post('register', { username: 'password-user', password: pass });
  assert.equal(registered.status, 200);
  const oldSession = cookie(registered);
  assert.ok(oldSession);
  assert.equal((await post('discord/start', {}, { cookie: oldSession })).status, 403);
  const conflict = await start({ cookie: oldSession, data: { current: pass } });
  assert.ok(
    (await callback(conflict, conflict.cookie + '; ' + oldSession)).headers
      .get('Location')
      .endsWith('reason=duplicate&discord=error')
  );
  id = '987654321098765432';
  const link = await start({ cookie: oldSession, data: { current: pass } });
  assert.ok(
    (await callback(link, link.cookie + '; ' + oldSession)).headers
      .get('Location')
      .endsWith('discord=linked')
  );
  assert.equal(storage.discordIdentities.get(id), 'password-user');
});
test('Unconfigured Discord login fails closed', async () => {
  const profiles = new Profiles({ storage: mockStorage() }, {});
  assert.deepEqual(await (await profiles.fetch(request('/api/account/discord/status'))).json(), {
    enabled: false,
    linked: false,
    pending: false
  });
  assert.equal(
    (await profiles.fetch(request('/api/account/discord/start', 'POST', {}))).status,
    503
  );
});
