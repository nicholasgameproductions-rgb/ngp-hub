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
  const rainLayers = [
    { weight: .46, length: [22, 38], speed: [650, 940], width: .7, alpha: .27, depth: .4 },
    { weight: .37, length: [38, 65], speed: [1000, 1440], width: 1, alpha: .43, depth: .7 },
    { weight: .17, length: [65, 105], speed: [1500, 2050], width: 1.35, alpha: .56, depth: 1 }
  ];

  let width = 1, height = 1, ratio = 1, mode = '';
  let flakes = [], drops = [], wet = [];
  let sprite = null, spriteLight = null, powder = null;
  let frame = 0, last = 0, elapsed = 0, quality = 1, average = 16.7, tuneAt = 0;
  let wind = 0, pointer = null, pointerY = null, lastPointer = 0, gust = 0, scroll = 0;
  let lastY = window.scrollY || 0, lastWheel = -Infinity, bass = 0, testUntil = 0;
  let lastPaint = 0;

  function layerFor(index, planes) {
    const pick = (index * .61803398875) % 1;
    return pick < planes[0].weight ? 0 : pick < planes[0].weight + planes[1].weight ? 1 : 2;
  }

function snowflake(i,n) {
  return {x:(i+Math.random())/n*width,y:Math.random()*height,phase:Math.random()*Math.PI*2,
    speed:25+Math.random()*45,size:4+Math.random()*10,length:20,alpha:.30+Math.random()*.60,splash:0,splashX:0,crystal:i%3===0};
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
      const count = Math.round((heavy ? 34 : 22) * (still ? .4 : 1));
      flakes.length = Math.min(flakes.length, count);
      while (flakes.length < count) flakes.push(snowflake(flakes.length, count));
    }
  }

function snowWrap(x, width) {
  const margin = 85;
  const span = width + margin * 2;
  return ((x + margin) % span + span) % span - margin;
}

function snowStep(p, dt, w, h, wind, rain, scroll = 0) {
  const seconds = dt / 1000;
  const speed = p.speed * Math.max(rain ? 0.55 : 0.75, h / 850);
  const drift = rain ? 0 : Math.sin(p.y * 0.009 + p.phase) * 7;
  const depth = p.depth ?? 0.65;
  const vx = wind * speed * (rain ? 0.4 : 1.85) + drift + scroll * .018 * depth;

  p.x = snowWrap(p.x + vx * seconds, w);
  p.y += (speed - scroll * .16 * depth) * seconds;
  p.splash = Math.max(0, p.splash - seconds);

  if (p.y > h + (rain ? 0 : 36)) {
    if (rain) {
      p.splashX = p.x;
      p.splash = 0.23;
    }
    p.y = -p.length - 12;
    p.x = snowWrap(p.x + Math.sin(p.phase + p.y) * 40, w);
  } else if (p.y < -p.length - 48) {
    p.y = h + 32;
  }
  return vx;
}

function weatherPulse(energy, strength = 1) {
  const p = clamp(energy * strength, 0, 1);
  // Keep the quiet baseline restrained, then open up on actual hits.
  const hit = p * p;
  return {
    hit,
    snowSpeed: 1 + hit * 4.2,
    snowSize: 1 + hit * 1.25,
    snowWind: hit * 1.5,
    rainSpeed: hit,
    rainLength: 1 + hit * .38,
    rainWidth: 1 + hit * .08,
    rainBrightness: 1 + hit * .34,
    brightness: 1 + hit * 1.65
  };
}

function snow(dt,light) {
  const fx = weatherPulse(bass, 1.35);
  const musicWind = Math.sin(elapsed * .004) * bass * 1.15;
  const pointerKick = gust * 1.4;
  if(!sprite || spriteLight!==light) {
    sprite=document.createElement('canvas');
    sprite.width=sprite.height=64;
    const brush=sprite.getContext('2d');
    brush.strokeStyle=light?'#806475':'#e8edf8';
    brush.lineWidth=2.2;brush.lineCap='round';
    brush.beginPath();
    for(let arm=0;arm<6;arm++) {
      const angle=arm*Math.PI/3, x=Math.cos(angle), y=Math.sin(angle);
      brush.moveTo(32,32);brush.lineTo(32+x*25,32+y*25);
      for(const d of [12,19]) {
        for(const side of [-1,1]) {
          const tip=angle+side*.65;
          brush.moveTo(32+x*d,32+y*d);
          brush.lineTo(32+x*d-Math.cos(tip)*7,32+y*d-Math.sin(tip)*7);
        }
      }
    }
    brush.stroke();
    powder=document.createElement('canvas');powder.width=powder.height=32;
    const fog=powder.getContext('2d');
    const glow=fog.createRadialGradient(16,16,0,16,16,15);
    glow.addColorStop(0,light?'rgba(125,100,122,.9)':'rgba(236,242,255,.95)');
    glow.addColorStop(.28,light?'rgba(125,100,122,.6)':'rgba(236,242,255,.65)');
    glow.addColorStop(1,'transparent');
    fog.fillStyle=glow;fog.fillRect(0,0,32,32);
    spriteLight=light;
  }
  for(const p of flakes) {
    const angle = Math.sin(p.phase + elapsed*.0012);
    snowStep(p,dt*fx.snowSpeed,width,height,wind + angle*fx.snowWind + pointerKick + musicWind,false,scroll/fx.snowSpeed);
    if(pointer!==null && pointerY!==null) {
      const dx=p.x-pointer,dy=p.y-pointerY,dist2=dx*dx+dy*dy;
      if(dist2>4 && dist2<180*180) {
        const dist=Math.sqrt(dist2), push=(1-dist/180)*210*dt/1000;
        p.x=snowWrap(p.x+dx/dist*push,width);p.y+=dy/dist*push;
      }
    }
    ctx.globalAlpha=Math.min(1,p.alpha*fx.brightness);
    const size=p.size*1.6*fx.snowSize;
    ctx.drawImage(p.crystal?sprite:powder,p.x-size/2,p.y-size/2,size,size);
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
      const count = width < 650 ? 12 : 24;
      while (wet.length < count) {
        const i = wet.length;
        const edge = Math.random() < .68;
        const x = edge ? width * (i % 2 ? .76 + Math.random() * .23 : .01 + Math.random() * .23) : Math.random() * width;
        wet.push({ x, y: Math.random() * height, r: .8 + Math.random() * 1.6 });
      }
      const fx = weatherPulse(bass, 1.35);
      for (const p of wet) {
        ctx.globalAlpha = .15 + fx.hit * .1;
        const size = p.r * 5;
        ctx.drawImage(powder, p.x - size / 2, p.y - size / 2, size, size);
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
    if (!still && mode === 'rain' && raw > 0 && raw < 150) {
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
