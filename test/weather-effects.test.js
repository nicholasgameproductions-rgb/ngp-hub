import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
test('Both pages load the classic weather renderer', async () => {
  for (const path of ['index.html', 'profiles/index.html']) {
    const html = await readFile(new URL('../public/' + path, import.meta.url), 'utf8');
    assert.match(html, /weather-interaction\.js\?v=\d+"/);
    assert.match(html, /weather\.css\?v=331/);
    assert.doesNotMatch(html, /weather-effects\.js/);
  }
});
