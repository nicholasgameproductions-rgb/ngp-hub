import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const source = await readFile(new URL('../public/utility-pack.js', import.meta.url), 'utf8');
const f = new Function(
  source.slice(source.indexOf('const fmt ='), source.indexOf('function setup(')) +
    ';return {stackCalc,distanceCalc,byteCalc,rgbCalc,durationCalc,jsonDiff}'
)();
test('Stack remainder', () => assert.match(f.stackCalc(65, 64), /Remainder: 1/));
test('3D distance', () => assert.match(f.distanceCalc('0 0 0', '3 4 0'), /3D distance: 5/));
test('Color conversion', () => assert.equal(f.rgbCalc('#abc').hex, '#aabbcc'));
test('Duration subtraction', () =>
  assert.match(f.durationCalc('00:01:00', '00:02:00', 'Subtract'), /^-00:01:00/));
test('JSON key order ignored', () =>
  assert.equal(f.jsonDiff('{"a":1,"b":2}', '{"b":2,"a":1}'), 'No differences.'));
