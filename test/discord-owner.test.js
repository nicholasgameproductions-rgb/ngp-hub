import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canLinkDiscord } from '../discord-presence.js';
test('owner aliases require the admin-linked Discord identity', () => {
  assert.equal(canLinkDiscord('nick2', 'owner', ['@home'], 'owner'), true);
  assert.equal(canLinkDiscord('nick2', 'owner', ['@home', 'nick1'], 'owner'), true);
  assert.equal(canLinkDiscord('other', 'someone', ['someone1'], 'owner'), false);
  assert.equal(canLinkDiscord('same', 'someone', ['same'], 'owner'), true);
  assert.equal(canLinkDiscord('@home', 'owner', ['nick1'], null), true);
  assert.equal(canLinkDiscord('new', 'someone', [], null), true);
  assert.equal(canLinkDiscord('other', 'someone', ['someone1'], null), false);
});
