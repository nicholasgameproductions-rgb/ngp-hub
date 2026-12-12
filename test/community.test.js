import { test } from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { Guestbook, guestbook, validateEntry } from '../guestbook.js';
import { discordData, inviteCode } from '../discord.js';

globalThis.crypto ??= webcrypto;

const origin = 'https://example.com';
const token = 'test-token-only-1234567890123456';

function fixture() {
  const map = new Map();
  const storage = {
    async get(key) {
      return structuredClone(map.get(key));
    },
    async put(key, value) {
      map.set(key, structuredClone(value));
    },
    async transaction(fn) {
      return fn(this);
    }
  };
  const object = new Guestbook({ storage }, { GUESTBOOK_ADMIN_TOKEN: token });
  return { object, map };
}

function req(path = '/api/guestbook', data, secret) {
  const headers = { Origin: origin, 'CF-Connecting-IP': '192.0.2.1' };
  if (secret) headers.Authorization = 'Bearer ' + secret;
  if (data !== undefined) headers['Content-Type'] = 'application/json';
  return new Request(origin + path, {
    method: data === undefined ? 'GET' : 'POST',
    headers,
    body: data === undefined ? undefined : JSON.stringify(data)
  });
}

test('Guestbook accepts short plain-text messages only', () => {
  assert.deepEqual(validateEntry({ name: ' nick ', message: ' hi ' }), {
    name: 'nick',
    message: 'hi'
  });
  assert.equal(validateEntry({ name: '', message: 'hi' }), null);
  assert.equal(validateEntry({ name: 'nick', message: 'x'.repeat(281) }), null);
  assert.equal(validateEntry({ name: 'nick', message: 'https://example.com' }), null);
});

test('Guestbook hides pending entries, limits spam, and supports moderation', async () => {
  const { object, map } = fixture();
  const post = await object.fetch(req('/api/guestbook', { name: 'nick', message: 'hello' }));
  assert.equal(post.status, 201);
  assert.deepEqual((await (await object.fetch(req())).json()).entries, []);
  assert.equal((await object.fetch(req('/api/guestbook/admin'))).status, 401);
  assert.equal((await object.fetch(req('/api/guestbook/admin', undefined, 'wrong'))).status, 401);
  assert.equal(
    (await object.fetch(req('/api/guestbook', { name: 'nick', message: 'again' }))).status,
    429
  );
  assert.ok(!JSON.stringify([...map.entries()]).includes('192.0.2.1'));
  const { entries } = await (
    await object.fetch(req('/api/guestbook/admin', undefined, token))
  ).json();
  assert.equal(entries[0].approved, false);
  const id = entries[0].id;
  assert.equal(
    (await object.fetch(req('/api/guestbook/admin', { action: 'approve', id }, token))).status,
    200
  );
  const published = (await (await object.fetch(req())).json()).entries;
  assert.equal(published[0].message, 'hello');
  assert.ok(!('approved' in published[0]));
  assert.equal(
    (await object.fetch(req('/api/guestbook/admin', { action: 'delete', id }, token))).status,
    200
  );
  assert.deepEqual((await (await object.fetch(req())).json()).entries, []);
});

test('Guestbook rejects cross-origin posts and missing bindings', async () => {
  const request = new Request(origin + '/api/guestbook', {
    method: 'POST',
    headers: { Origin: 'https://other.example' }
  });
  assert.equal((await guestbook(request, { GUESTBOOK: {} })).status, 403);
  assert.equal((await guestbook(req(), {})).status, 503);
});

test('Discord counts are real numbers or unavailable, never invented', () => {
  assert.deepEqual(
    discordData(
      { guild: { name: 'test' }, approximate_member_count: 12, approximate_presence_count: 0 },
      'abc'
    ),
    {
      available: true,
      name: 'test',
      members: 12,
      online: 0,
      invite: 'https://discord.gg/abc'
    }
  );
  assert.equal(discordData({ guild: { name: 'test' } }, 'abc').members, null);
  assert.equal(inviteCode('abc/other'), null);
  assert.throws(() => discordData({}, 'abc'));
});
