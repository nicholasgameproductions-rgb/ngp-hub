import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gatewaySnapshot, resumeEndpoint } from '../discord-gateway.js';
const id = '123456789012345678';
test('presence data distinguishes unknown and offline', () => {
  assert.equal(gatewaySnapshot(id, 'Nick', null).status, 'unavailable');
  assert.equal(gatewaySnapshot(id, 'Nick', { status: 'offline' }).status, 'offline');
  assert.equal(
    gatewaySnapshot(id, 'Nick', { client_status: { desktop: 'online' } }).status,
    'online'
  );
  assert.equal(
    gatewaySnapshot(id, 'Nick', { status: 'idle', activities: [{ type: 0, name: 'Minecraft' }] })
      .activity.name,
    'Minecraft'
  );
  assert.equal(
    gatewaySnapshot(id, 'Nick', { status: 'offline', activities: [{ type: 0, name: 'Minecraft' }] })
      .activity,
    null
  );
});
test('resume endpoints stay on the Discord Gateway', () => {
  assert.equal(
    resumeEndpoint('wss://gateway-us-east1-b.discord.gg'),
    'https://gateway-us-east1-b.discord.gg/?v=10&encoding=json'
  );
  assert.equal(
    resumeEndpoint('wss://evil.example'),
    'https://gateway.discord.gg/?v=10&encoding=json'
  );
});
