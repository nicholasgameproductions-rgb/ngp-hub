import { test } from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
test('Discord OAuth never follows redirects on older Workers runtimes',async()=>{
  const source=await readFile(new URL('../discord-presence.js',import.meta.url),'utf8');
  assert.equal((source.match(/redirect:'manual'/g)||[]).length,2);
  assert.ok(!source.includes("redirect:'error'"));
  assert.match(source,/if\(!response\.ok\)/);
  assert.match(source,/if\(!user\.ok\)/);
});
