import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const code = await readFile(new URL('../public/weather-interaction.js', import.meta.url), 'utf8');
const { rainCount, rainDrop, advanceRain, splashShape, glassStep, mergeGlass } = new Function(
  code.slice(code.indexOf('function clamp('), code.indexOf('const canvas=')) +
  ';return {rainCount,rainDrop,advanceRain,splashShape,glassStep,mergeGlass}'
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

test('Small droplets stay pinned while larger droplets accelerate under gravity', () => {
  const small = {x:10,y:10,r:1.1,v:0,wait:0,phase:0};
  const large = {...small,r:3};
  for(let i=0;i<60;i++) {
    glassStep(small,16.7,()=>1);
    glassStep(large,16.7,()=>1);
  }
  assert.equal(small.y,10);
  assert.ok(large.y>10 && large.v>0);
});

test('Touching droplets merge by area while distant drops remain separate', () => {
  const a={x:20,y:20,r:3,v:5,wait:0};
  const b={x:21,y:21,r:4,v:10,wait:0};
  assert.equal(mergeGlass(a,{...b,x:100}),false);
  assert.equal(mergeGlass(a,b),true);
  assert.equal(a.r,5);
  assert.equal(a.v,10);
});

test('Rain continues beyond the viewport instead of splashing on the interface', () => {
  const p = rainDrop(10,100,800,600,()=>.5);
  assert.ok(p.floor>600);
});
