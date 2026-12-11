(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const audio = $('musicAudio');
  const idle = $('idleMode');
  const reactive = $('reactiveWeather');
  const glass = $('glassWeather');
  const share = $('shareListening');
  const publicName = $('listeningName');
  const showName = $('publishListeningName');
  try { publicName.value = localStorage.getItem('ngp-listening-name') || ''; showName.checked = localStorage.getItem('ngp-publish-name') === 'on'; } catch {}
  const titles = new Map((window.NGP_HUB_TRACKS || []).map(t => [t.id, t.title]));
  titles.set('intro-wiv', 'i love u. - slowed + reverb - wiv');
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
    [glass, 'ngp-glass-weather'],
    [share, 'ngp-share-listening']
  ];
  for (const [input, key] of prefs) input.checked = read(key);

  const meter = $('weatherSignal');
  const signalLabel = $('weatherSignalLabel');
  function showSignal() {
    if (!$('prefsDialog').open) return;
    const enabled = root.dataset.reactiveWeather === 'true';
    const playing = !audio.paused && !audio.muted && audio.volume > 0;
    const ready = window.ngpSiteMusic?.reactiveReady?.();
    const signal = enabled && playing && ready && root.dataset.weather !== 'off'
      ? window.ngpSiteMusic.bass() : 0;
    meter.value = Math.max(0,Math.min(1,signal));
    signalLabel.textContent = !reactive.checked ? 'Off' : !enabled ? 'System reduced motion is on' :
      root.dataset.weather === 'off' ? 'Choose snow or rain' : !playing ? 'Play music to test' :
      !ready ? 'Click reconnect audio' : !window.ngpSiteMusic?.reactiveSignal?.() ? 'No audio signal detected' : 'Receiving live audio';
  }
  setInterval(showSignal, 100);
  $('prefsDialog').addEventListener('toggle', showSignal);
  $('weatherReconnect').addEventListener('click', () => window.ngpSiteMusic?.resumeAnalyser?.());
  $('weatherTest').addEventListener('click', () => {
    if(reduced.matches&&root.dataset.weatherMotion!=='on'){signalLabel.textContent='Choose Always animate weather first';return;}
    if(root.dataset.weather==='off') {
      $('profileSnow').value='rain';
      $('profileSnow').dispatchEvent(new Event('change'));
    }
    $('prefsDialog').close();
    window.dispatchEvent(new Event('ngp:weather-reset'));
    window.dispatchEvent(new Event('ngp:weather-test'));
  });

  function syncWeather() {
    root.dataset.glass = glass.checked ? 'on' : 'off';
    // music weather is its own thing don't combine these again
    root.dataset.reactiveWeather = String(reactive.checked && (!reduced.matches||root.dataset.weatherMotion==='on'));
  }

  // don't go idle while bro is literally typing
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
  $('weatherMotion').addEventListener('change',syncWeather);

  // random page id. nobody needs your local filenames or listening history
  const id = globalThis.crypto?.randomUUID?.();
  let sending = false, pending = false, lastSent = null;
  function renderSongs(data) {
    const valid = Array.isArray(data?.songs);
    for (const id of ['homeListeningRows', 'musicListeningRows']) {
      const list = $(id);
      list.replaceChildren();
      if (!valid || !data.songs.length) {
        const empty = document.createElement('p');
        empty.className = 'fine';
        empty.textContent = valid ? 'Nobody is listening right now.' : 'Live activity unavailable.';
        list.append(empty);
        continue;
      }
      for (const song of data.songs.slice(0, id === 'homeListeningRows' ? 5 : 40)) {
        if (!titles.has(song.track) || !Number.isInteger(song.count) || song.count < 1) continue;
        const row = document.createElement('div');
        row.className = 'listening-row';
        const title = document.createElement('a');
        title.href = '/music/?track=' + encodeURIComponent(song.track);
        title.textContent = titles.get(song.track);
        const people = document.createElement('small');
        const names = Array.isArray(song.names) ? song.names.filter(n => typeof n === 'string').slice(0, song.count) : [];
        const anonymous = Math.max(0, song.count - names.length);
        people.textContent = [...names, ...(anonymous ? [anonymous + ' anonymous'] : [])].join(', ') + ' · ' + song.count + ' listening';
        row.append(title, people);
        list.append(row);
      }
    }
  }

  function render(data) {
    renderSongs(data);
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
    const name = track && showName.checked ? publicName.value.trim().slice(0, 24) : '';
    const payload = track || lastSent ? { id, track, name } : { view: true };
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
  showName.addEventListener('change', () => { save('ngp-publish-name', showName.checked); soon(); });
  publicName.addEventListener('change', () => {
    try { localStorage.setItem('ngp-listening-name', publicName.value.trim()); } catch {}
    soon();
  });
  $('resetPrefs').addEventListener('click', () => {
    showName.checked = false;
    publicName.value = '';
    save('ngp-publish-name', false);
    try { localStorage.removeItem('ngp-listening-name'); } catch {}
    for (const [input, key] of prefs) { input.checked = true; save(key, true); }
    syncWeather();
    wake();
    soon();
  });
  syncWeather();
  wake();
  heartbeat();
})();
