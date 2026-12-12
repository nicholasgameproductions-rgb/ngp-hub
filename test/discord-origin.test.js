import { test } from 'node:test';
import assert from 'node:assert/strict';
import { discordOrigin } from '../discord-presence.js';
test('OAuth uses only trusted NGP origins', () => {
  assert.equal(
    discordOrigin('https://ngp-lol.nicholasgameproductions.workers.dev'),
    'https://ngp-lol.nicholasgameproductions.workers.dev'
  );
  assert.equal(
    discordOrigin('https://ngp-hub.nicholasgameproductions.workers.dev'),
    'https://ngp-hub.nicholasgameproductions.workers.dev'
  );
  assert.equal(discordOrigin('https://evil.example'), null);
  assert.equal(
    discordOrigin('https://custom.example', 'https://custom.example'),
    'https://custom.example'
  );
});
