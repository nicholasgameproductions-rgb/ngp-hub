(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const audio = $('musicAudio');
  const idle = $('idleMode');
  const reactive = $('reactiveWeather');
  const share = $('shareListening');
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const read = key => {
    try { return localStorage.getItem(key) !== 'off'; } catch { return true; }
  };
  const save = (key, checked) => {
    try { localStorage.setItem(key, checked ? 'on' : 'off'); } catch {}
  };
  const prefs = [
    [idle, 'ngp-idle'],
    [reactive, 'ngp-reactive-weather'],
    [share, 'ngp-share-listening']
  ];
  for (const [input, key] of prefs) input.checked = read(key);

  function syncWeather() {
    root.dataset.reactiveWeather = String(reactive.checked && !reduced.matches && !$('reduceFx').checked);
  }

  // Idle only on the profile, never in a form, game or dialog.
  let timer;
  function wake() {
    delete document.body.dataset.idle;
    clearTimeout(timer);
    if (!idle.checked || reduced.matches || $('reduceFx').checked || document.hidden ||
        document.body.dataset.page !== 'home' || audio.paused) return;
    timer = setTimeout(() => {
      if (document.hidden || audio.paused || document.body.dataset.page !== 'home' ||
          document.querySelector('dialog[open]') || !$('enterScreen').hidden ||
          document.activeElement?.matches('input, textarea, select, [contenteditable]')) {
        wake();
        return;
      }
      document.body.dataset.idle = 'true';
    }, 60000);
  }

  for (const event of ['pointermove', 'pointerdown', 'keydown', 'touchstart', 'wheel', 'focusin']) {
    document.addEventListener(event, wake, { passive: true, capture: true });
  }
  $('idleExit').addEventListener('click', wake);
  window.addEventListener('ngp:route', wake);
  document.addEventListener('visibilitychange', wake);
  for (const event of ['play', 'pause', 'ended']) audio.addEventListener(event, wake);
  reduced.addEventListener?.('change', () => { wake(); syncWeather(); });
  $('reduceFx').addEventListener('change', () => { wake(); syncWeather(); });

  // A fresh random ID per document; never send local file names or history.
  const id = globalThis.crypto?.randomUUID?.();
  let sending = false, pending = false, lastSent = null;
  function render(data) {
    const valid = Number.isInteger(data?.total) && data.total >= 0;
    const total = valid ? data.total : 0;
    const same = valid && Number.isInteger(data.same) ? data.same : 0;
    const current = window.ngpSiteMusic?.listeningTrack?.();
    const label = valid ? total + ' listening' : 'listeners unavailable';
    $('homeListenerCount').textContent = label;
    $('musicListenerCount').textContent = valid && current && share.checked && same > 1
      ? label + ' · ' + same + ' on this song' : label;
  }

  async function heartbeat() {
    if (sending) { pending = true; return; }
    if (!id || location.protocol !== 'https:') { render(null); return; }
    const track = share.checked ? window.ngpSiteMusic?.listeningTrack?.() || null : null;
    const payload = track || lastSent ? { id, track } : { view: true };
    sending = true;
    try {
      const response = await fetch('/api/listening', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload), cache: 'no-store',
        signal: AbortSignal.timeout(6000)
      });
      if (!response.ok) throw Error('Unavailable');
      const data = await response.json();
      lastSent = track;
      render(data);
    } catch { render(null); }
    finally {
      sending = false;
      if (pending) { pending = false; heartbeat(); }
    }
  }

  let update;
  function soon() {
    clearTimeout(update);
    update = setTimeout(heartbeat, 350);
  }
  for (const event of ['playing', 'pause', 'ended', 'volumechange', 'emptied', 'waiting']) {
    audio.addEventListener(event, soon);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) soon(); });
  window.addEventListener('pagehide', () => {
    if (id && lastSent) navigator.sendBeacon?.('/api/listening', new Blob([JSON.stringify({ id, track: null })], { type: 'application/json' }));
  });
  setInterval(heartbeat, 25000);

  for (const [input, key] of prefs) {
    input.addEventListener('change', () => {
      save(key, input.checked);
      syncWeather();
      wake();
      if (input === share) soon();
    });
  }
  $('resetPrefs').addEventListener('click', () => {
    for (const [input, key] of prefs) { input.checked = true; save(key, true); }
    syncWeather();
    wake();
    soon();
  });
  syncWeather();
  wake();
  heartbeat();
})();
