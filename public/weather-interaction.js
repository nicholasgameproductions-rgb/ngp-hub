(function () {
  'use strict';
  const root = document.documentElement,
    layer = document.querySelector('.ngp-weather');
  if (!layer) return;
  function clamp(n, min, max) {
    return Math.max(min, Math.min(max, n));
  }

  function windTarget(x, width) {
    return clamp((x / Math.max(1, width) - 0.5) * 2, -1, 1);
  }

  function easeWind(current, target, dt) {
    return current + (target - current) * (1 - Math.exp(-dt / 310));
  }

  function mouseImpulse(previous, next, dt) {
    return clamp(((next - previous) / Math.max(8, dt)) * 0.48, -1.15, 1.15);
  }
  function mouseWind(position, kick) {
    return clamp(position * 0.78 + kick * 0.85, -1.25, 1.25);
  }
  function localWind(x, y, px, py, kick) {
    if (px === null || py === null) return 0;
    const distance = Math.hypot(x - px, y - py);
    return distance < 220 ? kick * (1 - distance / 220) * 0.32 : 0;
  }
  function wrap(x, width) {
    const margin = 85;
    const span = width + margin * 2;
    return ((((x + margin) % span) + span) % span) - margin;
  }

  function step(p, dt, w, h, wind, rain) {
    const seconds = dt / 1000;
    const speed = p.speed * Math.max(rain ? 0.55 : 0.75, h / 850);
    const drift = rain ? 0 : Math.sin(p.y * 0.009 + p.phase) * 7;
    const vx = wind * speed * (rain ? 0.4 : 1.85) + drift;

    p.x = wrap(p.x + vx * seconds, w);
    p.y += speed * seconds;
    p.splash = Math.max(0, p.splash - seconds);

    if (p.y > h + (rain ? 0 : 36)) {
      if (rain) {
        p.splashX = p.x;
        p.splash = 0.23;
      }
      p.y = -p.length - 12;
      p.x = wrap(p.x + Math.sin(p.phase + p.y) * 40, w);
    }
    return vx;
  }

  // Only particles near the cursor get the extra wind. The whole sky shouldn't follow the mouse.
  function snowBreeze(p, dt, px, py, direction, kickX, kickY) {
    let local = 0,
      dx = 0,
      dy = 0;
    if (px !== null && py !== null) {
      dx = p.x - px;
      dy = p.y - py;
      const distance = Math.hypot(dx, dy);
      local = Math.max(0, 1 - distance / 300) ** 2;
      if (distance > 1) {
        dx /= distance;
        dy /= distance;
      } else {
        dx = 0;
        dy = 0;
      }
    }
    const targetX = direction * 140 + kickX * 300 + local * (kickX * 310 + dx * 100);
    const targetY = kickY * 125 + local * (kickY * 155 + dy * 55);
    const blend = 1 - Math.exp(-dt / 105);
    p.mouseVX = (p.mouseVX || 0) + (targetX - (p.mouseVX || 0)) * blend;
    p.mouseVY = (p.mouseVY || 0) + (targetY - (p.mouseVY || 0)) * blend;
    return { x: (p.mouseVX * dt) / 1000, y: (p.mouseVY * dt) / 1000 };
  }

  const RAIN_PLANES = [
    { speed: 510, variation: 230, length: 22, width: 0.55, alpha: 0.22 },
    { speed: 820, variation: 260, length: 40, width: 0.78, alpha: 0.36 },
    { speed: 1170, variation: 330, length: 66, width: 1.05, alpha: 0.52 }
  ];

  function rainCount(w, h, heavy) {
    return Math.round(clamp((w * h) / 13500, 40, 112) * (heavy ? 1.4 : 1));
  }

  function rainDrop(i, n, w, h, random = Math.random) {
    const layer = i % 25 < 12 ? 0 : i % 25 < 21 ? 1 : 2;
    const plane = RAIN_PLANES[layer];
    return {
      layer,
      x: ((i + random()) / n) * w,
      y: random() * h,
      speed: plane.speed + random() * plane.variation,
      length: plane.length * (0.75 + random() * 0.6),
      floor: h - 2 - random() * (layer === 2 ? 9 : 4),
      vx: 0,
      vy: 0
    };
  }

  function advanceRain(drop, dt, w, h, wind, gust, random = Math.random) {
    const seconds = dt / 1000;
    const speed = drop.speed * clamp(h / 800, 0.7, 1.35);
    drop.vy = speed;
    drop.vx = speed * (0.07 + clamp(wind, -1.4, 1.4) * 0.57 + gust * (0.045 + 0.02 * drop.layer));
    const previousY = drop.y;
    const nextY = previousY + speed * seconds;
    if (nextY >= drop.floor) {
      const impactTime = Math.max(0, (drop.floor - previousY) / speed);
      const x = wrap(drop.x + drop.vx * impactTime, w);
      const impact = { x, y: drop.floor, layer: drop.layer };
      drop.x = -60 + random() * (w + 120);
      drop.y = -drop.length - random() * 80 + speed * Math.max(0, seconds - impactTime);
      drop.floor = h - 2 - random() * (drop.layer === 2 ? 9 : 4);
      return impact;
    }
    drop.x = wrap(drop.x + drop.vx * seconds, w);
    drop.y = nextY;
    return null;
  }

  function splashShape(age, life, layer) {
    const t = clamp(age / life, 0, 1);
    return {
      radius: 2 + t * (layer === 2 ? 17 : 10),
      opacity: (1 - t) * (1 - t),
      lift: Math.max(0, 31 * age - 90 * age * age)
    };
  }

  // Make the fallback particles once. 144 spans in every HTML file was a stupid idea.
  function fallbackField(kind, count) {
    if (layer.querySelector('.' + kind + 'field')) return;
    const field = document.createElement('div');
    field.className = kind + 'field';
    for (let i = 0; i < count; i++) {
      const part = document.createElement('span');
      const rain = kind === 'rain';
      const duration = rain ? 0.65 + (i % 7) * 0.09 : 13 + (i % 10);
      part.className = rain ? 'drop' : 'snowfall';
      const vars = {
        x: ((i * 37.31) % 100) + '%',
        size: rain ? '1px' : 13 + (i % 7) + 'px',
        opacity: rain ? 0.42 : 0.82,
        duration: duration + 's',
        delay: -((i * 1.73) % duration) + 's',
        drift: (i % 2 ? -18 : 22) + 'px',
        length: 22 + (i % 36) + 'px'
      };
      for (const [key, value] of Object.entries(vars))
        part.style.setProperty('--' + key, String(value));
      if (rain) {
        const streak = document.createElement('span');
        streak.className = 'rain-streak';
        part.append(streak);
      } else part.textContent = '❅';
      field.append(part);
    }
    layer.append(field);
  }
  fallbackField('snow', 24);
  fallbackField('rain', 120);
  const canvas = document.createElement('canvas');
  canvas.className = 'weather-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  let ctx;
  try {
    ctx = canvas.getContext('2d', { alpha: true });
  } catch {}
  if (ctx) layer.append(canvas);

  let width = 0,
    height = 0,
    dpr = 1,
    particles = [],
    drops = [],
    splashes = [];
  let mode = '',
    wind = 0,
    pointer = null,
    last = null,
    frame = 0,
    elapsed = 0;
  let pointerY = null,
    pointerKick = 0,
    pointerLift = 0,
    previousX = null,
    previousY = null,
    lastPointer = 0;
  let quality = 1,
    frameAverage = 16.7,
    lastTune = 0;
  let sprite = null,
    spriteLight = null;
  let canvasFailed = false;
  const random = Math.random;

  function allowed() {
    return (
      !document.hidden &&
      ['snow', 'rain'].includes(root.dataset.weather) &&
      !(document.body.dataset.page === 'play' && document.body.dataset.gameActive === 'true')
    );
  }

  function resize() {
    const w = Math.max(1, innerWidth),
      h = Math.max(1, innerHeight);
    const ratio =
      root.dataset.weather === 'rain'
        ? Math.min(devicePixelRatio || 1, 1, Math.sqrt(1500000 / (w * h)))
        : Math.min(devicePixelRatio || 1, 1.25);
    if (w === width && h === height && ratio === dpr) return;
    for (const p of particles) {
      p.x *= w / Math.max(1, width);
      p.y *= h / Math.max(1, height);
      p.splashX *= w / Math.max(1, width);
    }
    for (const drop of drops) {
      drop.x *= w / Math.max(1, width);
      drop.y *= h / Math.max(1, height);
      drop.floor *= h / Math.max(1, height);
    }
    splashes = [];
    width = w;
    height = h;
    dpr = ratio;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    sprite = null;
  }

  function snowflake(i, n) {
    return {
      x: ((i + random()) / n) * width,
      y: random() * height,
      phase: random() * Math.PI * 2,
      speed: 32 + random() * 37,
      size: 13 + random() * 7,
      length: 20,
      alpha: 0.7 + random() * 0.26,
      splash: 0,
      splashX: 0
    };
  }

  function configure() {
    const next = root.dataset.weather === 'rain' ? 'rain' : 'snow';
    const heavy = root.dataset.snowDensity === 'high';
    if (next !== mode) {
      mode = next;
      particles = [];
      drops = [];
      splashes = [];
      sprite = null;
    }
    if (mode === 'rain') {
      const n = Math.max(24, Math.round(rainCount(width, height, heavy) * quality));
      if (drops.length !== n) {
        drops = drops.slice(0, n);
        while (drops.length < n) drops.push(rainDrop(drops.length, n, width, height));
      }
    } else {
      const n = heavy ? 24 : 12;
      particles = particles.slice(0, n);
      while (particles.length < n) particles.push(snowflake(particles.length, n));
    }
  }

  function drawSnow(dt, light) {
    if (!sprite || spriteLight !== light) {
      sprite = document.createElement('canvas');
      sprite.width = sprite.height = 64;
      const brush = sprite.getContext('2d');
      if (!brush) throw Error('Snow sprite unavailable');
      brush.textAlign = 'center';
      brush.textBaseline = 'middle';
      brush.fillStyle = light ? '#806475' : '#e8d5de';
      brush.font = '42px Arial,sans-serif';
      brush.fillText('❅', 32, 32);
      spriteLight = light;
    }
    for (const p of particles) {
      step(p, dt, width, height, 0, false);
      const breeze = snowBreeze(p, dt, pointer, pointerY, wind, pointerKick, pointerLift);
      p.x = wrap(p.x + breeze.x, width);
      p.y = clamp(p.y + breeze.y, -70, height + 36);
      ctx.globalAlpha = Math.min(0.94, p.alpha * 0.87);
      const size = p.size * 1.6;
      ctx.drawImage(sprite, p.x - size / 2, p.y - size / 2, size, size);
    }
  }

  function drawRain(dt, light) {
    const gust = Math.sin(elapsed * 0.0009) * 0.65 + Math.sin(elapsed * 0.0027) * 0.35;
    const secs = dt / 1000;
    for (let i = splashes.length - 1; i >= 0; i--) {
      const s = splashes[i];
      s.age += secs;
      if (s.age >= s.life) {
        splashes[i] = splashes[splashes.length - 1];
        splashes.pop();
      }
    }
    for (const drop of drops) {
      const influence =
        mouseWind(wind, pointerKick) + localWind(drop.x, drop.y, pointer, pointerY, pointerKick);
      const impact = advanceRain(
        drop,
        dt * clamp(1 + pointerLift * 0.14, 0.8, 1.2),
        width,
        height,
        influence,
        gust
      );
      if (
        impact &&
        impact.layer > 0 &&
        impact.x >= 0 &&
        impact.x <= width &&
        splashes.length < Math.round(18 * quality)
      ) {
        splashes.push({
          ...impact,
          age: 0,
          life: 0.28 + random() * 0.17,
          spread: 0.75 + random() * 0.5
        });
      }
    }
    ctx.strokeStyle = light ? '#607c9b' : '#c7d9ee';
    ctx.lineCap = 'butt';
    // Faint tails and bright, narrow heads create rain streaks, not floating dots.
    // Batch the rain by depth. Hundreds of individual gradients would cook the poor GPU.
    for (let i = 0; i < RAIN_PLANES.length; i++) {
      const plane = RAIN_PLANES[i];
      for (let segment = 0; segment < 2; segment++) {
        ctx.lineWidth = plane.width * (segment === 0 ? 0.68 : 1);
        ctx.globalAlpha = Math.min(0.8, plane.alpha) * (segment === 0 ? 0.34 : 1);
        ctx.beginPath();
        for (const drop of drops) {
          if (drop.layer !== i || drop.y < 0 || drop.x < -85 || drop.x > width + 85) continue;
          const length = drop.length;
          const dx = (drop.vx / Math.max(1, drop.vy)) * length;
          const from = segment === 0 ? 1 : 0.43,
            to = segment === 0 ? 0.43 : 0;
          ctx.moveTo(drop.x - dx * from, drop.y - length * from);
          ctx.lineTo(drop.x - dx * to, drop.y - length * to);
        }
        ctx.stroke();
      }
    }
    // Quantize fading into two batches to avoid per-splash draw calls.
    ctx.lineWidth = 0.65;
    for (let phase = 0; phase < 2; phase++) {
      ctx.globalAlpha = phase === 0 ? 0.3 : 0.12;
      ctx.beginPath();
      for (const s of splashes) {
        if ((s.age / s.life < 0.5 ? 0 : 1) !== phase) continue;
        const shape = splashShape(s.age, s.life, s.layer);
        const radius = shape.radius * s.spread * 0.65;
        ctx.moveTo(s.x + radius, s.y);
        ctx.ellipse(s.x, s.y, radius, shape.radius * 0.23, 0, 0, Math.PI * 2);
      }
      ctx.stroke();
    }
  }

  function draw(dt) {
    ctx.clearRect(0, 0, width, height);
    const light = root.dataset.theme === 'light';
    if (mode === 'rain') drawRain(dt, light);
    else drawSnow(dt, light);
    ctx.globalAlpha = 1;
  }

  function tick(now) {
    frame = 0;
    if (!allowed()) {
      sync();
      return;
    }
    const raw = last === null ? 16.7 : now - last;
    const dt = clamp(raw, 0, 80);
    last = now;
    elapsed += dt;
    if (mode === 'rain' && raw < 250) {
      frameAverage += (raw - frameAverage) * 0.05;
      if (elapsed - lastTune > 1800) {
        lastTune = elapsed;
        const next =
          frameAverage > 23
            ? Math.max(0.45, quality - 0.15)
            : frameAverage < 18
              ? Math.min(1, quality + 0.05)
              : quality;
        if (Math.abs(next - quality) > 0.01) {
          quality = next;
          configure();
        }
      }
    }
    pointerKick *= Math.exp(-dt / 390);
    pointerLift *= Math.exp(-dt / 320);
    wind = easeWind(wind, pointer === null ? 0 : windTarget(pointer, width), dt * 3.4);
    try {
      draw(dt);
    } catch {
      useFallback();
      return;
    }
    frame = requestAnimationFrame(tick);
  }

  function stop() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    last = null;
    resetPointer();
    wind = 0;
    frameAverage = 16.7;
  }
  function useFallback() {
    // If the canvas shits itself, CSS weather is still there.
    stop();
    canvasFailed = true;
    layer.removeAttribute('data-canvas-weather');
    root.dataset.weatherRenderer = 'css';
  }
  function sync() {
    const mode = root.dataset.weather;
    root.dataset.weatherState = mode === 'off' ? 'off' : allowed() ? 'on' : 'paused';
    if (!allowed()) {
      stop();
      layer.removeAttribute('data-canvas-weather');
      root.dataset.weatherRenderer = 'off';
      if (ctx)
        try {
          ctx.clearRect(0, 0, width, height);
        } catch {}
      return;
    }
    if (!ctx || canvasFailed) {
      root.dataset.weatherRenderer = 'css';
      return;
    }
    try {
      resize();
      configure();
      draw(0);
      layer.dataset.canvasWeather = 'true';
      root.dataset.weatherRenderer = 'canvas';
      if (!frame) frame = requestAnimationFrame(tick);
    } catch {
      useFallback();
    }
  }

  window.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType === 'touch' || !allowed()) return;
      const now = performance.now();
      if (previousX !== null && now - lastPointer < 150) {
        const dt = now - lastPointer;
        pointerKick = pointerKick * 0.2 + mouseImpulse(previousX, e.clientX, dt) * 0.8;
        pointerLift = pointerLift * 0.2 + mouseImpulse(previousY, e.clientY, dt) * 0.8;
      }
      pointer = e.clientX;
      pointerY = e.clientY;
      previousX = pointer;
      previousY = pointerY;
      lastPointer = now;
    },
    { passive: true, capture: true }
  );
  function resetPointer() {
    pointer = null;
    pointerY = null;
    previousX = null;
    previousY = null;
    pointerKick = 0;
    pointerLift = 0;
    lastPointer = 0;
  }
  document.addEventListener(
    'pointerout',
    (e) => {
      if (!e.relatedTarget) resetPointer();
    },
    { passive: true }
  );
  window.addEventListener('blur', resetPointer);
  window.addEventListener('ngp:weather-reset', () => {
    canvasFailed = false;
    sync();
  });
  window.addEventListener('focus', sync);
  window.addEventListener('resize', sync, { passive: true });
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('pageshow', sync);
  const observer = new MutationObserver(sync);
  observer.observe(root, {
    attributes: true,
    attributeFilter: ['data-weather', 'data-snow-density', 'data-theme']
  });
  observer.observe(document.body, {
    attributes: true,
    attributeFilter: ['data-page', 'data-game-active']
  });
  sync();
})();
