import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
test('Discord OAuth never follows redirects on older Workers runtimes', async () => {
  const source = await readFile(new URL('../discord-presence.js', import.meta.url), 'utf8');
  assert.equal((source.match(/redirect:\s*'manual'/g) || []).length, 2);
  assert.ok(!/redirect:\s*'error'/.test(source));
  assert.match(source, /if\s*\(!response\.ok\)/);
  assert.match(source, /if\s*\(!user\.ok\)/);
});
