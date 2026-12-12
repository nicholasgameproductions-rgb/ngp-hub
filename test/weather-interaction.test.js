import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const code = await readFile(new URL('../public/weather-interaction.js', import.meta.url), 'utf8');
const { windTarget, easeWind, wrap, step, mouseImpulse, mouseWind, localWind, snowBreeze } =
  new Function(
    code.slice(code.indexOf('function clamp'), code.indexOf('function fallbackField(')) +
      ';return {windTarget,easeWind,wrap,step,mouseImpulse,mouseWind,localWind,snowBreeze}'
  )();
test('Wind responds smoothly and stays bounded', () => {
  assert.equal(windTarget(0, 1000), -1);
  assert.equal(windTarget(500, 1000), 0);
  assert.equal(windTarget(1000, 1000), 1);
  assert.ok(easeWind(1, -1, 16) > 0);
  assert.ok(Math.abs(easeWind(1, 0, 2000)) < 0.002);
  assert.equal(wrap(1090, 1000), -80);
});
test('Fall and wind are frame-rate independent', () => {
  const make = () => ({ x: 500, y: 200, phase: 0, speed: 50, length: 20, splash: 0 });
  const a = make(),
    b = make();
  for (let i = 0; i < 60; i++) step(a, 1000 / 60, 1000, 850, 0.6, false);
  for (let i = 0; i < 120; i++) step(b, 1000 / 120, 1000, 850, 0.6, false);
  assert.ok(Math.abs(a.x - b.x) < 0.5);
  assert.ok(Math.abs(a.y - b.y) < 0.001);
});

test('Rain splashes stay where the drop lands', () => {
  const drop = { x: 500, y: 849, speed: 600, length: 20, phase: 0, splash: 0 };
  step(drop, 16, 1000, 850, 0, true);
  assert.equal(drop.splashX, 500);
  assert.equal(drop.splash, 0.23);
  assert.ok(drop.y < 0);
  step(drop, 16, 1000, 850, 0.5, true);
  assert.equal(drop.splashX, 500);
  assert.ok(drop.splash < 0.23);
});

test('Mouse gusts follow actual movement and stay bounded', () => {
  assert.ok(mouseImpulse(10, 90, 16) > 0);
  assert.ok(mouseImpulse(90, 10, 16) < 0);
  assert.equal(mouseImpulse(0, 10000, 16), 1.15);
  assert.ok(mouseWind(-1, -1) < 0 && mouseWind(1, 1) > 0);
  assert.ok(localWind(10, 10, 10, 10, 1) > 0);
  assert.equal(localWind(300, 300, 10, 10, 1), 0);
});

test('Snow reacts across the field, with extra local momentum and smooth decay', () => {
  const near = { x: 100, y: 100 },
    far = { x: 800, y: 700 };
  const a = snowBreeze(near, 16, 110, 100, 0, 1, 0),
    b = snowBreeze(far, 16, 110, 100, 0, 1, 0);
  assert.ok(a.x > b.x && b.x > 0);
  const before = near.mouseVX;
  snowBreeze(near, 16, null, null, 0, 0, 0);
  assert.ok(near.mouseVX > 0 && near.mouseVX < before);
  for (let i = 0; i < 120; i++) snowBreeze(near, 16, null, null, 0, 0, 0);
  assert.ok(Math.abs(near.mouseVX) < 0.01);
  const left = snowBreeze({ x: 400, y: 300 }, 16, 100, 100, -1, -1, -1);
  assert.ok(left.x < 0 && left.y < 0);
});
