import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const code = await readFile(new URL('../public/music-player.js', import.meta.url), 'utf8');
const make = new Function(code.slice(code.indexOf('function createFocusAudio('), code.indexOf('const focusAudio =')) + ';return createFocusAudio')();

function events(target = {}) {
  const handlers = {};
  return Object.assign(target, {
    addEventListener(name, handler) {
      (handlers[name] ??= []).push(handler);
    },
    fire(name) {
      for (const handler of handlers[name] ?? []) handler();
    }
  });
}

function fixture() {
  const gains = [], filters = [];
  let sources = 0;
  const param = () => ({
    value: 0, targets: [],
    cancelScheduledValues() {},
    cancelAndHoldAtTime() {},
    setTargetAtTime(value, time, duration) { this.targets.push({ value, duration }); }
  });
  class AudioContext {
    constructor() { this.state = 'running'; this.currentTime = 1; this.destination = {}; }
    createGain() {
      const node = { gain: param(), connect() {} };
      gains.push(node);
      return node;
    }
    createBiquadFilter() {
      const node = { frequency: param(), Q: param(), connect() {} };
      filters.push(node);
      return node;
    }
    createMediaElementSource() { sources++; return { connect() {} }; }
  }
  const doc = events({ hidden: false, hasFocus: () => true });
  const win = events({ AudioContext });
  const audio = events({ volume: .25, currentTime: 42, muted: false });
  return { doc, win, audio, gains, filters, sources: () => sources };
}

test('Music fades between dry and muffled audio without touching playback', () => {
  const f = fixture();
  make(f.audio, f.doc, f.win);
  f.audio.fire('playing');
  f.doc.fire('pointerdown');
  assert.equal(f.sources(), 1);
  assert.equal(f.audio.crossOrigin, 'anonymous');
  assert.equal(f.filters[0].type, 'lowpass');
  assert.equal(f.filters[0].frequency.value, 780);
  assert.equal(f.gains[0].gain.value, 1);
  assert.equal(f.gains[1].gain.value, 0);
  f.doc.hidden = true;
  f.doc.fire('visibilitychange');
  assert.deepEqual(f.gains[0].gain.targets.at(-1), { value: 0, duration: .18 });
  assert.deepEqual(f.gains[1].gain.targets.at(-1), { value: .72, duration: .18 });
  f.doc.hidden = false;
  f.doc.fire('visibilitychange');
  assert.equal(f.gains[0].gain.targets.at(-1).value, 1);
  assert.equal(f.gains[1].gain.targets.at(-1).value, 0);
  f.win.fire('blur');
  assert.equal(f.gains[1].gain.targets.at(-1).value, .72);
  f.win.fire('focus');
  assert.equal(f.gains[0].gain.targets.at(-1).value, 1);
  assert.equal(f.audio.volume, .25);
  assert.equal(f.audio.currentTime, 42);
  assert.equal(f.audio.muted, false);
});

test('A suspended audio context does not intercept ordinary playback', async () => {
  const f = fixture();
  let release;
  f.win.AudioContext = class extends f.win.AudioContext {
    constructor() { super(); this.state = 'suspended'; }
    resume() { return new Promise(resolve => { release = () => { this.state = 'running'; resolve(); }; }); }
  };
  make(f.audio, f.doc, f.win);
  f.audio.fire('playing');
  assert.equal(f.sources(), 0);
  release();
  await Promise.resolve();
  assert.equal(f.sources(), 1);
});

test('Browsers without Web Audio retain ordinary playback', () => {
  const f = fixture();
  delete f.win.AudioContext;
  make(f.audio, f.doc, f.win).unlock();
  assert.equal(f.sources(), 0);
  assert.equal(f.audio.crossOrigin, undefined);
});

test('Bass response follows real FFT samples and stops when muted', () => {
  const f = fixture();
  let level = 0;
  let ctx;
  f.win.AudioContext = class extends f.win.AudioContext {
    constructor() { super(); ctx = this; this.sampleRate = 48000; }
    createAnalyser() {
      return { frequencyBinCount: 1024, connect() {},
        getByteFrequencyData(bins) { bins.fill(level); } };
    }
  };
  const effect = make(f.audio, f.doc, f.win);
  f.audio.fire('playing');
  assert.equal(effect.bass(), 0);
  level = 240;
  ctx.currentTime += .016;
  const peak = effect.bass();
  assert.ok(peak > .25 && peak <= 1);
  level = 0;
  for (let i = 0; i < 50; i++) { ctx.currentTime += .016; effect.bass(); }
  assert.ok(effect.bass() < peak);
  f.audio.muted = true;
  assert.equal(effect.bass(), 0);
});
