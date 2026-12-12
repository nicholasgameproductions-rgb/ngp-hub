import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validDiscordId, validateSnapshot, authorizationURL } from '../discord-presence.js';
const id = '123456789012345678';
test('Discord IDs must be numeric snowflakes', () => {
  assert.equal(validDiscordId(id), true);
  for (const x of [null, 123, '../x', '1'.repeat(21), 'abc'])
    assert.equal(validDiscordId(x), false);
});
test('Native OAuth only requests identity', () => {
  const redirect = 'https://example.com/api/account/features/discord-callback';
  const url = new URL(authorizationURL({ id, redirect }, 'state-value'));
  assert.equal(url.origin, 'https://discord.com');
  assert.equal(url.searchParams.get('scope'), 'identify');
  assert.equal(url.searchParams.get('state'), 'state-value');
  assert.equal(url.searchParams.get('redirect_uri'), redirect);
});
test('First-party presence snapshots omit extra details and reject invalid data', () => {
  const p = {
    id,
    username: 'example',
    status: 'online',
    activity: { type: 'playing', name: 'Minecraft', detail: 'private' },
    private: 'secret'
  };
  assert.deepEqual(validateSnapshot(p), {
    id,
    username: 'example',
    status: 'online',
    activity: { type: 'playing', name: 'Minecraft', detail: '' }
  });
  assert.equal(validateSnapshot({ ...p, status: 'offline' }).activity, null);
  assert.equal(validateSnapshot({ ...p, status: 'invalid' }), null);
  assert.equal(validateSnapshot({ ...p, id: 'bad' }), null);
  assert.deepEqual(
    validateSnapshot({ ...p, activity: { type: 'listening', name: 'Song', detail: 'Artist' } })
      .activity,
    { type: 'listening', name: 'Song', detail: 'Artist' }
  );
});
