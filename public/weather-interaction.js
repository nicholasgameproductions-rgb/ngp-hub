(function(){
'use strict';
const root=document.documentElement,layer=document.querySelector('.ngp-weather');
if(!layer)return;
function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

function windTarget(x, width) {
  return clamp((x / Math.max(1, width) - 0.5) * 2, -1, 1);
}

function easeWind(current, target, dt) {
  return current + (target - current) * (1 - Math.exp(-dt / 310));
}

function wrap(x, width) {
  const margin = 85;
  const span = width + margin * 2;
  return ((x + margin) % span + span) % span - margin;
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

const RAIN_PLANES = [
  { speed: 390, variation: 180, length: 14, width: .48, alpha: .16 },
  { speed: 640, variation: 230, length: 24, width: .64, alpha: .27 },
  { speed: 900, variation: 300, length: 40, width: .88, alpha: .36 }
];

function rainCount(w, h, heavy) {
  return Math.round(clamp(w * h / 17000, 24, 72) * (heavy ? 1.35 : 1));
}

function rainDrop(i, n, w, h, random = Math.random) {
  const layer = i % 25 < 12 ? 0 : i % 25 < 21 ? 1 : 2;
  const plane = RAIN_PLANES[layer];
  return {
    layer, x: (i + random()) / n * w, y: random() * h,
    speed: plane.speed + random() * plane.variation,
    length: plane.length * (.75 + random() * .6),
    floor: h + 80 + random() * 90,
    vx: 0, vy: 0
  };
}

function advanceRain(drop, dt, w, h, wind, gust, beat, random = Math.random) {
  const seconds = dt / 1000;
  const speed = drop.speed * clamp(h / 800, .7, 1.35) * (1 + beat * 1.65);
  drop.vy = speed;
  drop.vx = speed * (.10 + wind * .70 + gust * (.06 + .035 * drop.layer));
  const previousY = drop.y;
  const nextY = previousY + speed * seconds;
  if (nextY >= drop.floor) {
    const impactTime = Math.max(0, (drop.floor - previousY) / speed);
    const x = wrap(drop.x + drop.vx * impactTime, w);
    const impact = { x, y: drop.floor, layer: drop.layer };
    drop.x = -60 + random() * (w + 120);
    drop.y = -drop.length - random() * 80 + speed * Math.max(0, seconds - impactTime);
    drop.floor = h + 80 + random() * 90;
    return impact;
  }
  drop.x = wrap(drop.x + drop.vx * seconds, w);
  drop.y = nextY;
  return null;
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
    rainLength: 1 + hit * .85,
    rainWidth: 1 + hit * .14,
    rainBrightness: 1 + hit * .75,
    brightness: 1 + hit * 1.65
  };
}

function splashShape(age, life, layer) {
  const t = clamp(age / life, 0, 1);
  return {
    radius: (2 + t * (layer === 2 ? 17 : 10)),
    opacity: (1 - t) * (1 - t),
    lift: Math.max(0, 31 * age - 90 * age * age)
  };
}

// Surface tension keeps small droplets pinned. Larger beads accelerate,
// with short stick/slip pauses as they encounter dry patches on the pane.
function glassStep(drop, dt, random = Math.random) {
  const seconds = Math.min(.08, Math.max(0, dt / 1000));
  drop.wait -= seconds;
  if (drop.wait > 0) return;
  if (drop.r < 1.8) return;
  const terminal = 9 + drop.r * drop.r * 3.5;
  drop.v = Math.min(terminal, drop.v + (12 + drop.r * 11) * seconds);
  drop.y += drop.v * seconds;
  drop.x += Math.sin(drop.y * .036 + drop.phase) * Math.min(3, drop.v * .055) * seconds;
  if (random() < seconds * .18) {
    drop.wait = .18 + random() * .75;
    drop.v *= .2;
  }
}

function mergeGlass(a, b) {
  const distance = Math.hypot(a.x-b.x, a.y-b.y);
  if (distance > (a.r+b.r)*.68) return false;
  const ma = a.r*a.r, mb = b.r*b.r, mass = ma+mb;
  a.x = (a.x*ma+b.x*mb)/mass;
  a.y = Math.max(a.y,b.y);
  a.r = Math.min(8,Math.sqrt(mass));
  a.wait = Math.min(a.wait,b.wait,0);
  a.v = Math.max(a.v,b.v);
  return true;
}

const canvas=document.createElement('canvas');
canvas.className='weather-canvas';
canvas.setAttribute('aria-hidden','true');
let ctx;
try { ctx=canvas.getContext('2d',{alpha:true}); } catch { return; }
if(!ctx)return;
layer.append(canvas);

let width=0,height=0,dpr=1,particles=[],drops=[],splashes=[];
let mode='',wind=0,pointer=null,last=null,frame=0,bass=0,elapsed=0;
let pointerY=null, pointerKick=0, previousX=null, lastPointer=0;
let quality=1, frameAverage=16.7, lastTune=0;
let rainTexture=null, textureLight=null, rainOffset=0, testUntil=0, musicWind=0, lastVisual=0;
let mist=document.createElement('div');mist.className='weather-mist';mist.setAttribute('aria-hidden','true');layer.prepend(mist);
let sprite=null, spriteLight=null, powder=null, glassSprites=[], glassLight=null, glass=[], beads=[], mergeAt=0;
const random=Math.random;
const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');

function allowed() {
  return !document.hidden && root.dataset.weather!=='off' &&
    !(document.body.dataset.page==='play' && document.body.dataset.gameActive==='true');
}

function resize() {
  const w=Math.max(1,innerWidth), h=Math.max(1,innerHeight);
  const ratio=root.dataset.weather==='rain' ? Math.min(devicePixelRatio||1,1,Math.sqrt(1250000/(w*h))) : Math.min(devicePixelRatio||1,1.25);
  if(w===width && h===height && ratio===dpr)return;
  for(const p of particles) {
    p.x*=w/Math.max(1,width);
    p.y*=h/Math.max(1,height);
    p.splashX*=w/Math.max(1,width);
  }
  for(const drop of drops) {
    drop.x*=w/Math.max(1,width);
    drop.y*=h/Math.max(1,height);
    drop.floor*=h/Math.max(1,height);
  }
  splashes=[];glass=[];beads=[];
  width=w;height=h;dpr=ratio;
  canvas.width=Math.round(w*dpr);
  canvas.height=Math.round(h*dpr);
  ctx.setTransform(dpr,0,0,dpr,0,0);
  sprite=null;
}

function snowflake(i,n) {
  return {x:(i+random())/n*width,y:random()*height,phase:random()*Math.PI*2,
    speed:25+random()*45,size:4+random()*10,length:20,alpha:.30+random()*.60,splash:0,splashX:0,crystal:i%3===0};
}

function configure() {
  const next=root.dataset.weather==='rain'?'rain':'snow';
  const heavy=root.dataset.snowDensity==='high';
  if(next!==mode) {
    mode=next;rainOffset=0;musicWind=0;rainTexture=null;particles=[];drops=[];splashes=[];glass=[];beads=[];sprite=null;
  }
  if(mode==='rain') {
    const n=Math.max(24,Math.round(rainCount(width,height,heavy)*quality));
    if(drops.length!==n) {
      drops=drops.slice(0,n);
      while(drops.length<n)drops.push(rainDrop(drops.length,n,width,height));
    }
  } else {
    const n=heavy?34:22;
    particles=particles.slice(0,n);
    while(particles.length<n)particles.push(snowflake(particles.length,n));
  }
}

function drawSnow(dt,light,fx) {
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
  for(const p of particles) {
    const angle = Math.sin(p.phase + elapsed*.0012);
    step(p,dt*fx.snowSpeed,width,height,wind + angle*fx.snowWind + pointerKick + musicWind,false);
    if(pointer!==null && pointerY!==null) {
      const dx=p.x-pointer,dy=p.y-pointerY,dist2=dx*dx+dy*dy;
      if(dist2>4 && dist2<180*180) {
        const dist=Math.sqrt(dist2), push=(1-dist/180)*210*dt/1000;
        p.x=wrap(p.x+dx/dist*push,width);p.y+=dy/dist*push;
      }
    }
    ctx.globalAlpha=Math.min(1,p.alpha*fx.brightness);
    const size=p.size*1.6*fx.snowSize;
    ctx.drawImage(p.crystal?sprite:powder,p.x-size/2,p.y-size/2,size,size);
  }
}

// A cached, seamless field of distant rain adds depth without hundreds
// of extra animated DOM nodes or a per-particle gradient every frame.
function makeRainTexture(light) {
  const tile=document.createElement('canvas');tile.width=480;tile.height=640;
  const pen=tile.getContext('2d');
  let seed=27411;
  const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  for(let i=0;i<56;i++) {
    const x=rand()*480,y=rand()*640,len=8+rand()*26,w=.5+rand()*.45;
    const gradient=pen.createLinearGradient(0,y-len,0,y);
    gradient.addColorStop(0,'transparent');
    gradient.addColorStop(.65,light?'rgba(75,103,128,.07)':'rgba(185,208,230,.08)');
    gradient.addColorStop(1,light?'rgba(63,87,111,.21)':'rgba(214,231,246,.21)');
    pen.strokeStyle=gradient;pen.lineWidth=w;pen.beginPath();pen.moveTo(x,y-len);pen.lineTo(x,y);pen.stroke();
    if(y<len) {
      pen.save();pen.translate(0,640);
      pen.beginPath();pen.moveTo(x,y-len);pen.lineTo(x,y);pen.stroke();pen.restore();
    }
  }
  return ctx.createPattern(tile,'repeat');
}

function drawRain(dt,light,fx) {
  if(!rainTexture||textureLight!==light){rainTexture=makeRainTexture(light);textureLight=light;}
  if(rainTexture) {
    rainOffset=(rainOffset+dt*(.46+fx.hit*.72))%640;
    const slope=.1+wind*.37+musicWind*.23;
    ctx.save();
    ctx.transform(1,0,slope,1,0,0);
    ctx.translate(0,rainOffset);
    ctx.fillStyle=rainTexture;
    ctx.globalAlpha=Math.min(.42,.22+fx.hit*.20);
    const margin=Math.abs(slope)*height+100;
    ctx.fillRect(-margin,-rainOffset,width+margin*2,height);
    ctx.restore();
  }
  const gust=Math.sin(elapsed*.0009)*.65+Math.sin(elapsed*.0027)*.35;
  for(const drop of drops) advanceRain(drop,dt,width,height,wind+pointerKick*.7+musicWind*.8,gust,fx.rainSpeed);

  // The ground isn't visible through this virtual window. Don't draw
  // fake puddles on the bottom of the page. Rain continues out of frame.
  ctx.strokeStyle=light?'#637c93':'#c9d9e7';
  ctx.lineCap='butt';
  for(let i=0;i<RAIN_PLANES.length;i++) {
    const plane=RAIN_PLANES[i];
    // Thin, faint tails leading into a brighter falling tip.
    for(let pass=0;pass<2;pass++) {
      ctx.lineWidth=plane.width*fx.rainWidth*(pass===0?.65:1);
      ctx.globalAlpha=Math.min(.78,plane.alpha*fx.rainBrightness*(pass===0?.34:.88));
      ctx.beginPath();
      for(const drop of drops) {
        if(drop.layer!==i || drop.y < -100 || drop.x < -100 || drop.x > width+100)continue;
        const length=drop.length*fx.rainLength;
        const dx=drop.vx/Math.max(1,drop.vy)*length;
        const from=pass===0?1:.42,to=pass===0?.42:0;
        ctx.moveTo(drop.x-dx*from,drop.y-length*from);
        ctx.lineTo(drop.x-dx*to,drop.y-length*to);
      }
      ctx.stroke();
    }
  }
}

function makeGlass(light, variant) {
  const image=document.createElement('canvas');image.width=64;image.height=80;
  const pen=image.getContext('2d');
  const skew=(variant-1.5)*2;
  // Irregular meniscus, dark refracted rim, light gathered at the lower
  // edge and a tiny off-centre reflection. No outlined blue bubble.
  const shape=()=>{
    pen.beginPath();
    pen.moveTo(32+skew,10);
    pen.bezierCurveTo(43+skew,8,54,24,54,43);
    pen.bezierCurveTo(55,62,44,73,30,72);
    pen.bezierCurveTo(15,72,8,61,9,44);
    pen.bezierCurveTo(8,28,20-skew,13,32+skew,10);
    pen.closePath();
  };
  shape();
  pen.fillStyle=light?'rgba(31,49,63,.21)':'rgba(0,0,0,.32)';pen.fill();
  pen.save();pen.clip();
  const lens=pen.createLinearGradient(0,10,0,73);
  lens.addColorStop(0,'rgba(8,12,20,.46)');
  lens.addColorStop(.28,'rgba(100,127,152,.10)');
  lens.addColorStop(.62,'rgba(190,210,224,.025)');
  lens.addColorStop(.87,'rgba(205,220,232,.18)');
  lens.addColorStop(1,'rgba(239,248,255,.57)');
  pen.fillStyle=lens;pen.fillRect(0,0,64,80);
  const rim=pen.createRadialGradient(31,41,13,31,41,32);
  rim.addColorStop(0,'rgba(0,0,0,0)');
  rim.addColorStop(.72,'rgba(0,0,0,.015)');
  rim.addColorStop(1,'rgba(0,0,0,.39)');
  pen.fillStyle=rim;pen.fillRect(0,0,64,80);
  pen.strokeStyle='rgba(238,248,255,.67)';pen.lineWidth=2;
  pen.beginPath();
  pen.moveTo(15,48);pen.bezierCurveTo(16,62,27,68,40,64);pen.stroke();
  pen.fillStyle='rgba(255,255,255,.64)';
  pen.beginPath();pen.ellipse(21+skew*.3,24,3.5,1.7,-.65,0,Math.PI*2);pen.fill();
  pen.restore();
  return image;
}

function newGlass(i, pinned=false) {
  const edge=random()<.68;
  const x=edge ? width*(i%2 ? .76+random()*.23 : .01+random()*.23) : random()*width;
  const r=pinned ? .8+random()*1.6 : 2.0+Math.pow(random(),2)*5.0;
  return {x,y:random()*height,r, v:0,phase:random()*6.28,wait:pinned?Infinity:random()*4,
    variant:i%4,trail:[],lastY:0};
}

function drawGlass(dt,light,fx) {
  if(root.dataset.glass==='off' || root.dataset.motion==='off' || reducedMotion.matches)return;
  if(mode==='rain' && quality<.6)return;
  if(mode!=='rain') {
    // Cold glass collects tiny out-of-focus crystals, not giant symbols.
    const n=width<650?12:24;
    while(glass.length<n)glass.push(newGlass(glass.length,true));
    for(const p of glass) {
      ctx.globalAlpha=.15+fx.hit*.1;
      const size=p.r*5;
      ctx.drawImage(powder,p.x-size/2,p.y-size/2,size,size);
    }
    return;
  }
  const n=width<650?5:10;
  const micro=width<650?14:32;
  while(glass.length<n)glass.push(newGlass(glass.length));
  while(beads.length<micro)beads.push(newGlass(beads.length,true));
  if(!glassSprites.length||glassLight!==light) {
    glassSprites=Array.from({length:4},(_,i)=>makeGlass(light,i));glassLight=light;
  }

  for(const p of glass) {
    glassStep(p,dt);
    if(p.y>height+20) {
      Object.assign(p,newGlass(p.variant),{y:-10});
      continue;
    }
    // Store a short actual path rather than a straight decorative tail.
    if(p.v>1 && (p.trail.length===0 || p.y-p.lastY>3.5)){
      p.trail.push({x:p.x,y:p.y});p.lastY=p.y;
      if(p.trail.length>12)p.trail.shift();
    }
  }
  if(elapsed>=mergeAt) {
    mergeAt=elapsed+180;
    for(let i=0;i<glass.length;i++) {
      const p=glass[i];
      for(let j=0;j<beads.length;j++) {
        if(mergeGlass(p,beads[j])) {
          beads[j]=newGlass(j,true);
          break;
        }
      }
      for(let j=i+1;j<glass.length;j++) {
        if(mergeGlass(p,glass[j]))glass[j]=newGlass(j);
      }
    }
  }

  // Condensation sits on the glass; wind and audio affect the rain
  // behind it, but cannot magically accelerate adhered water.
  ctx.globalAlpha=light?.65:.78;
  for(const p of beads) {
    const w=p.r*2.5;
    ctx.drawImage(glassSprites[p.variant],p.x-w/2,p.y-w*.65,w,w*1.25);
  }
  for(const p of glass) {
    if(p.trail.length>1) {
      ctx.lineWidth=Math.max(.45,p.r*.22);ctx.lineCap='round';
      ctx.globalAlpha=.18;ctx.strokeStyle=light?'#647b8b':'#b7c5d3';ctx.beginPath();
      ctx.moveTo(p.trail[0].x,p.trail[0].y);
      for(let j=1;j<p.trail.length;j++)ctx.lineTo(p.trail[j].x,p.trail[j].y);
      ctx.lineTo(p.x,p.y);ctx.stroke();
    }
    const w=p.r*2.5, h=w*(1.02+Math.min(.62,p.v/140));
    ctx.globalAlpha=.94;
    ctx.drawImage(glassSprites[p.variant],p.x-w/2,p.y-h*.72,w,h);
  }
}

function draw(dt) {
  ctx.clearRect(0,0,width,height);
  const light=root.dataset.theme==='light';
  const fx=weatherPulse(bass,1.35);
  if(mode==='rain')drawRain(dt,light,fx);
  else drawSnow(dt,light,fx);
  drawGlass(dt,light,fx);
  ctx.globalAlpha=1;
}

function tick(now) {
  frame=0;
  if(!allowed()){stop();return;}
  const raw=last===null?16.7:now-last;
  const dt=clamp(raw,0,80);
  last=now;elapsed+=dt;
  if(mode==='rain' && raw<250) {
    frameAverage+=(raw-frameAverage)*.05;
    if(elapsed-lastTune>1800) {
      lastTune=elapsed;
      const next=frameAverage>23?Math.max(.45,quality-.15):frameAverage<18?Math.min(1,quality+.05):quality;
      if(Math.abs(next-quality)>.01) {quality=next;configure();}
    }
  }
  pointerKick*=Math.exp(-dt/220);
  wind=easeWind(wind,pointer===null?0:windTarget(pointer,width),dt*2.8);
  const testing=now<testUntil;
  const active=root.dataset.reactiveWeather!=='false' && !reducedMotion.matches;
  const energy=testing?Math.max(0,Math.sin((testUntil-now)*.012)**8):active?(window.ngpSiteMusic?.bass?.()||0):0;
  bass+=(clamp(energy,0,1)-bass)*(1-Math.exp(-dt/(energy>bass?8:150)));
  musicWind+=(Math.sin(elapsed*.004)*bass*1.15-musicWind)*(1-Math.exp(-dt/85));
  if(now-lastVisual>=48) {
    lastVisual=now;
    mist.style.opacity=String(.035+bass*.12);
  }
  draw(dt);
  frame=requestAnimationFrame(tick);
}

function stop() {
  if(frame)cancelAnimationFrame(frame);
  frame=0;last=null;pointer=null;pointerY=null;previousX=null;pointerKick=0;wind=0;bass=0;musicWind=0;frameAverage=16.7;mist.style.opacity='0';
}
function sync() {
  if(!allowed()) {
    stop();
    layer.removeAttribute('data-canvas-weather');
    return;
  }
  resize();configure();
  if(!frame) {
    draw(0);
    layer.dataset.canvasWeather='true';
    frame=requestAnimationFrame(tick);
  }
}

window.addEventListener('pointermove',e=>{
  if(e.pointerType==='touch'||!allowed())return;
  const now=performance.now();
  if(previousX!==null && now-lastPointer<150) {
    pointerKick=clamp((e.clientX-previousX)/Math.max(8,now-lastPointer)*.38,-1.4,1.4);
  }
  pointer=e.clientX;pointerY=e.clientY;previousX=pointer;lastPointer=now;
},{passive:true});
function resetPointer(){pointer=null;pointerY=null;previousX=null;pointerKick=0;}
document.addEventListener('pointerout',e=>{if(!e.relatedTarget)resetPointer();},{passive:true});
window.addEventListener('blur',resetPointer);
window.addEventListener('ngp:weather-test',()=>{if(allowed()&&!reducedMotion.matches)testUntil=performance.now()+2600;});
window.addEventListener('resize',sync,{passive:true});
document.addEventListener('visibilitychange',sync);
window.addEventListener('pageshow',sync);
const observer=new MutationObserver(sync);
observer.observe(root,{attributes:true,attributeFilter:['data-weather','data-snow-density','data-theme']});
observer.observe(document.body,{attributes:true,attributeFilter:['data-page','data-game-active']});
sync();
})();
