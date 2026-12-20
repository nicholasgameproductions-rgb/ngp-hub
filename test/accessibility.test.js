import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = (path) => readFile(new URL('../public/' + path, import.meta.url), 'utf8');
test('Weather follows its own setting instead of system motion', async () => {
  const js = await read('weather-interaction.js'),
    css = await read('weather.css');
  const allowed = new Function(
    'root',
    'document',
    js.slice(js.indexOf('function allowed()'), js.indexOf('function resize()')) +
      'return allowed();'
  );
  for (const weather of ['snow', 'rain', 'off'])
    for (const hidden of [true, false])
      for (const game of [true, false]) {
        assert.equal(
          allowed(
            { dataset: { weather } },
            {
              hidden,
              body: { dataset: { page: game ? 'play' : 'home', gameActive: String(game) } }
            }
          ),
          weather !== 'off' && !hidden && !game
        );
      }
  assert.doesNotMatch(js, /prefers-reduced-motion|weatherMotion/);
  assert.doesNotMatch(css, /prefers-reduced-motion/);
});
test('All music seek controls have labels and keyboard instructions', async () => {
  for (const [page, ids] of [
    ['index.html', ['homeSeek']],
    ['music/index.html', ['musicSeek']],
    ['profiles/index.html', ['seek']]
  ]) {
    const html = await read(page);
    for (const id of ids) {
      const tag = html.match(new RegExp('<input[^>]*id="' + id + '"[^>]*>'))[0];
      assert.match(tag, /aria-label="Song position"/);
      assert.match(tag, /aria-valuetext=/);
      assert.match(tag, /aria-describedby=/);
      assert.doesNotMatch(tag, /\sdisabled(?:\s|>)/);
    }
  }
  for (const path of ['music-player.js', 'profile-pages.js']) {
    const js = await read(path);
    assert.match(
      js,
      /\[\s*'ArrowLeft',\s*'ArrowDown',\s*'ArrowRight',\s*'ArrowUp',\s*'Home',\s*'End',\s*'PageUp',\s*'PageDown'\s*\]/
    );
    assert.match(js, /aria-valuetext/);
  }
});

test('The decorative home avatar is not a keyboard tab stop', async () => {
  const html = await read('index.html');
  const tag = html.match(/<[^>]*id="profileEgg"[^>]*>/)[0];
  assert.match(tag, /^<img\b/);
  assert.doesNotMatch(tag, /\b(?:tabindex|role)=/i);
  assert.match(tag, /draggable="false"/);
});

test('Weather has a CSS fallback', async () => {
  const js = await read('weather-interaction.js'),
    css = await read('weather.css');
  assert.match(js, /fallbackField\('snow',\s*24\)/);
  assert.match(js, /fallbackField\('rain',\s*120\)/);
  assert.match(js, /catch\s*\{\s*useFallback\(\);\s*(?:return;\s*)?\}/);
  assert.doesNotMatch(css, /html\[data-motion=['"]?off['"]?\] \.ngp-weather/);
});
