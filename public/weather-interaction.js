(() => {
  'use strict';

  const root = document.documentElement;
  const layer = document.querySelector('.ngp-weather');
  if (!layer) return;

  const canvas = document.createElement('canvas');
  canvas.className = 'weather-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return;
  layer.append(canvas);

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const random = (a, b) => a + Math.random() * (b - a);
  const lerp = (a, b, dt, time) => a + (b - a) * (1 - Math.exp(-dt / time));
  const snowLayers = [
    { weight: .49, radius: [0.65, 1.35], speed: [18, 38], alpha: [.32, .58], depth: .35 },
    { weight: .36, radius: [1.2, 2.4], speed: [34, 66], alpha: [.45, .8], depth: .68 },
    { weight: .15, radius: [2.5, 4.2], speed: [54, 100], alpha: [.22, .48], depth: 1 }
  ];
  const rainLayers = [
    { weight: .46, length: [22, 38], speed: [650, 940], width: .7, alpha: .27, depth: .4 },
    { weight: .37, length: [38, 65], speed: [1000, 1440], width: 1, alpha: .43, depth: .7 },
    { weight: .17, length: [65, 105], speed: [1500, 2050], width: 1.35, alpha: .56, depth: 1 }
  ];

  let width = 1, height = 1, ratio = 1, mode = '';
  let flakes = [], drops = [], wet = [], sprites = [], spriteKey = '';
  let frame = 0, last = 0, elapsed = 0, quality = 1, average = 16.7, tuneAt = 0;
  let wind = 0, pointer = null, pointerY = null, lastPointer = 0, gust = 0, scroll = 0;
  let lastY = window.scrollY || 0, lastWheel = -Infinity, bass = 0, testUntil = 0;
  let lastPaint = 0;

  function layerFor(index, planes) {
    const pick = (index * .61803398875) % 1;
    return pick < planes[0].weight ? 0 : pick < planes[0].weight + planes[1].weight ? 1 : 2;
  }

  function snowflake(index, anywhere = true) {
    const band = layerFor(index, snowLayers);
    const p = snowLayers[band];
    return {
      band, x: random(0, width), y: anywhere ? random(0, height) : -12,
      radius: random(...p.radius), speed: random(...p.speed),
      alpha: random(...p.alpha), phase: random(0, Math.PI * 2),
      sway: random(6, 24), angle: random(0, Math.PI * 2), spin: random(-.55, .55),
      variant: index % 6
    };
  }

  function raindrop(index, anywhere = true) {
    const band = layerFor(index, rainLayers);
    const p = rainLayers[band];
    const length = random(...p.length);
    return {
      band, x: random(-160, width + 160), y: anywhere ? random(-length, height + length) : -length - random(0, 140),
      length, speed: random(...p.speed), alpha: random(.72, 1.15),
      vx: 0, vy: 1
    };
  }

  function wrap(p, margin) {
    if (p.x < -margin) p.x += width + margin * 2;
    else if (p.x > width + margin) p.x -= width + margin * 2;
  }

  function active() {
    return !document.hidden && root.dataset.weather !== 'off' &&
      !(document.body.dataset.page === 'play' && document.body.dataset.gameActive === 'true');
  }

  function resize() {
    const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight);
    const d = Math.min(devicePixelRatio || 1, 1.65, Math.sqrt(2400000 / (w * h)));
    if (w === width && h === height && ratio === d) return;
    for (const p of [...flakes, ...drops, ...wet]) {
      p.x *= w / width;
      p.y *= h / height;
    }
    width = w; height = h; ratio = d;
    canvas.width = Math.round(w * d);
    canvas.height = Math.round(h * d);
    ctx.setTransform(d, 0, 0, d, 0, 0);
  }

  function configure() {
    const next = root.dataset.weather === 'rain' ? 'rain' : 'snow';
    if (next !== mode) {
      mode = next;
      flakes = []; drops = []; wet = [];
      scroll = 0; bass = 0;
      ctx.clearRect(0, 0, width, height);
    }
    const heavy = root.dataset.snowDensity === 'high';
    const still = reduced.matches || root.dataset.motion === 'off';
    if (mode === 'rain') {
      const count = Math.round(clamp(width * height / 3200, 85, 480) * (heavy ? 1.5 : 1) * quality * (still ? .45 : 1));
      drops.length = Math.min(drops.length, count);
      while (drops.length < count) drops.push(raindrop(drops.length));
    } else {
      const count = Math.round(clamp(width * height / 7200, 45, 230) * (heavy ? 1.65 : 1) * quality * (still ? .4 : 1));
      flakes.length = Math.min(flakes.length, count);
      while (flakes.length < count) flakes.push(snowflake(flakes.length));
    }
  }

  // Six irregular flake silhouettes, with separate near/far focus.
  // No snowflake characters or identical glowing circles.
  function snowSprites(light) {
    const key = light ? 'light' : 'dark';
    if (spriteKey === key) return;
    sprites = Array.from({ length: 18 }, (_, i) => {
      const image = document.createElement('canvas');
      image.width = image.height = 48;
      const pen = image.getContext('2d');
      const band = Math.floor(i / 6), variant = i % 6;
      const rgb = light ? '100,88,104' : '243,244,249';
      const phase = variant * 1.73;
      if (band === 2) {
        const fade = pen.createRadialGradient(24, 24, 2, 24, 24, 22);
        fade.addColorStop(0, 'rgba(' + rgb + ',.8)');
        fade.addColorStop(.48, 'rgba(' + rgb + ',.48)');
        fade.addColorStop(1, 'rgba(' + rgb + ',0)');
        pen.fillStyle = fade;
        pen.fillRect(0, 0, 48, 48);
      } else {
        pen.fillStyle = 'rgb(' + rgb + ')';
        pen.beginPath();
        for (let j = 0; j < 12; j++) {
          const a = j * Math.PI / 6;
          const radius = 15 + Math.sin(j * 2.41 + phase) * 3.2 + Math.cos(j * 1.13 + phase) * 2;
          const x = 24 + Math.cos(a) * radius;
          const y = 24 + Math.sin(a) * radius * .86;
          if (!j) pen.moveTo(x, y); else pen.lineTo(x, y);
        }
        pen.closePath();
        pen.fill();
        if (band === 1) {
          pen.globalAlpha = .38;
          pen.beginPath();
          pen.arc(16 + variant, 18, 8, 0, Math.PI * 2);
          pen.fill();
        }
      }
      return image;
    });
    spriteKey = key;
  }

  function snow(dt, light) {
    snowSprites(light);
    const seconds = dt / 1000;
    const pulse = bass * bass;
    for (let i = 0; i < flakes.length; i++) {
      const p = flakes[i], plane = snowLayers[p.band];
      const drift = Math.sin(elapsed * .00085 + p.phase + p.y * .005) * p.sway;
      p.x += (drift + (wind * 43 + gust * 20) * plane.depth) * seconds;
      p.y += (p.speed * (1 + pulse * .65) - scroll * .12 * plane.depth) * seconds;
      p.angle += p.spin * seconds;
      if (pointer !== null && pointerY !== null && dt) {
        const dx = p.x - pointer, dy = p.y - pointerY;
        const distance = Math.hypot(dx, dy);
        if (distance > 2 && distance < 95) {
          const force = (1 - distance / 95) * 40 * seconds * plane.depth;
          p.x += dx / distance * force;
          p.y += dy / distance * force;
        }
      }
      wrap(p, 24);
      if (p.y > height + 18) Object.assign(p, snowflake(i, false));
      else if (p.y < -24) p.y = height + 16;
      const size = p.radius * (p.band === 2 ? 3 : 2.65);
      ctx.globalAlpha = clamp(p.alpha * (1 + pulse * .4), 0, 1);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.drawImage(sprites[p.band * 6 + p.variant], -size / 2, -size / 2, size, size);
      ctx.restore();
    }
  }

  function rain(dt, light) {
    const seconds = dt / 1000;
    const pulse = bass * bass;
    const breeze = Math.sin(elapsed * .00055) * .06 + Math.sin(elapsed * .0011) * .025;
    for (let i = 0; i < drops.length; i++) {
      const p = drops[i], plane = rainLayers[p.band];
      const base = p.speed * (1 + pulse * .25);
      p.vy = clamp(base - scroll * .16 * plane.depth, base * .7, base * 1.35);
      const slope = clamp(.12 + wind * .19 + gust * .055 + breeze + scroll * .000035, -.28, .42);
      p.vx = p.vy * slope;
      p.x += p.vx * seconds;
      p.y += p.vy * seconds;
      wrap(p, 180);
      if (p.y - p.length > height + 12) {
        Object.assign(p, raindrop(i, false), { vx: p.vx, vy: p.vy });
      }
    }

    // Long, narrow shutter streaks with a fading tail. Only lines in rain
    // mode; no round falling particles or snow sprites.
    ctx.lineCap = 'butt';
    ctx.strokeStyle = light ? '#4f6478' : '#c8d8e6';
    const bands = [[1, .52, .32], [.52, .18, .72], [.18, 0, 1]];
    for (let band = 0; band < rainLayers.length; band++) {
      const plane = rainLayers[band];
      for (const [from, to, opacity] of bands) {
        ctx.lineWidth = plane.width;
        ctx.globalAlpha = Math.min(.82, plane.alpha * opacity * (1 + pulse * .35));
        ctx.beginPath();
        for (const p of drops) {
          if (p.band !== band || p.y < -10 || p.x < -180 || p.x > width + 180) continue;
          const length = p.length * (1 + pulse * .2) * clamp(1 - scroll * .00008, .85, 1.16);
          const dx = p.vx / Math.max(1, p.vy) * length;
          ctx.moveTo(p.x - dx * from, p.y - length * from);
          ctx.lineTo(p.x - dx * to, p.y - length * to);
        }
        ctx.stroke();
      }
    }
  }

  // A few water trails at the sides of the window, never floating beads
  // through the middle. The glass setting controls this secondary layer.
  function windowGlass(dt, light) {
    if (root.dataset.glass === 'off' || reduced.matches || root.dataset.motion === 'off') return;
    if (mode === 'snow') {
      ctx.fillStyle = light ? '#7b7280' : '#d7dde7';
      ctx.globalAlpha = .05;
      const edge = Math.min(70, width * .08);
      ctx.fillRect(0, 0, 1, height);
      ctx.fillRect(width - 1, 0, 1, height);
      // Sparse frost only at the window edges; never a second snowfield.
      for (let i = 0; i < 24; i++) {
        const x = (i % 2 ? width - 1 : 0) + (i % 2 ? -1 : 1) * ((i * 23) % Math.max(1, edge));
        const y = ((i * 137) % height);
        ctx.fillRect(x, y, 1, 1 + i % 3);
      }
      return;
    }
    const count = width < 640 ? 3 : 6;
    while (wet.length < count) {
      const i = wet.length;
      wet.push({ x: i % 2 ? random(width * .85, width) : random(0, width * .15), y: random(0, height), speed: random(11, 32), length: random(12, 40), phase: random(0, 6.28) });
    }
    ctx.strokeStyle = light ? '#586c7a' : '#aebfce';
    ctx.lineCap = 'round';
    for (const p of wet) {
      p.y += p.speed * dt / 1000;
      if (p.y > height + p.length) p.y = -20;
      ctx.globalAlpha = .18;
      ctx.lineWidth = .9;
      ctx.beginPath();
      ctx.moveTo(p.x + Math.sin(p.y * .02 + p.phase) * 1.4, p.y - p.length);
      ctx.quadraticCurveTo(p.x - 1.2, p.y - p.length * .45, p.x, p.y);
      ctx.stroke();
      ctx.globalAlpha = .35;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 3);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }
  }

  function draw(dt) {
    ctx.clearRect(0, 0, width, height);
    const light = root.dataset.theme === 'light';
    if (mode === 'rain') rain(dt, light);
    else snow(dt, light);
    windowGlass(dt, light);
    ctx.globalAlpha = 1;
  }

  function tick(now) {
    frame = 0;
    if (!active()) { stop(); return; }
    const raw = last ? now - last : 16.7;
    last = now;
    const dt = clamp(raw, 0, 50);
    elapsed += dt;
    const still = reduced.matches || root.dataset.motion === 'off';
    if (!still && raw > 0 && raw < 150) {
      average = lerp(average, raw, dt, 380);
      if (elapsed - tuneAt > 2400) {
        tuneAt = elapsed;
        const next = average > 24 ? Math.max(.45, quality - .12) : average < 18 ? Math.min(1, quality + .06) : quality;
        if (next !== quality) { quality = next; configure(); }
      }
    }
    scroll *= Math.exp(-dt / 280);
    gust *= Math.exp(-dt / 220);
    const aim = pointer === null ? 0 : clamp(pointer / width * 2 - 1, -1, 1);
    wind = lerp(wind, still ? 0 : aim, dt, 260);
    const audio = still ? 0 : now < testUntil ? Math.pow(Math.max(0, Math.sin((testUntil - now) * .012)), 6)
      : root.dataset.reactiveWeather !== 'false' ? Number(window.ngpSiteMusic?.bass?.() || 0) : 0;
    bass = lerp(bass, clamp(Number.isFinite(audio) ? audio : 0, 0, 1), dt, audio > bass ? 40 : 180);
    if (still) { scroll = 0; gust = 0; }
    if (!still || now - lastPaint >= 90) {
      draw(still ? dt * .2 : dt);
      lastPaint = now;
    }
    frame = requestAnimationFrame(tick);
  }

  function stop() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0; last = 0; scroll = 0; bass = 0; gust = 0; wind = 0;
    pointer = pointerY = null; lastY = window.scrollY || 0;
    ctx.clearRect(0, 0, width, height);
    layer.removeAttribute('data-canvas-weather');
  }

  function sync() {
    if (!active()) { stop(); return; }
    resize(); configure();
    draw(0);
    layer.dataset.canvasWeather = 'true';
    if (!frame) frame = requestAnimationFrame(tick);
  }

  function pushScroll(delta) {
    if (!active() || reduced.matches || root.dataset.motion === 'off' || !Number.isFinite(delta)) return;
    scroll = clamp(scroll + clamp(delta, -220, 220) * 7, -1100, 1100);
  }

  window.addEventListener('wheel', e => {
    if (e.ctrlKey) return;
    lastWheel = performance.now();
    pushScroll(e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? height : 1));
  }, { passive: true });
  window.addEventListener('scroll', () => {
    const y = window.scrollY || 0, delta = y - lastY;
    lastY = y;
    if (performance.now() - lastWheel > 180) pushScroll(delta);
  }, { passive: true });
  window.addEventListener('pointermove', e => {
    if (!active() || reduced.matches || root.dataset.motion === 'off' || e.pointerType === 'touch') return;
    const now = performance.now();
    if (pointer !== null && now - lastPointer < 150) gust = clamp((e.clientX - pointer) / Math.max(8, now - lastPointer) * .3, -1, 1);
    pointer = e.clientX; pointerY = e.clientY; lastPointer = now;
  }, { passive: true });
  function clearPointer() { pointer = pointerY = null; gust = 0; }
  document.addEventListener('pointerout', e => { if (!e.relatedTarget) clearPointer(); }, { passive: true });
  window.addEventListener('blur', clearPointer);
  window.addEventListener('ngp:weather-test', () => { if (active() && !reduced.matches) testUntil = performance.now() + 2600; });
  window.addEventListener('resize', sync, { passive: true });
  window.addEventListener('pageshow', sync);
  document.addEventListener('visibilitychange', sync);
  reduced.addEventListener?.('change', sync);
  const observer = new MutationObserver(sync);
  observer.observe(root, { attributes: true, attributeFilter: ['data-weather', 'data-snow-density', 'data-theme', 'data-motion', 'data-glass'] });
  observer.observe(document.body, { attributes: true, attributeFilter: ['data-page', 'data-game-active'] });
  sync();
})();
