/* game launcher, the actual client is over in the other repo */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const origin = 'https://nicholasgameproductions-rgb.github.io';
  const base = origin + '/ngpclientfr/files/';
  const frame = $('clientFrame'),
    viewport = $('gameViewport'),
    status = $('gameState');
  let active = false,
    token = '',
    edition = '',
    slowTimer = 0,
    received = false;
  function supported() {
    try {
      return (
        typeof WebAssembly !== 'undefined' &&
        WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 3, 1, 95, 0]))
      );
    } catch {
      return false;
    }
  }
  function selected() {
    return $('gameJs').checked ? 'js' : 'wasm';
  }
  function urlFor(mode, embedded, session = '') {
    const u = new URL(base + (mode === 'js' ? '1_1UT13/JS/' : '1_1UT12/WASM/'));
    u.searchParams.set('build', 'r20-world-height');
    if (!$('gameJava').checked) u.searchParams.set('java', '0');
    if (embedded) {
      u.searchParams.set('embed', '1');
      u.searchParams.set('hubSession', session);
    }
    return u.href;
  }
  function state(text, kind = 'idle') {
    status.textContent = text;
    status.dataset.state = kind;
  }
  function showLinks() {
    const mode = selected();
    $('gameFallback').href = urlFor(mode, false);
    $('gameLaunch').textContent = 'Launch ' + (mode === 'wasm' ? 'WASM' : 'JavaScript');
  }
  function clearSlow() {
    clearTimeout(slowTimer);
    slowTimer = 0;
  }
  function slow() {
    clearSlow();
    slowTimer = setTimeout(() => {
      if (active)
        state(
          received
            ? 'The client is still loading. If it stalls, open the standalone version.'
            : 'Waiting for the client. If the frame stays blank, use New tab.',
          'loading'
        );
    }, 35000);
  }
  function launch() {
    if (active) return;
    edition = selected();
    token =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
    active = true;
    received = false;
    document.body.dataset.gameActive = 'true';
    window.ngpSiteMusic?.suspendForGame();
    $('gameStart').hidden = true;
    viewport.hidden = false;
    $('gameTools').hidden = false;
    $('gameReturn').hidden = false;
    $('gameTitle').textContent = edition === 'wasm' ? 'NGP Client / WASM' : 'NGP Client / JS';
    $('gameExternal').href = urlFor(edition, false);
    state('Starting client… Downloading game assets may take a moment.', 'loading');
    frame.src = urlFor(edition, true, token);
    slow();
  }
  function close() {
    if (!active) return;
    if (!window.confirm('Close the game? Save and quit your world in Minecraft first.')) return;
    if (document.fullscreenElement === viewport) document.exitFullscreen?.().catch(() => {});
    active = false;
    received = false;
    token = '';
    clearSlow();
    frame.src = 'about:blank';
    document.body.dataset.gameActive = 'false';
    viewport.hidden = true;
    $('gameTools').hidden = true;
    $('gameReturn').hidden = true;
    $('gameStart').hidden = false;
    $('gameTitle').textContent = 'Play in browser';
    state('');
    window.ngpSiteMusic?.gameClosed();
    $('gameLaunch').focus();
  }
  function message(event) {
    if (!active || event.origin !== origin || event.source !== frame.contentWindow) return;
    const data = event.data;
    if (!data || data.type !== 'ngp-client-status' || data.token !== token) return;
    if (!['loading', 'ready', 'error'].includes(data.state)) return;
    received = true;
    const detail = typeof data.detail === 'string' ? data.detail.slice(0, 200) : '';
    if (data.state === 'ready') {
      clearSlow();
      state('Game canvas ready. Click inside to play.', 'ready');
    } else if (data.state === 'error') {
      clearSlow();
      state(
        (detail || 'Unable to start.') + ' Try the standalone version or switch editions.',
        'error'
      );
    } else {
      state(detail || 'Starting client…', 'loading');
      slow();
    }
  }
  window.addEventListener('message', message);
  frame.addEventListener('load', () => {
    if (active && !received) state('Client document loaded; waiting for game startup…', 'loading');
  });
  $('gameLaunch').onclick = launch;
  $('gameStop').onclick = close;
  $('gameFocus').onclick = () => {
    try {
      frame.focus();
      frame.contentWindow.focus();
    } catch {
      frame.focus();
    }
  };
  $('gameFullscreen').onclick = async () => {
    try {
      if (document.fullscreenElement === viewport) {
        await document.exitFullscreen();
        return;
      }
      if (viewport.requestFullscreen) await viewport.requestFullscreen();
      else
        state(
          'Fullscreen unavailable here. Use the game’s fullscreen control or New tab.',
          'error'
        );
    } catch {
      state('Fullscreen was blocked by the browser. Try New tab.', 'error');
    }
  };
  document.addEventListener('fullscreenchange', () => {
    $('gameFullscreen').textContent =
      document.fullscreenElement === viewport ? 'Exit fullscreen' : 'Fullscreen';
  });
  for (const id of ['gameWasm', 'gameJs', 'gameJava']) $(id).addEventListener('change', showLinks);
  window.addEventListener('beforeunload', (e) => {
    if (active) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
  if (!supported()) {
    $('gameJs').checked = true;
    $('gameWasm').checked = false;
  }
  showLinks();
})();
