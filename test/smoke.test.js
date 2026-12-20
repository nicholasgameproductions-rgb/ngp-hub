import { assembled as html } from './assembled.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import worker from '../worker.js';

const weather = (await readFile(new URL('../public/weather.css', import.meta.url), 'utf8'))
  .replace(/\s*([{}:;])\s*/g, '$1')
  .replace(/;}/g, '}')
  .replace(/,\s*/g, ',')
  .replace(/\s+!important/g, '!important')
  .replace(/\[(data-[\w-]+)=['"]([^'"]+)['"]\]/g, '[$1=$2]');
test('HTML contains required sections and controls', () => {
  for (const id of [
    'projects',
    'server',
    'tools',
    'updates',
    'search',
    'projectList',
    'hashBtn',
    'svgPreview',
    'refreshStatus'
  ])
    assert.ok(html.includes('id="' + id + '"'), id);
});
test('Shared scripts parse', async () => {
  for (const file of [
    'site.js',
    'music-catalog.js',
    'music-player.js',
    'extras.js',
    'studio.js',
    'workbench.js',
    'utility-pack.js',
    'typing-studio.js',
    'hub-effects.js'
  ]) {
    const code = await readFile(new URL('../public/' + file, import.meta.url), 'utf8');
    new vm.Script(code);
    assert.ok(html.includes('src="/' + file + '"') || html.includes('src="/' + file + '?'));
  }
});
test('Each page has a direct route and initial page state', async () => {
  for (const page of ['play', 'projects', 'server', 'music', 'tools', 'workspace', 'updates']) {
    const doc = await readFile(
      new URL('../public/' + page + '/index.html', import.meta.url),
      'utf8'
    );
    assert.ok(doc.includes('data-page="' + page + '"'));
    assert.ok(doc.includes('data-route="' + page + '"'));
  }
});
test('Music starts shuffled unless a track is requested', async () => {
  const code = await readFile(new URL('../public/music-player.js', import.meta.url), 'utf8');
  assert.match(code, /const tracks\s*=\s*\[\s*\{\s*\.\.\.night,/);
  assert.match(code, /id:\s*'intro-wiv'/);
  assert.match(code, /Math\.floor\(Math\.random\(\) \* tracks\.length\)/);
  assert.match(code, /if \(explicit >= 0\) index = explicit;/);
});
test('Asset routing', async () => {
  let called = false;
  const r = await worker.fetch(
    new Request('https://example.com/'),
    {
      ASSETS: {
        fetch: () => {
          called = true;
          return new Response('ok');
        }
      }
    },
    {}
  );
  assert.ok(called);
  assert.equal(await r.text(), 'ok');
});
test('Unknown API route returns 404', async () => {
  assert.equal(
    (await worker.fetch(new Request('https://example.com/api/nope'), {}, {})).status,
    404
  );
});
test('Status API rejects POST', async () => {
  assert.equal(
    (await worker.fetch(new Request('https://example.com/api/status', { method: 'POST' }), {}, {}))
      .status,
    405
  );
});

test('No decorative heart or rose on homepage', () => {
  assert.ok(!html.includes('ambient-flower'));
  assert.ok(!html.includes('enter-heart'));
  assert.ok(html.includes('id="homePlay"'));
});

test('Status moved outside profile into shared header', () => {
  const header = html.match(/<header>[\s\S]*?<\/header>/)[0];
  const landing = html.match(/<section class="landing"[\s\S]*?<\/section>/)[0];
  assert.ok(header.includes('id="heroState"'));
  assert.ok(header.includes('id="heroCount"'));
  assert.ok(!landing.includes('id="heroState"'));
});

test('New home and settings controls exist', () => {
  for (const id of [
    'homeSeek',
    'prefsDialog',
    'statusTrend',
    'mcPreview',
    'labText',
    'passOutput',
    'recentMusic'
  ])
    assert.ok(html.includes('id="' + id + '"'));
});

test('Launcher and local utilities present', () => {
  for (const id of [
    'taskForm',
    'timerDisplay',
    'imageDownload',
    'tellOutput',
    'nextList',
    'profileSnow'
  ])
    assert.ok(html.includes('id="' + id + '"'), id);
});

test('Music library uses real track rows and no fake artwork', () => {
  assert.ok(!html.includes('class="album-art"'));
  assert.ok(!html.includes('class="record"'));
  for (const id of ['musicSort', 'allMusic', 'shareTrack', 'musicRate', 'sleepMusic', 'queueCount'])
    assert.ok(html.includes('id="' + id + '"'));
});

test('Every direct page shows exactly its own content before JavaScript', async () => {
  for (const page of [
    'home',
    'play',
    'projects',
    'server',
    'music',
    'tools',
    'workspace',
    'updates'
  ]) {
    const path = page === 'home' ? 'index.html' : page + '/index.html';
    const doc = await readFile(new URL('../public/' + path, import.meta.url), 'utf8');
    const sections = [...doc.matchAll(/<(?:section|main)\b[^>]*\bdata-route="([^"]+)"[^>]*>/g)];
    assert.equal(sections.length, 1);
    assert.deepEqual(
      sections.filter((m) => !/\s+hidden(?=\s|>)/.test(m[0])).map((m) => m[1]),
      [page]
    );
  }
});
test('Route switching updates all hub section visibility', async () => {
  const code = await readFile(new URL('../public/site.js', import.meta.url), 'utf8');
  const fn = code.slice(code.indexOf('function showRoute('), code.indexOf('window.ngpNavigate ='));
  const names = ['home', 'projects', 'server', 'music', 'tools', 'workspace', 'updates'];
  const sections = names.map((route) => ({ dataset: { route }, hidden: route !== 'home' }));
  const doc = {
    body: { dataset: { page: 'home' } },
    querySelectorAll: (s) => (s === 'main > [data-route]' ? sections : [])
  };
  const win = { scrollTo() {}, dispatchEvent() {}, history: { pushState() {} } };
  const run = new Function(
    'document',
    'window',
    'location',
    'routeNames',
    'routeTitles',
    'pathFor',
    'CustomEvent',
    'const loadProjectCommits = () => {};'+ fn + ';return showRoute;'
  )(
    doc,
    win,
    { pathname: '/' },
    names,
    Object.fromEntries(names.map((n) => [n, n])),
    (n) => '/' + n + '/',
    class {}
  );
  for (const page of [...names].reverse()) {
    run(page, false);
    assert.deepEqual(
      sections.filter((s) => !s.hidden).map((s) => s.dataset.route),
      [page]
    );
  }
});
test('CSS does not hide an entire route using a hardcoded allowlist', async () => {
  const css = (await readFile(new URL('../public/site.css', import.meta.url), 'utf8'))
    .replace(/\s+/g, '')
    .replace(/;}/g, '}');
  assert.ok(css.includes('main>[data-route][hidden]{display:none!important}'));
  assert.ok(!css.includes('main>[data-route]{display:none}'));
  assert.ok(css.includes('main>[data-route]:not([hidden]){display:block}'));
});

test('Play is a separate document with direct client links', async () => {
  const play = await readFile(new URL('../public/play/index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(play, /<iframe|<audio|ngp-weather|enterScreen|music-player\.js/);
  assert.doesNotMatch(html, /id="clientFrame"|src="\/game\.js/);
  assert.match(play, /\/client\/wasm\//);
  assert.match(play, /\/client\/js\//);
  const site = await readFile(new URL('../public/site.js', import.meta.url), 'utf8');
  assert.ok(site.includes("location.assign('/play/' + search);"));
});

test('Home exposes direct project links and shared music controls', () => {
  for (const id of ['homePrev', 'homeVolume', 'homePlay', 'homeNext'])
    assert.ok(html.includes('id="' + id + '"'));
  assert.ok(html.includes('class="personal-projects"'));
  assert.equal([...html.matchAll(/<audio\b/g)].length, 1);
});

test('New workbench controls available', () => {
  for (const id of [
    'coordResult',
    'cmdOutput',
    'motdOutput',
    'regexRun',
    'exportPlaylist',
    'importPlaylist',
    'homeFavorite'
  ])
    assert.ok(html.includes('id="' + id + '"'));
});

test('Homepage has only the personal avatar and no Minecraft showcase image', () => {
  const home = html.slice(
    html.indexOf('<section class="landing"'),
    html.indexOf('<section id="music"')
  );
  assert.equal([...home.matchAll(/<img\b/g)].length, 3);
  assert.ok(home.includes('id="profileEgg"'));
  assert.ok(home.includes('data-discord-avatar'));
  assert.ok(home.includes('id="profileTyping"'));
  assert.ok(!home.includes('themes/'));
  assert.ok(!home.includes('home-shot'));
  for (const id of ['homeFavorite', 'homeVote', 'homeLiveText', 'homeVolume', 'copyHomeIP'])
    assert.ok(home.includes('id="' + id + '"'));
});

test('Utility pack and workspace controls exist', () => {
  for (const id of [
    'stacksRun',
    'distanceRun',
    'bytesRun',
    'rgbRun',
    'urlRun',
    'durationRun',
    'jsondiffRun',
    'pickerRun',
    'filehashRun',
    'toolFilter',
    'snippetList',
    'watchTime'
  ])
    assert.ok(html.includes('id="' + id + '"'), id);
});

test('Browser never calls public status API or bypasses worker cache', async () => {
  const s = await readFile(new URL('../public/site.js', import.meta.url), 'utf8');
  assert.ok(!s.includes('topeaglerservers.com/api/status'));
  assert.ok(!s.includes('/api/status?refresh'));
  assert.ok(s.includes('const STATUS_INTERVAL = 60000'));
  assert.ok(s.includes('await directStatus().catch(() => null)'));
});

test('Home uses original local avatar and optional rose tint', () => {
  const home = html.match(/<section class="landing"[\s\S]*?<\/section>/)[0];
  assert.ok(home.includes('src="/nicholasgp-avatar.png"'));
  assert.ok(home.includes('class="profile-card"'));
  assert.ok(html.includes('data-home-rose="on"'));
});

test('Reference-inspired profile has accessible compact controls', () => {
  for (const id of [
    'profilePrefs',
    'profileExpand',
    'profileMore',
    'profileDrawer',
    'profileTyping',
    'profileSnow',
    'profileAnimate',
    'profileRepeat',
    'profileAvatarCopy'
  ])
    assert.ok(html.includes('id="' + id + '"'), id);
});

test('Public sharing and home server status controls exist', () => {
  for (const id of ['sharePage', 'copyPublicLink', 'profileLiveLabel', 'profileLiveDot'])
    assert.ok(html.includes('id="' + id + '"'), id);
});
test('Each route has public social metadata', async () => {
  for (const page of [
    'home',
    'play',
    'projects',
    'server',
    'music',
    'tools',
    'workspace',
    'updates'
  ]) {
    const path = page === 'home' ? 'index.html' : page + '/index.html';
    const doc = await readFile(new URL('../public/' + path, import.meta.url), 'utf8');
    const url = 'https://nicholasgp.lol/' + (page === 'home' ? '' : page + '/');
    assert.ok(doc.includes('rel="canonical" href="' + url + '"'));
    assert.ok(doc.includes('property="og:url" content="' + url + '"'));
    assert.ok(doc.includes('property="og:image"'));
  }
});

test('Typing studio contains export, preview and advanced controls', () => {
  for (const id of [
    'svgPreview',
    'svgWidth',
    'svgHeight',
    'svgFormat',
    'svgDownload',
    'svgShareEditor',
    'svgCopyHTML',
    'svgSave',
    'svgLoad'
  ])
    assert.ok(html.includes('id="' + id + '"'), id);
});

test('Weather and persistent audio are outside routed content', () => {
  assert.ok(html.indexOf('class="ngp-weather"') > html.indexOf('</main>'));
  assert.ok(html.indexOf('<audio id="musicAudio"') > html.indexOf('</main>'));
  assert.equal([...html.matchAll(/<audio\b/g)].length, 1);
  for (const id of ['homeVolToggle', 'homeVolume', 'dockVolToggle', 'dockVolume', 'profileSnow'])
    assert.ok(html.includes('id="' + id + '"'));
});
test('Internal query routes keep the document and use history', async () => {
  const code = await readFile(new URL('../public/site.js', import.meta.url), 'utf8');
  const fn = code.slice(
    code.indexOf('function routeFor('),
    code.indexOf('window.ngpNavigateHref =', code.indexOf('function routeFor('))
  );
  const location = {
    href: 'https://example.com/',
    origin: 'https://example.com',
    pathname: '/',
    search: ''
  };
  const names = ['home', 'tools', 'music', 'projects', 'server', 'play', 'workspace', 'updates'];
  const doc = { body: { dataset: { page: 'home' } }, querySelectorAll: () => [] };
  const visits = [];
  const win = {
    history: {
      pushState: (s, t, u) => {
        visits.push(u);
        const v = new URL(u, location.href);
        Object.assign(location, { href: v.href, pathname: v.pathname, search: v.search });
      }
    },
    scrollTo() {},
    dispatchEvent() {}
  };
  const run = new Function(
    'document',
    'window',
    'location',
    'routeNames',
    'routeTitles',
    'CustomEvent',
    'const loadProjectCommits = () => {};'+ fn + ';return navigateHref'
  )(doc, win, location, names, Object.fromEntries(names.map((x) => [x, x])), class {});
  assert.equal(run('/tools/?tool=typing'), true);
  assert.equal(run('/music/'), true);
  assert.equal(run('/projects/index.html'), true);
  assert.equal(run('https://other.example/music/'), false);
  assert.deepEqual(visits, ['/tools/?tool=typing', '/music/', '/projects/']);
});

test('Public hub does not expose wallpaper or accent editors', () => {
  for (const id of [
    'wallpaperChoice',
    'customWallpaper',
    'wallOpacity',
    'accentChoice',
    'homeRose'
  ])
    assert.ok(!html.includes('id="' + id + '"'), id);
});
test('Weather uses reference snowflakes and separate rain with click-through layering', () => {
  assert.ok(html.includes('data-weather="snow"'));
  assert.match(html, /href="\/weather\.css(?:\?v=\d+)?"/);
  assert.match(weather, /\.ngp-weather\s*\{[^}]*z-index:\s*55/);
  assert.match(weather, /\.ngp-weather\s*\{[^}]*pointer-events:\s*none/);
  assert.match(html, /<div class="ngp-weather" aria-hidden="true"><\/div>/);
  assert.doesNotMatch(html, /class="(?:snowfall|drop)"/);
  assert.ok(weather.includes('color:#e8d5de'));
  assert.ok(weather.includes('@keyframes ngp-rain-splash'));
  assert.ok(!html.includes('class="hub-weather'));
});

test('Selected weather animates independently of general reduced motion', () => {
  assert.match(
    weather,
    /html\[data-weather=snow\] \.ngp-weather \.snowfall\{animation:ngp-fall[^}]*!important/
  );
  assert.match(
    weather,
    /html\[data-weather=rain\] \.ngp-weather \.drop > \.rain-streak\{animation:ngp-rain-fall[^}]*!important/
  );
  assert.match(weather, /animation-play-state:paused!important/);
  assert.ok(!weather.includes('html[data-motion=off] .ngp-weather .snowfall'));
  assert.ok(html.includes('Reduce other animations'));
});

test('Mouse-reactive weather has real rain streaks and an independent interaction script', async () => {
  const renderer = await readFile(
    new URL('../public/weather-interaction.js', import.meta.url),
    'utf8'
  );
  assert.match(renderer, /fallbackField\('rain',\s*120\)/);
  assert.match(renderer, /streak.className = 'rain-streak'/);
  assert.match(html, /\/weather-interaction\.js\?v=\d+/);
  assert.match(weather, /\.ngp-weather \.drop > \.rain-streak\{display:block/);
  assert.ok(weather.includes('will-change:transform,translate'));
});

test('Rain streak angle follows directional wind', () => {
  assert.ok(weather.includes('rotate(var(--wind-angle,0deg))'));
  assert.ok(html.includes('Move your mouse to change the wind'));
});

test('Canvas weather preserves the CSS fallback', () => {
  assert.ok(weather.includes('data-canvas-weather=true'));
  assert.match(html, /class="ngp-weather"/);
  assert.ok(html.includes('data-weather="snow"'));
});

test('Home has quick links and an always visible seek bar', () => {
  assert.ok(html.includes('id="homeSearch"'));
  assert.ok(html.includes('id="homeCopyServer"'));
  assert.ok(html.indexOf('class="home-seek"') < html.indexOf('id="profilePlayerDetails"'));
  assert.equal([...html.matchAll(/<audio\b/g)].length, 1);
});

test('Server command buttons copy literal commands', async () => {
  const code = await readFile(new URL('../public/site.js', import.meta.url), 'utf8');
  for (const command of ['/spawn', '/games', '/oneblock', '/shop', '/ah', '/helpop']) {
    assert.ok(html.includes('data-command-copy="' + command + '"'));
  }
  assert.ok(code.includes('copy(button.dataset.commandCopy)'));
});

test('Homepage uses one More control and starts with the extra links hidden', () => {
  assert.match(
    html,
    /<button[^>]*id="profileMore"[^>]*aria-expanded="false"[^>]*aria-controls="profileDrawer"/
  );
  assert.match(html, /<div class="profile-drawer" id="profileDrawer" hidden>/);
  assert.doesNotMatch(html, /<summary>more<\/summary>/i);
});
