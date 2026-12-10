import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const code = await readFile(new URL('../public/weather-interaction.js', import.meta.url), 'utf8');
const { rainCount, rainDrop, advanceRain, splashShape, weatherPulse } = new Function(
  code.slice(code.indexOf('function clamp('), code.indexOf('const canvas=')) +
  ';return {rainCount,rainDrop,advanceRain,splashShape,weatherPulse}'
)();

test('Rain has three depth planes and bounded density', () => {
  const sample = Array.from({ length: 100 }, (_, i) => rainDrop(i, 100, 800, 600, () => .5));
  assert.deepEqual([...new Set(sample.map(p => p.layer))], [0, 1, 2]);
  assert.ok(sample[24].speed > sample[0].speed);
  assert.ok(sample[24].length > sample[0].length);
  assert.ok(rainCount(1920, 1080, true) > rainCount(1920, 1080, false));
  assert.ok(rainCount(7680, 4320, true) <= 160);
});

test('Rain impacts at the correct surface and wind follows mouse direction', () => {
  const p = rainDrop(24, 100, 800, 600, () => .5);
  Object.assign(p, { x: 200, y: 580, floor: 590 });
  const impact = advanceRain(p, 30, 800, 600, .4, .2, 0, () => .5);
  assert.equal(impact.y, 590);
  assert.ok(impact.x > 200 && impact.x < 210);
  assert.ok(p.y < 0);
  const left = rainDrop(0, 100, 800, 600, () => .5);
  const right = { ...left };
  advanceRain(left, 16, 800, 600, -1, 0, 0);
  advanceRain(right, 16, 800, 600, 1, 0, 0);
  assert.ok(left.vx < 0 && right.vx > 0);
});

test('Rain pulse increases velocity, ripples spread and fade', () => {
  const quiet = rainDrop(0, 100, 800, 600, () => .5);
  const beat = { ...quiet };
  advanceRain(quiet, 16, 800, 600, 0, 0, 0);
  advanceRain(beat, 16, 800, 600, 0, 0, 1);
  assert.ok(beat.vy > quiet.vy);
  assert.ok(splashShape(.2, .4, 2).radius > splashShape(0, .4, 2).radius);
  assert.ok(splashShape(.2, .4, 2).opacity < 1);
  assert.equal(splashShape(.4, .4, 2).opacity, 0);
});

test('Rain streaks remain narrow and splash near the bottom edge', () => {
  for (let i=0;i<100;i++) {
    const p=rainDrop(i,100,800,600,()=>.5);
    assert.ok(p.floor>=589 && p.floor<600);
    assert.ok(p.length>=16 && p.length<=90);
  }
  assert.ok(weatherPulse(1).rainWidth < 1.2);
  assert.ok(weatherPulse(1).rainLength > 1);
});
