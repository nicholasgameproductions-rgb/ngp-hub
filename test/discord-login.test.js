import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  discordLoginURL,
  discordLoginConfig,
  discordLoginRelay,
  discordLoginIdentity,
  Profiles
} from '../profiles.js';
import { readFile } from 'node:fs/promises';
test('Discord sign-in uses the existing OAuth callback and identify scope', () => {
  const redirect =
    'https://ngp-lol.nicholasgameproductions.workers.dev/api/account/features/discord-callback';
  const u = new URL(discordLoginURL({ id: '123456789012345678', redirect }, 'example'));
  assert.equal(u.origin, 'https://discord.com');
  assert.equal(u.searchParams.get('scope'), 'identify');
  assert.equal(u.searchParams.get('state'), 'login-example');
  assert.equal(u.searchParams.get('redirect_uri'), redirect);
  assert.equal(u.searchParams.has('client_secret'), false);
});
test('Discord sign-in is separate from public presence and exposes a UI', async () => {
  const js = await readFile(new URL('../profiles.js', import.meta.url), 'utf8');
  const html = await readFile(new URL('../public/profiles/index.html', import.meta.url), 'utf8');
  assert.match(
    js,
    /discord_login_identities \(subject TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE\)/
  );
  assert.match(js, /equal\(state,\s*browser\)/);
  assert.match(html, /id="discordLoginButton"/);
});

test('Custom domain uses the registered callback and a fixed return destination', () => {
  const env = { DISCORD_CLIENT_ID: '123456789012345678', DISCORD_CLIENT_SECRET: 'test-secret' };
  const c = discordLoginConfig(
    env,
    new Request('https://nicholasgp.lol/api/account/discord/status')
  );
  assert.equal(c.origin, 'https://nicholasgp.lol');
  assert.equal(
    c.redirect,
    'https://ngp-lol.nicholasgameproductions.workers.dev/api/account/features/discord-callback'
  );
  const state = 'a'.repeat(64);
  const authorization = new URL(discordLoginURL(c, state));
  assert.equal(authorization.searchParams.get('state'), 'login-site-' + state);
  const callback = new URL(c.redirect);
  callback.searchParams.set('state', 'login-site-' + state);
  callback.searchParams.set('code', 'abc');
  callback.searchParams.set('return', 'https://evil.example/');
  const target = new URL(discordLoginRelay(callback));
  assert.equal(target.origin, c.origin);
  assert.equal(target.searchParams.get('code'), 'abc');
  assert.equal(target.searchParams.has('return'), false);
  assert.equal(discordLoginRelay(target), null);
  callback.searchParams.set('state', 'login-site-evil');
  assert.equal(discordLoginRelay(callback), null);
  assert.equal(discordLoginConfig(env, new Request('https://evil.example/')), null);
});
test('Discord login button stays visible even before the status API responds', async () => {
  const html = await readFile(new URL('../public/profiles/index.html', import.meta.url), 'utf8');
  const js = await readFile(new URL('../public/profile-pages.js', import.meta.url), 'utf8');
  assert.doesNotMatch(html.match(/<div id="discordLoginArea"[^>]*>/)[0], /\bhidden\b/);
  assert.match(js, /\$\('discordLoginArea'\)\.hidden\s*=\s*authMode\s*===\s*'recover';/);
  assert.ok(js.includes("accountAPI(provider + '/start', data)"));
});

test('Discord token and user requests reject redirects without following them', async () => {
  const config = {
    id: '123456789012345678',
    secret: 'fake',
    redirect: 'https://nicholasgp.lol/callback'
  };
  const mock = async (url, options) => {
    assert.equal(options.redirect, 'manual');
    return new Response(null, { status: 302, headers: { Location: 'https://other.example' } });
  };
  assert.deepEqual(await discordLoginIdentity(config, 'abc', mock), { error: 'token' });
  const ok = async (url, options) => {
    assert.equal(options.redirect, 'manual');
    return url.endsWith('/token')
      ? Response.json({ access_token: 'fake', token_type: 'Bearer' })
      : Response.json({ id: '123456789012345678' });
  };
  assert.deepEqual(await discordLoginIdentity(config, 'abc', ok), { id: '123456789012345678' });
  for (const [providerError, expected] of [
    ['invalid_client', 'client'],
    ['invalid_grant', 'grant']
  ]) {
    assert.deepEqual(
      await discordLoginIdentity(config, 'abc', async () =>
        Response.json({ error: providerError }, { status: 400 })
      ),
      { error: expected }
    );
  }
  assert.deepEqual(
    await discordLoginIdentity(config, 'abc', async () => {
      throw Error('offline');
    }),
    { error: 'token-network' }
  );
});

test('Google and Discord share one authorization flow', async () => {
  const js = await readFile(new URL('../public/profile-pages.js', import.meta.url), 'utf8');
  assert.ok(js.includes("startOAuth('discord')"));
  assert.ok(js.includes("startOAuth('google')"));
  assert.ok(js.includes("accountAPI(provider + '/start', data)"));
  assert.ok(js.includes('if (d.owner && d.owner !== account?.username) return;'));
  assert.ok(js.includes('if (authBusy || !authReady) return;'));
});
