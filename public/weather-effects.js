(function () {
  'use strict';
  const root = document.documentElement;
  const layer = document.querySelector('.ngp-weather');
  if (!layer) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const modes = ['snow', 'rain', 'off'];
  const read = (key, fallback) => {
    try {
      return JSON.parse(localStorage.getItem(key)) ?? fallback;
    } catch {
      return fallback;
    }
  };
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const select = document.getElementById('profileSnow');
  let frame = 0,
    last = 0,
    wind = 0,
    target = 0,
    kick = 0,
    px = null,
    beat = 0,
    testUntil = 0;
  let current = '',
    active = [];

  function field(kind, count) {
    let node = layer.querySelector('.' + kind + 'field');
    if (node && node.children.length) return node;
    if (!node) {
      node = document.createElement('div');
      node.className = kind + 'field';
      layer.append(node);
    }
    for (let i = 0; i < count; i++) {
      const part = document.createElement('span'),
        rain = kind === 'rain';
      const duration = rain ? 0.75 + (i % 8) * 0.12 : 13 + (i % 10);
      part.className = rain ? 'drop' : 'snowfall';
      const vars = {
        x: ((i * 37.31) % 100) + '%',
        size: rain ? 0.8 + (i % 3) * 0.3 + 'px' : 13 + (i % 7) + 'px',
        opacity: rain ? 0.5 : 0.82,
        duration: duration + 's',
        delay: -((i * 1.73) % duration) + 's',
        drift: (i % 2 ? -18 : 22) + 'px',
        length: 24 + (i % 36) + 'px'
      };
      for (const [key, value] of Object.entries(vars)) part.style.setProperty('--' + key, value);
      if (rain) {
        const streak = document.createElement('span');
        streak.className = 'rain-streak';
        part.append(streak);
      } else part.textContent = '❅';
      node.append(part);
    }
    return node;
  }
  const fields = { snow: field('snow', 24), rain: field('rain', 100) };
  // the snow shouldn't need a canvas or a song to exist
  layer.removeAttribute('data-canvas-weather');
  if (select) {
    const saved = read('ngp-weather-v5', 'snow');
    select.value = modes.includes(saved) ? saved : 'snow';
    root.dataset.weather = select.value;
  }
  try {
    root.dataset.weatherMotion =
      localStorage.getItem('ngp-weather-motion') === 'on' ? 'on' : 'system';
  } catch {
    root.dataset.weatherMotion = 'system';
  }
  function allowed() {
    return (
      ['snow', 'rain'].includes(root.dataset.weather) &&
      (!reduced.matches || root.dataset.weatherMotion === 'on') &&
      !document.hidden &&
      !(document.body.dataset.page === 'play' && document.body.dataset.gameActive === 'true')
    );
  }
  function stop() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    last = 0;
  }
  function sync() {
    const mode = root.dataset.weather;
    const paused = reduced.matches && root.dataset.weatherMotion !== 'on';
    root.dataset.weatherState =
      mode === 'off' ? 'off' : paused ? 'reduced' : allowed() ? 'on' : 'paused';
    root.dataset.weatherRenderer = allowed() ? 'css' : 'off';
    layer.dataset.paused = String(!allowed());
    if (current !== mode) {
      current = mode;
      active = fields[mode] ? [...fields[mode].children] : [];
    }
    if (!allowed()) {
      stop();
      return;
    }
    if (!frame) frame = requestAnimationFrame(tick);
  }
  function tick(now) {
    frame = 0;
    if (!allowed()) {
      sync();
      return;
    }
    const dt = last ? Math.min(80, now - last) : 16.7;
    last = now;
    wind += (target - wind) * (1 - Math.exp(-dt / 220));
    kick *= Math.exp(-dt / 260);
    let signal = 0;
    if (now < testUntil) signal = Math.sin((testUntil - now) * 0.012) ** 8;
    else if (root.dataset.reactiveWeather === 'true') {
      try {
        signal = Number(window.ngpSiteMusic?.bass?.()) || 0;
      } catch {}
    }
    beat += (clamp(Number.isFinite(signal) ? signal : 0, 0, 1) - beat) * (1 - Math.exp(-dt / 100));
    const rain = current === 'rain';
    const drift = wind * 34 + kick * 26;
    fields[current].style.setProperty('--weather-wind', drift.toFixed(1) + 'px');
    fields[current].style.setProperty('--weather-tilt', (wind * 12 + kick * 8).toFixed(1) + 'deg');
    fields[current].style.setProperty('--weather-brightness', (1 + beat * 0.6).toFixed(2));
    // CSS handles falling; JS only adds wind and music
    const speed = 1 + beat * (rain ? 0.65 : 2);
    for (const part of active) {
      if (!rain)
        part.style.translate =
          (
            drift *
            (0.65 + Number(part.style.getPropertyValue('--x').replace('%', '')) / 160)
          ).toFixed(1) + 'px 0';
      if (typeof part.getAnimations === 'function') {
        try {
          for (const animation of part.getAnimations({ subtree: rain }))
            if (Math.abs(animation.playbackRate - speed) > 0.08)
              animation.updatePlaybackRate(speed);
        } catch {}
      }
    }
    frame = requestAnimationFrame(tick);
  }
  window.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType === 'touch' || !allowed()) return;
      target = clamp((e.clientX / Math.max(1, innerWidth)) * 2 - 1, -1, 1);
      if (px !== null) kick = clamp((e.clientX - px) / 40, -1, 1);
      px = e.clientX;
    },
    { passive: true }
  );
  window.addEventListener('blur', () => {
    px = null;
    target = kick = 0;
  });
  document.addEventListener(
    'pointerout',
    (e) => {
      if (!e.relatedTarget) {
        px = null;
        target = kick = 0;
      }
    },
    { passive: true }
  );
  window.addEventListener('ngp:weather-test', () => {
    testUntil = performance.now() + 2600;
    sync();
  });
  window.addEventListener('ngp:weather-reset', sync);
  window.addEventListener('pageshow', sync);
  document.addEventListener('visibilitychange', sync);
  if (reduced.addEventListener) reduced.addEventListener('change', sync);
  else reduced.addListener(sync);
  new MutationObserver(sync).observe(root, {
    attributes: true,
    attributeFilter: ['data-weather', 'data-weather-motion', 'data-snow-density']
  });
  new MutationObserver(sync).observe(document.body, {
    attributes: true,
    attributeFilter: ['data-page', 'data-game-active']
  });
  sync();
})();
