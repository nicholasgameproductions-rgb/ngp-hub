import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
test('Every Hub document requires entry before playback; no route reopens the gate', async () => {
  const js = await readFile(new URL('../public/music-player.js', import.meta.url), 'utf8');
  assert.match(
    js,
    /function play\(retry\s*=\s*true\)\s*\{\s*if\s*\(!\$\('enterScreen'\)\.hidden\)\s*return/
  );
  assert.match(js, /reveal\(\);\s*\}\)\(\);\s*$/);
  assert.doesNotMatch(js, /sessionStorage\.getItem\('ngp-sound-mode'\)/);
  assert.match(js, /if\s*\(sound\s*&&\s*read\('ngp-autoplay',\s*true\)\s*!==\s*false\)/);
  for (const p of ['', 'projects/', 'server/', 'music/', 'tools/', 'workspace/', 'updates/']) {
    const html = await readFile(new URL('../public/' + p + 'index.html', import.meta.url), 'utf8');
    assert.match(html, /id="enterScreen"/);
    assert.match(html, /click to enter/);
  }
});
