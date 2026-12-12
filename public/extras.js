(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const read = (k, d) => {
    try {
      return JSON.parse(localStorage.getItem(k)) ?? d;
    } catch {
      return d;
    }
  };
  const store = (k, v) => {
    try {
      localStorage.setItem(k, JSON.stringify(v));
      return true;
    } catch {
      return false;
    }
  };
  const html = document.documentElement;
  const dialog = $('prefsDialog');
  const appearance = $('appearance');
  const palettes = ['graphite', 'light'];
  html.dataset.homeRose = 'on';
  function applyAppearance(value) {
    const p = palettes.includes(value) ? value : 'graphite';
    html.dataset.palette = p;
    html.dataset.theme = p === 'light' ? 'light' : 'dark';
    appearance.value = p;
    store('ngp-theme', html.dataset.theme);
    store('ngp-palette', p);
  }
  applyAppearance(read('ngp-palette', html.dataset.theme === 'light' ? 'light' : 'graphite'));
  $('theme').onclick = () => {
    applyAppearance(html.dataset.theme === 'light' ? read('ngp-last-dark', 'graphite') : 'light');
    updateTyping();
  };
  appearance.onchange = () => {
    if (appearance.value !== 'light') store('ngp-last-dark', appearance.value);
    applyAppearance(appearance.value);
    updateTyping();
  };
  // Old saved settings still exist. Don't reset everyone's weather just because a key changed.
  const initialWeather = read('ngp-weather-v5', 'snow');
  $('profileSnow').value = ['snow', 'rain', 'off'].includes(initialWeather)
    ? initialWeather
    : 'snow';
  $('profileSnowDensity').value =
    read('ngp-profile-snow-density', 'low') === 'high' ? 'high' : 'low';
  $('profileShowPlace').checked = read('ngp-profile-place', true) !== false;
  $('profileAnimate').checked = read('ngp-profile-animate', true) !== false;
  const typingImage = $('profileTyping'),
    typingFallback = $('profileTypingFallback');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let typingReady = false;
  function updateTyping() {
    const enabled =
      $('profileAnimate').checked &&
      !$('reduceFx').checked &&
      !reduced.matches &&
      document.body.dataset.page === 'home';
    if (enabled) {
      const light = html.dataset.theme === 'light';
      const url =
        'https://ngp-typing-svg.nicholasgameproductions.workers.dev/api?lines=dev+%26+gamer%3Bcreating+NGP+Client%3Brunning+NicholasSMP&width=460&height=30&size=19&font=monospace&color=' +
        (light ? '79546A' : 'DCB6C9') +
        '&center=true&vCenter=true&duration=3200&pause=900&repeat=true';
      if (typingImage.getAttribute('src') !== url) {
        typingReady = false;
        typingImage.src = url;
      }
    } else {
      typingReady = false;
      typingImage.removeAttribute('src');
    }
    typingImage.hidden = !enabled || !typingReady;
    typingFallback.hidden = enabled && typingReady;
  }
  typingImage.onload = () => {
    typingReady = true;
    updateTyping();
  };
  typingImage.onerror = () => {
    typingReady = false;
    typingImage.hidden = true;
    typingFallback.hidden = false;
  };
  function profilePrefs() {
    html.dataset.weather = ['snow', 'rain', 'off'].includes($('profileSnow').value)
      ? $('profileSnow').value
      : 'snow';
    html.dataset.snowDensity = $('profileSnowDensity').value === 'high' ? 'high' : 'low';
    document.querySelector('.profile-location').hidden = !$('profileShowPlace').checked;
    html.dataset.weatherReady = 'true';
    store('ngp-weather-v5', html.dataset.weather);
    store('ngp-profile-snow-density', html.dataset.snowDensity);
    store('ngp-profile-place', $('profileShowPlace').checked);
    store('ngp-profile-animate', $('profileAnimate').checked);
    updateTyping();
  }
  for (const id of ['profileSnow', 'profileSnowDensity', 'profileShowPlace', 'profileAnimate'])
    $(id).onchange = profilePrefs;
  const weatherButton = $('weatherCycle');
  if (weatherButton) {
    function weatherLabel() {
      const mode = $('profileSnow').value;
      weatherButton.dataset.mode = mode;
      weatherButton.title = 'Weather: ' + mode + ' (click to change)';
      weatherButton.setAttribute('aria-label', weatherButton.title);
      $('weatherPreferenceNote').textContent =
        mode === 'off'
          ? 'Weather is off.'
          : html.dataset.weatherRenderer === 'css'
            ? 'Weather is on (basic effects).'
            : 'Move your mouse to change the wind.';
    }
    weatherButton.addEventListener('click', () => {
      const modes = ['snow', 'rain', 'off'];
      const select = $('profileSnow');
      select.value = modes[(modes.indexOf(select.value) + 1) % modes.length];
      select.dispatchEvent(new Event('change'));
      weatherLabel();
    });
    $('profileSnow').addEventListener('change', weatherLabel);
    new MutationObserver(weatherLabel).observe(html, {
      attributes: true,
      attributeFilter: ['data-weather-renderer', 'data-weather-state']
    });
    $('resetPrefs').addEventListener('click', () => queueMicrotask(weatherLabel));
    weatherLabel();
  }

  $('profilePrefs').onclick = () => dialog.showModal();
  $('profileAvatarCopy').onclick = () => copy(location.origin + '/nicholasgp-avatar.png');
  $('profileReplay').onclick = () => {
    const a = $('musicAudio');
    try {
      a.currentTime = 0;
    } catch {}
    if (a.paused) $('homePlay').click();
  };
  $('profileShareTrack').onclick = () => $('shareTrack').click();
  $('profileRepeat').onclick = () => $('repeatMusic').click();
  const drawer = $('profileDrawer');
  const more = $('profileMore');
  more.onclick = () => {
    drawer.hidden = !drawer.hidden;
    more.setAttribute('aria-expanded', String(!drawer.hidden));
    more.textContent = drawer.hidden ? 'more' : 'less';
    if (!drawer.hidden) drawer.scrollIntoView({ block: 'nearest', behavior: 'auto' });
  };
  $('profileExpand').onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (document.documentElement.requestFullscreen)
        await document.documentElement.requestFullscreen();
      else toast('Fullscreen unavailable.');
    } catch {
      toast('Fullscreen unavailable.');
    }
  };
  window.addEventListener('ngp:route', updateTyping);
  reduced.addEventListener?.('change', updateTyping);

  $('reduceFx').checked = read('ngp-reduce-effects', false) === true;
  $('startMusic').checked = read('ngp-autoplay', true) !== false;
  $('showClock').checked = read('ngp-show-clock', true) !== false;
  function motion() {
    html.dataset.motion = $('reduceFx').checked ? 'off' : 'on';
    store('ngp-reduce-effects', $('reduceFx').checked);
    updateTyping();
  }
  function clock() {
    const d = new Date();
    $('localClock').textContent = $('showClock').checked
      ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : '';
  }
  motion();
  profilePrefs();
  clock();
  setInterval(clock, 15000);
  $('reduceFx').onchange = motion;
  $('showClock').onchange = () => {
    store('ngp-show-clock', $('showClock').checked);
    clock();
  };
  $('startMusic').onchange = () => {
    store('ngp-autoplay', $('startMusic').checked);
    try {
      sessionStorage.removeItem('ngp-sound-mode');
    } catch {}
  };
  $('resetPrefs').onclick = () => {
    applyAppearance('graphite');
    $('profileSnow').value = 'snow';
    $('profileSnowDensity').value = 'low';
    $('profileShowPlace').checked = true;
    $('profileAnimate').checked = true;
    profilePrefs();
    $('reduceFx').checked = false;
    $('showClock').checked = true;
    $('startMusic').checked = true;
    motion();
    clock();
    store('ngp-show-clock', true);
    store('ngp-autoplay', true);
    try {
      sessionStorage.removeItem('ngp-sound-mode');
    } catch {}
  };
  $('openPrefs').onclick = () => dialog.showModal();
  $('closePrefs').onclick = () => dialog.close();
  $('shareHome').onclick = async () => {
    const url = location.origin + '/';
    try {
      if (navigator.share) {
        await navigator.share({ title: 'nicholasgp / NGP', url });
        return;
      }
    } catch (e) {
      if (e?.name === 'AbortError') return;
    }
    copy(url);
  };
  const lab = $('labText');
  function stats() {
    const s = lab.value;
    $('labStats').textContent =
      Array.from(s).length +
      ' characters · ' +
      (s.trim() ? s.trim().split(/\s+/u).length : 0) +
      ' words · ' +
      (s ? s.split(/\r?\n/).length : 0) +
      ' lines';
  }
  lab.oninput = stats;
  stats();
  for (const b of document.querySelectorAll('[data-transform]'))
    b.onclick = () => {
      let s = lab.value;
      const t = b.dataset.transform;
      if (t === 'upper') s = s.toUpperCase();
      if (t === 'lower') s = s.toLowerCase();
      if (t === 'trim')
        s = s
          .split(/\r?\n/)
          .map((x) => x.trim())
          .join('\n');
      if (t === 'unique') s = [...new Set(s.split(/\r?\n/))].join('\n');
      if (t === 'sort')
        s = s
          .split(/\r?\n/)
          .sort((a, b) => a.localeCompare(b))
          .join('\n');
      lab.value = s;
      stats();
    };
  $('genPassword').onclick = () => {
    try {
      const n = Math.max(16, Math.min(128, Math.trunc(Number($('passLength').value) || 24)));
      $('passLength').value = n;
      const alphabet =
        'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789' +
        ($('passSymbols').checked ? '!@#$%^&*_-+=?' : '');
      let s = '';
      const limit = 256 - (256 % alphabet.length);
      while (s.length < n) {
        for (const b of crypto.getRandomValues(new Uint8Array(128))) {
          if (b < limit && s.length < n) s += alphabet[b % alphabet.length];
        }
      }
      $('passOutput').value = s;
      $('passNote').textContent = 'Generated on this device. Not saved.';
    } catch {
      $('passNote').textContent = 'Secure randomness unavailable.';
    }
  };
  const colors = [
    '#000000',
    '#0000aa',
    '#00aa00',
    '#00aaaa',
    '#aa0000',
    '#aa00aa',
    '#ffaa00',
    '#aaaaaa',
    '#555555',
    '#5555ff',
    '#55ff55',
    '#55ffff',
    '#ff5555',
    '#ff55ff',
    '#ffff55',
    '#ffffff'
  ];
  const codes = '0123456789abcdef';
  const mc = $('mcText');
  function preview() {
    const out = $('mcPreview');
    out.replaceChildren();
    let state = { color: '#ffffff', bold: false, italic: false, under: false, strike: false };
    const chunks = mc.value.split(/([&§][0-9a-fk-or])/gi);
    for (const part of chunks) {
      if (/^[&§][0-9a-fk-or]$/i.test(part)) {
        const c = part[1].toLowerCase();
        if (codes.includes(c))
          state = {
            color: colors[codes.indexOf(c)],
            bold: false,
            italic: false,
            under: false,
            strike: false
          };
        else if (c === 'r')
          state = { color: '#ffffff', bold: false, italic: false, under: false, strike: false };
        else if (c === 'l') state.bold = true;
        else if (c === 'o') state.italic = true;
        else if (c === 'n') state.under = true;
        else if (c === 'm') state.strike = true;
        continue;
      }
      const span = document.createElement('span');
      span.textContent = part;
      span.style.color = state.color;
      span.style.fontWeight = state.bold ? 'bold' : 'normal';
      span.style.fontStyle = state.italic ? 'italic' : 'normal';
      span.style.textDecoration =
        [state.under ? 'underline' : '', state.strike ? 'line-through' : '']
          .filter(Boolean)
          .join(' ') || 'none';
      out.append(span);
    }
  }
  for (let i = 0; i < colors.length; i++) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = '&' + codes[i];
    b.style.background = colors[i];
    b.style.color = [6, 7, 10, 11, 14, 15].includes(i) ? '#111' : '#fff';
    b.setAttribute('aria-label', 'Insert color ' + codes[i]);
    b.onclick = () => {
      mc.setRangeText('&' + codes[i], mc.selectionStart, mc.selectionEnd, 'end');
      preview();
      mc.focus();
    };
    $('mcSwatches').append(b);
  }
  mc.oninput = preview;
  preview();
  $('mcSection').onclick = () => copy(mc.value.replace(/&([0-9a-fk-or])/gi, '§$1'));
  $('mcAmp').onclick = () => copy(mc.value.replace(/§([0-9a-fk-or])/gi, '&$1'));
  $('mcPlain').onclick = () => copy(mc.value.replace(/[&§][0-9a-fk-or]/gi, ''));
  function samples() {
    const a = read('ngp-status-history', []);
    return Array.isArray(a)
      ? a
          .filter((x) => x && Number.isFinite(x.time) && typeof x.online === 'boolean')
          .sort((a, b) => a.time - b.time)
          .slice(-30)
      : [];
  }
  function draw() {
    const s = samples(),
      svg = $('statusTrend'),
      ns = 'http://www.w3.org/2000/svg';
    svg.replaceChildren();
    const valid = s.filter((x) => x.online && Number.isFinite(x.players) && x.players >= 0);
    $('trendPeak').textContent = valid.length
      ? 'Peak ' + Math.max(...valid.map((x) => x.players))
      : '—';
    $('trendNote').textContent = s.length
      ? s.length + ' recorded checks on this browser. Not global uptime.'
      : 'Collecting status checks…';
    if (!s.length) return;
    const max = Math.max(1, ...valid.map((x) => x.players));
    const x = (i) => 12 + (s.length === 1 ? 148 : (i * 296) / (s.length - 1));
    const y = (v) => 82 - (66 * v) / max;
    function node(tag, attrs) {
      const n = document.createElementNS(ns, tag);
      for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
      svg.append(n);
      return n;
    }
    for (const yy of [16, 49, 82])
      node('line', { x1: 12, x2: 308, y1: yy, y2: yy, stroke: 'currentColor', opacity: 0.16 });
    let prev = null;
    s.forEach((v, i) => {
      if (!v.online || !Number.isFinite(v.players) || v.players < 0) {
        prev = null;
        node('circle', { cx: x(i), cy: 88, r: 2, fill: '#b97878' });
        return;
      }
      const p = [x(i), y(v.players)];
      if (prev)
        node('line', {
          x1: prev[0],
          y1: prev[1],
          x2: p[0],
          y2: p[1],
          stroke: 'currentColor',
          'stroke-width': 2
        });
      node('circle', { cx: p[0], cy: p[1], r: 2.5, fill: 'currentColor' });
      prev = p;
    });
  }
  draw();
  window.addEventListener('ngp:status-history', draw);
  $('exportHistory').onclick = () => {
    const csv = [
      'timestamp,online,players',
      ...samples().map(
        (x) =>
          new Date(x.time).toISOString() +
          ',' +
          x.online +
          ',' +
          (Number.isFinite(x.players) ? x.players : '')
      )
    ].join('\n');
    const u = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = u;
    a.download = 'nicholassmp-checks.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(u), 1000);
  };
})();

(function () {
  const $ = (id) => document.getElementById(id);
  $('sharePage').onclick = async () => {
    const url = location.origin + location.pathname + location.search;
    try {
      if (navigator.share) {
        await navigator.share({ title: document.title, url });
        return;
      }
    } catch (e) {
      if (e?.name === 'AbortError') return;
    }
    copy(url);
  };
  $('copyPublicLink').onclick = () => copy(location.origin + '/');
  const sync = () => {
    const state = $('heroState').textContent,
      count = $('heroCount').textContent;
    $('profileLiveDot').className = $('heroDot').className;
    $('profileLiveLabel').textContent = 'SMP · ' + state + (count ? ' · ' + count : '');
  };
  const watch = new MutationObserver(sync);
  for (const id of ['heroDot', 'heroState', 'heroCount'])
    watch.observe($(id), { attributes: true, childList: true, subtree: true, characterData: true });
  sync();
})();
