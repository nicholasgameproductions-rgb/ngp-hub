import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const code = await readFile(new URL('../public/typing-studio.js', import.meta.url), 'utf8');
const f = new Function(
  code.slice(code.indexOf('const clamp ='), code.indexOf('const api =')) +
    ';return {clean,parameters,gifError,renderSVG}'
)();
test('bounds and safe imported options', () => {
  assert.equal(f.clean({ width: 99999 }).width, 2400);
  assert.equal(f.clean({ font: '<svg>' }).font, 'monospace');
});
test('escape text and preserve separators', () => {
  const p = f.parameters({ text: 'a|~|b\n<script>' });
  assert.equal(p.values.lines.split(p.values.separator).length, 2);
  const svg = f.renderSVG(new URLSearchParams(p.values));
  assert.ok(!svg.includes('<script>'));
  assert.ok(svg.includes('&lt;'));
});
test('GIF limits', () => {
  assert.ok(f.gifError(f.clean({ width: 1400 }), 1));
  assert.ok(f.gifError(f.clean({ time: 30000, pause: 30000 }), 3));
  assert.equal(f.gifError(f.clean({ format: 'gif' }), 2), '');
});
test('grapheme limit', () =>
  assert.equal(f.parameters({ text: '👩‍💻'.repeat(105) }).lines[0], '👩‍💻'.repeat(100)));
