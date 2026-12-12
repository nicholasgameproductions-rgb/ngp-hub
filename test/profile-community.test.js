import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgets, cleanText } from '../profile-community.js';
test('widgets allow only supported types, zones and bounded values', () => {
  assert.deepEqual(validateWidgets([{ type: 'clock', label: 'Time', zone: 'UTC' }]), [
    { type: 'clock', label: 'Time', zone: 'UTC' }
  ]);
  for (const bad of [
    [{ type: 'clock', label: 'Time', zone: 'nope' }],
    [{ type: 'countdown', label: 'Date', at: Infinity }],
    [{ type: 'html', label: 'Script' }],
    [
      { type: 'favorite', label: 'x', value: 'y' },
      { type: 'favorite', label: 'x', value: 'z' }
    ]
  ])
    assert.equal(validateWidgets(bad), null);
});
test('plain text validates length and control characters', () => {
  assert.equal(cleanText(' hi ', 500), 'hi');
  assert.equal(cleanText('x'.repeat(501), 500), null);
  assert.equal(cleanText('a\u0000b', 500), null);
  assert.equal(cleanText('<script>', 500), '<script>');
});
