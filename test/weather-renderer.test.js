import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
function exercise(code) {
  const assert = (v, m) => {
    if (!v) throw Error(m);
  };
  let calls = 0,
    lines = 0,
    clock = 0,
    seq = 0,
    queue = new Map(),
    watch = [],
    events = {},
    mediaEvents = {},
    reduced = { matches: false, addEventListener: (k, f) => (mediaEvents[k] = f) };
  let broken = false;
  const coords = [];
  const ctx = {
    clearRect() {},
    setTransform() {},
    fillText() {},
    drawImage(sprite, x, y, w, h) {
      if (broken) throw Error('canvas lost');
      assert([x, y, w, h].every(Number.isFinite), 'bad coordinate');
      calls++;
      coords.push([x, y]);
    },
    beginPath() {},
    moveTo() {},
    lineTo() {
      lines++;
    },
    ellipse() {},
    stroke() {}
  };
  function el() {
    return {
      dataset: {},
      children: [],
      style: { setProperty() {} },
      append(n) {
        this.children.push(n);
      },
      setAttribute() {},
      removeAttribute(k) {
        if (k === 'data-canvas-weather') delete this.dataset.canvasWeather;
      },
      querySelector() {
        return null;
      },
      getContext() {
        return ctx;
      }
    };
  }
  const root = el(),
    layer = el(),
    body = el();
  root.dataset = { weather: 'snow', theme: 'dark', reactiveWeather: 'true' };
  body.dataset.page = 'home';
  const document = {
    documentElement: root,
    body,
    hidden: false,
    querySelector: () => layer,
    createElement: el,
    addEventListener(k, f) {
      events[k] = f;
    }
  };
  const window = {
    matchMedia: () => reduced,
    addEventListener(k, f) {
      events[k] = f;
    },
    get ngpSiteMusic() {
      throw Error('weather must not read music');
    }
  };
  class Observer {
    constructor(f) {
      watch.push(f);
    }
    observe() {}
  }
  const raf = (f) => {
    queue.set(++seq, f);
    return seq;
  };
  const cancel = (id) => queue.delete(id);
  new Function(
    'document',
    'window',
    'localStorage',
    'MutationObserver',
    'innerWidth',
    'innerHeight',
    'devicePixelRatio',
    'requestAnimationFrame',
    'cancelAnimationFrame',
    'performance',
    code
  )(document, window, { getItem: () => null }, Observer, 1000, 800, 1, raf, cancel, {
    now: () => clock
  });
  function step(n) {
    for (let i = 0; i < n; i++) {
      clock += 16.7;
      const f = [...queue.values()];
      queue.clear();
      for (const cb of f) cb(clock);
    }
  }
  assert(root.dataset.weatherRenderer === 'canvas', 'initial renderer');
  step(20);
  assert(calls > 200 && queue.size === 1, 'snow loop');
  assert(coords[0][1] !== coords[12][1], 'snow not moving');
  const before = coords.at(-12)[0];
  events.pointermove({ pointerType: 'mouse', clientX: 950, clientY: 400 });
  step(20);
  assert(coords.at(-12)[0] !== before, 'mouse moves snow');
  root.dataset.weather = 'rain';
  watch[0]();
  step(30);
  assert(lines > 100 && queue.size === 1, 'rain loop');
  reduced.matches = true;
  step(10);
  assert(
    queue.size === 1 && root.dataset.weatherState === 'on',
    'system setting does not stop weather'
  );
  root.dataset.weather = 'snow';
  watch[0]();
  step(10);
  assert(queue.size === 1 && root.dataset.weatherState === 'on', 'switch weather');
  root.dataset.weather = 'snow';
  watch[0]();
  broken = true;
  step(1);
  assert(
    !queue.size && root.dataset.weatherRenderer === 'css' && !layer.dataset.canvasWeather,
    'fallback'
  );
  broken = false;
  events['ngp:weather-reset']();
  step(10);
  assert(queue.size === 1 && root.dataset.weatherRenderer === 'canvas', 'retry');
  document.hidden = true;
  events.visibilitychange();
  assert(!queue.size, 'hidden pause');
  document.hidden = false;
  events.visibilitychange();
  step(10);
  assert(queue.size === 1, 'resume');
  root.dataset.weather = 'off';
  watch[0]();
  assert(!queue.size && root.dataset.weatherState === 'off', 'off');
  return { snowDraws: calls, rainStrokes: lines, scenarios: 9 };
}
test('weather actually draws, switches, pauses and recovers', async () =>
  exercise(await readFile(new URL('../public/weather-interaction.js', import.meta.url), 'utf8')));
