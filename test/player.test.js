import { assembled as html } from './assembled.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const [script, catalogCode] = await Promise.all(
  ['music-player.js', 'music-catalog.js'].map((p) =>
    readFile(new URL('../public/' + p, import.meta.url), 'utf8')
  )
);
function harness({
  quiet = true,
  query = '',
  fail = 0,
  alwaysFail = false,
  rate = 1,
  random = Math.random
} = {}) {
  const storage = new Map([['ngp-hub-music', JSON.stringify({ rate })]]),
    session = new Map(quiet ? [['ngp-sound-mode', 'quiet']] : []);
  const area = (m) => ({
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k)
  });
  class E {
    constructor(tag = 'div') {
      this.tag = tag;
      this.children = [];
      this.dataset = {};
      this.style = {};
      this.attrs = {};
      this.events = {};
      this.className = '';
      this.textContent = '';
      this.value = '';
      this.hidden = false;
      this.files = [];
      this.classList = {
        toggle: (k, v) => {
          const s = new Set(this.className.split(/\s+/).filter(Boolean));
          v ? s.add(k) : s.delete(k);
          this.className = [...s].join(' ');
        },
        contains: (k) => this.className.split(/\s+/).includes(k)
      };
    }
    append(...x) {
      this.children.push(...x);
    }
    replaceChildren(...x) {
      this.children = x;
    }
    setAttribute(k, v) {
      this.attrs[k] = String(v);
    }
    getAttribute(k) {
      return this.attrs[k] ?? null;
    }
    addEventListener(k, fn) {
      (this.events[k] ??= []).push(fn);
    }
    emit(k, e = {}) {
      for (const f of this.events[k] || []) f(e);
    }
    focus() {}
    closest() {
      return null;
    }
    querySelector(sel) {
      const q = sel.match(/^\[data-track="(\d+)"\] (.+)$/);
      if (q)
        return (
          this.children.find((x) => String(x.dataset.track) === q[1])?.querySelector(q[2]) || null
        );
      for (const n of this.children) {
        if (sel.startsWith('.') && n.classList.contains(sel.slice(1))) return n;
        const v = n.querySelector(sel);
        if (v) return v;
      }
      return null;
    }
  }
  const ids = Object.fromEntries([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => [m[1], new E()]));
  ids.enterScreen.hidden = true;
  ids.musicRate.value = '1';
  ids.sleepMusic.value = '0';
  ids.musicSort.value = 'original';
  const body = new E(),
    bars = new E(),
    header = new E(),
    main = new E(),
    footer = new E();
  body.dataset.page = 'music';
  const doc = {
    body,
    getElementById: (k) => ids[k],
    createElement: (t) => new E(t),
    createElementNS: (_, t) => new E(t),
    querySelector: (s) =>
      ({
        '.sound-bars': bars,
        header: header,
        main: main,
        footer: footer,
        '#enterScreen': ids.enterScreen
      })[s] || null,
    addEventListener() {}
  };
  const win = { addEventListener() {} };
  new Function('window', catalogCode)(win);
  const a = ids.musicAudio;
  let calls = 0;
  Object.assign(a, {
    paused: true,
    volume: 0.25,
    muted: false,
    duration: NaN,
    currentTime: 0,
    playbackRate: 1,
    src: '',
    load() {
      this.currentTime = 0;
      this.duration = NaN;
    },
    pause() {
      const was = !this.paused;
      this.paused = true;
      if (was) this.emit('pause');
    },
    async play() {
      calls++;
      if (alwaysFail || calls <= fail) {
        const e = new Error('bad source');
        e.name = 'NotSupportedError';
        throw e;
      }
      this.paused = false;
      this.emit('playing');
    }
  });
  const TestURL = class {
    constructor(h) {
      this.searchParams = {
        get: (k) => {
          const match = h.match(new RegExp('[?&]' + k + '=([^&]+)'));
          return match ? decodeURIComponent(match[1]) : null;
        }
      };
    }
  };
  new Function(
    'window',
    'document',
    'localStorage',
    'sessionStorage',
    'location',
    'navigator',
    'setInterval',
    'setTimeout',
    'toast',
    'copy',
    'URL',
    'Math',
    script
  )(
    win,
    doc,
    area(storage),
    area(session),
    { href: 'https://example.com/music/' + query, origin: 'https://example.com' },
    {},
    () => 0,
    () => 0,
    () => {},
    () => {},
    TestURL,
    Object.assign(Object.create(Math), { random })
  );
  ids.enterQuiet.onclick({ stopPropagation() {} });
  return { ids, a, storage, player:win.ngpSiteMusic, calls: () => calls };
}
async function settle() {
  for (let i = 0; i < 20; i++) await Promise.resolve();
}
test('All 145 songs and silent entry', () => {
  const { ids, a } = harness({ random: () => 0.5 });
  assert.equal(ids.musicQueue.children.length, 145);
  assert.equal(a.paused, true);
  assert.notEqual(ids.trackTitle.textContent, 'Nightcrawler - Instrumental Slowed');
});
test('deep links and favorite filtering', () => {
  const { ids } = harness({ query: '?track=track-03' });
  assert.equal(ids.trackTitle.textContent, 'Fluxxwave');
  ids.favoriteMusic.onclick();
  ids.savedMusic.onclick();
  assert.equal(ids.musicQueue.children.length, 1);
  assert.equal(ids.musicQueue.children[0].dataset.track, 4);
});
test('Manual queue overrides shuffle', async () => {
  const { ids, a, storage } = harness();
  ids.musicQueue.children[4].children[4].onclick();
  ids.musicQueue.children[5].children[4].onclick();
  ids.nextList.children[1].children[1].children[0].onclick();
  assert.deepEqual(JSON.parse(storage.get('ngp-hub-music')).queue, ['track-04', 'track-03']);
  ids.nextMusic.onclick();
  await settle();
  assert.equal(JSON.parse(storage.get('ngp-hub-music')).id, 'track-04');
  a.emit('ended');
  await settle();
  assert.equal(JSON.parse(storage.get('ngp-hub-music')).id, 'track-03');
});
test('Random first track includes both former intro songs', () => {
  for (const [random, id] of [
    [0, 'track-124'],
    [0.01, 'intro-wiv']
  ])
    assert.equal(JSON.parse(harness({ random: () => random }).storage.get('ngp-hub-music')).id, id);
  assert.notEqual(
    harness({ random: () => 0.4 }).ids.trackTitle.textContent,
    harness({ random: () => 0.8 }).ids.trackTitle.textContent
  );
});
test('all failed sources terminate, then manual retry restarts', async () => {
  const { ids, calls } = harness({ alwaysFail: true, query: '?track=track-03' });
  ids.playMusic.onclick();
  await settle();
  assert.equal(calls(), 4);
  assert.equal(ids.playerState.textContent, 'Unavailable');
  ids.playMusic.onclick();
  await settle();
  assert.equal(calls(), 8);
});
test('source fallback succeeds and speed persists', async () => {
  const { ids, a, calls } = harness({ fail: 2, rate: 0.75 });
  ids.playMusic.onclick();
  await settle();
  assert.equal(calls(), 3);
  assert.equal(a.paused, false);
  assert.equal(a.playbackRate, 0.75);
  assert.equal(ids.playerState.textContent, 'Playing');
});
test('duration and seeking stay synchronized', async () => {
  const { ids, a } = harness({ random: () => 0 });
  ids.playMusic.onclick();
  await settle();
  a.duration = 133;
  a.emit('loadedmetadata');
  ids.homeSeek.value = 500;
  ids.homeSeek.oninput();
  a.emit('timeupdate');
  assert.equal(a.currentTime, 66.5);
  assert.equal(ids.elapsed.textContent, '1:06');
  assert.equal(ids.musicQueue.children[0].children[2].textContent, '2:13');
});

test('Home volume and previous controls use shared player', async () => {
  const { ids, a } = harness({ random: () => 0 });
  ids.homeVolume.value = '41';
  ids.homeVolume.oninput();
  assert.equal(a.volume, 0.41);
  ids.nextMusic.onclick();
  await settle();
  ids.homePrev.onclick();
  await settle();
  assert.equal(ids.trackTitle.textContent, 'Nightcrawler - Instrumental Slowed');
});

test('Homepage favorite control shares library favorites', () => {
  const { ids } = harness();
  ids.homeFavorite.onclick();
  ids.savedMusic.onclick();
  assert.equal(ids.musicQueue.children.length, 1);
  assert.equal(ids.homeFavorite.attrs['aria-pressed'], 'true');
});

test('Automatic shuffle covers all 145 tracks once per cycle', async () => {
  const { ids, a, storage } = harness();
  ids.playMusic.onclick();
  await settle();
  const heard = new Set([JSON.parse(storage.get('ngp-hub-music')).id]);
  for (let i = 1; i < 145; i++) {
    a.emit('ended');
    await settle();
    const id = JSON.parse(storage.get('ngp-hub-music')).id;
    assert.equal(heard.has(id), false);
    heard.add(id);
  }
  assert.equal(heard.size, 145);
  assert.ok(heard.has('track-124') && heard.has('intro-wiv'));
  const last = JSON.parse(storage.get('ngp-hub-music')).id;
  a.emit('ended');
  await settle();
  assert.notEqual(JSON.parse(storage.get('ngp-hub-music')).id, last);
});
test('Refresh shuffle stays on', () => {
  const { ids, storage } = harness();
  ids.homeShuffle.onclick();
  assert.equal(JSON.parse(storage.get('ngp-hub-music')).shuffle, true);
});
test('Queue search results and play matching songs', async () => {
  const { ids, storage } = harness();
  ids.musicSearch.value = 'Fluxxwave';
  ids.musicSearch.oninput();
  ids.queueResults.onclick();
  assert.equal(JSON.parse(storage.get('ngp-hub-music')).queue.includes('track-03'), true);
  ids.playResults.onclick();
  await settle();
  assert.equal(ids.trackTitle.textContent.toLowerCase().includes('fluxxwave'), true);
});
test('Home mute is shared', () => {
  const { ids, a } = harness();
  ids.homeMute.onclick();
  assert.equal(a.muted, true);
  assert.equal(ids.muteMusic.attrs['aria-pressed'], 'true');
});

test('Explicit repeat one works on any track', async () => {
  const { ids, a, storage } = harness();
  const first = JSON.parse(storage.get('ngp-hub-music')).id;
  ids.repeatMusic.onclick();
  ids.playMusic.onclick();
  await settle();
  a.emit('ended');
  await settle();
  assert.equal(JSON.parse(storage.get('ngp-hub-music')).id, first);
});
test('deliberate track selection overrides opening', async () => {
  const { ids, a, storage } = harness();
  ids.musicQueue.children[4].children[1].onclick();
  await settle();
  assert.equal(JSON.parse(storage.get('ngp-hub-music')).id, 'track-03');
  assert.equal(a.paused, false);
});

test('dock and home volume and mute stay synchronized', () => {
  const { ids, a } = harness();
  ids.dockVolume.value = '72';
  ids.dockVolume.oninput();
  assert.equal(a.volume, 0.72);
  assert.equal(ids.homeVolPercent.textContent, '72%');
  assert.equal(ids.dockVolPercent.textContent, '72%');
  ids.dockMute.onclick();
  assert.equal(a.muted, true);
  assert.equal(ids.homeVolumeShell.dataset.muted, 'true');
  assert.equal(ids.dockVolumeShell.dataset.muted, 'true');
  ids.homeVolume.value = '35';
  ids.homeVolume.oninput();
  assert.equal(a.muted, false);
  assert.equal(ids.dockVolPercent.textContent, '35%');
});

test('Every playback button switches icons and its accessible label together', async () => {
  const { ids } = harness({ query: '?track=track-03' });
  for (const id of ['homePlay', 'playMusic', 'dockPlay']) {
    const button = html.match(
      new RegExp('<button[^>]*id="' + id + '"[^>]*>[\\s\\S]*?</button>')
    )[0];
    assert.match(button, /class="play-symbol"/);
    assert.match(button, /class="pause-symbol"/);
    assert.equal(ids[id].dataset.playing, 'false');
    assert.equal(ids[id].getAttribute('aria-label'), 'Play');
  }
  ids.homePlay.onclick();
  await settle();
  for (const id of ['homePlay', 'playMusic', 'dockPlay']) {
    assert.equal(ids[id].dataset.playing, 'true');
    assert.equal(ids[id].getAttribute('aria-label'), 'Pause');
  }
  const row = ids.musicQueue.children.find((r) => r.classList.contains('current'));
  const number = row.querySelector('.track-number');
  assert.equal(number.dataset.playing, 'true');
  assert.equal(number.children[0].tag, 'svg');
  assert.equal(number.getAttribute('aria-label'), 'Pause Fluxxwave');
  ids.dockPlay.onclick();
  await settle();
  assert.equal(number.dataset.playing, 'false');
  assert.equal(ids.homePlay.getAttribute('aria-label'), 'Play');
});

test('Named playlists keep ordered track IDs separate from the live queue', () => {
  const {ids, storage} = harness();
  ids.queueResults.onclick();
  const queue = JSON.parse(storage.get('ngp-hub-music')).queue;
  ids.mixName.value = '  Late night  ';
  ids.saveQueue.onclick();
  assert.deepEqual(JSON.parse(storage.get('ngp-hub-playlists-v1')), [{name:'Late night', ids:queue}]);
  ids.clearNext.onclick();
  ids.mixList.children[0].children[2].onclick();
  assert.deepEqual(JSON.parse(storage.get('ngp-hub-music')).queue, queue);
  ids.mixList.children[0].children[2].onclick();
  assert.match(ids.mixNote.textContent, /Make room/);
});

test('Hub search queues songs without changing the current track or playing audio', async () => {
  const {player, ids, storage, a} = harness({query:'?track=track-03'});
  const list=player.tracksForSearch();
  assert.equal(list.length,145);
  const song=list.find(row=>row.title.includes('Nightcrawler'));
  assert.equal(song.queue(),true);
  assert.equal(ids.trackTitle.textContent,'Fluxxwave');
  assert.equal(a.paused,true);
  assert.deepEqual(JSON.parse(storage.get('ngp-hub-music')).queue,['track-124']);
  ids.musicSearch.value='Reyes Fluxxwave';
  ids.musicSearch.oninput();
  assert.equal(ids.musicQueue.children.length,2);
  song.play();
  await settle();
  assert.match(ids.trackTitle.textContent,/Nightcrawler/);
});
