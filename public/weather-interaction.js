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
  { speed: 370, variation: 210, length: 12, width: .65, alpha: .17, share: .48 },
  { speed: 640, variation: 250, length: 23, width: .9, alpha: .28, share: .36 },
  { speed: 930, variation: 320, length: 40, width: 1.3, alpha: .43, share: .16 }
];

function rainCount(w, h, heavy) {
  return Math.round(clamp(w * h / 13500, 40, 112) * (heavy ? 1.4 : 1));
}

function rainDrop(i, n, w, h, random = Math.random) {
  const layer = i % 25 < 12 ? 0 : i % 25 < 21 ? 1 : 2;
  const plane = RAIN_PLANES[layer];
  return {
    layer, x: (i + random()) / n * w, y: random() * h,
    speed: plane.speed + random() * plane.variation,
    length: plane.length * (.75 + random() * .6),
    floor: h - random() * (layer === 2 ? 22 : 65),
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
    drop.floor = h - random() * (drop.layer === 2 ? 22 : 65);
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
    rainLength: 1 + hit * 2.1,
    rainWidth: 1 + hit * .85,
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
let sprite=null, spriteLight=null, powder=null, glassSprite=null, glassLight=null, glass=[];
const random=Math.random;
const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');

function allowed() {
  return !document.hidden && root.dataset.weather!=='off' &&
    !(document.body.dataset.page==='play' && document.body.dataset.gameActive==='true');
}

function resize() {
  const w=Math.max(1,innerWidth), h=Math.max(1,innerHeight);
  const ratio=root.dataset.weather==='rain' ? Math.min(devicePixelRatio||1,1,Math.sqrt(1500000/(w*h))) : Math.min(devicePixelRatio||1,1.25);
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
  splashes=[];glass=[];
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
    mode=next;particles=[];drops=[];splashes=[];glass=[];sprite=null;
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
    step(p,dt*fx.snowSpeed,width,height,wind + angle*fx.snowWind + pointerKick,false);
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

function drawRain(dt,light,fx) {
  const gust=Math.sin(elapsed*.0009)*.65+Math.sin(elapsed*.0027)*.35;
  const secs=dt/1000;
  for(let i=splashes.length-1;i>=0;i--) {
    const s=splashes[i];
    s.age+=secs;
    if(s.age>=s.life) {
      splashes[i]=splashes[splashes.length-1];
      splashes.pop();
    }
  }
  for(const drop of drops) {
    const impact=advanceRain(drop,dt,width,height,wind + pointerKick*.7,gust,fx.rainSpeed);
    if(impact && impact.layer>0 && impact.x>=0 && impact.x<=width && splashes.length<Math.round(18*quality)) {
      splashes.push({...impact,age:0,life:.28+random()*.17,spread:.75+random()*.5});
    }
  }
  ctx.strokeStyle=light?'#607c9b':'#c7d9ee';
  ctx.lineCap='butt';
  // One stroke per depth plane, not one per drop.
  for(let i=0;i<RAIN_PLANES.length;i++) {
    const plane=RAIN_PLANES[i];
    ctx.lineWidth=plane.width*fx.rainWidth;
    ctx.globalAlpha=Math.min(.9,plane.alpha*fx.brightness);
    ctx.beginPath();
    for(const drop of drops) {
      if(drop.layer!==i || drop.y < -80 || drop.x < -80 || drop.x > width+80)continue;
      const length=drop.length*fx.rainLength;
      const dx=drop.vx/Math.max(1,drop.vy)*length;
      ctx.moveTo(drop.x-dx,drop.y-length);
      ctx.lineTo(drop.x,drop.y);
    }
    ctx.stroke();
  }
  // Quantize fading into two batches to avoid per-splash draw calls.
  ctx.lineWidth=.65;
  for(let phase=0;phase<2;phase++) {
    ctx.globalAlpha=phase===0?.30:.12;
    ctx.beginPath();
    for(const s of splashes) {
      if((s.age/s.life<.5?0:1)!==phase)continue;
      const shape=splashShape(s.age,s.life,s.layer);
      const radius=shape.radius*s.spread;
      ctx.moveTo(s.x+radius,s.y);
      ctx.ellipse(s.x,s.y,radius,shape.radius*.23,0,0,Math.PI*2);
    }
    ctx.stroke();
  }
}

function makeGlass(light) {
  const image=document.createElement('canvas');image.width=48;image.height=72;
  const pen=image.getContext('2d');
  const shade=pen.createRadialGradient(19,22,3,24,36,29);
  shade.addColorStop(0,light?'rgba(75,99,119,.08)':'rgba(215,230,250,.12)');
  shade.addColorStop(.68,'rgba(130,160,185,.16)');
  shade.addColorStop(.92,'rgba(10,20,35,.40)');
  shade.addColorStop(1,'rgba(225,238,255,.42)');
  pen.beginPath();pen.ellipse(24,36,18,26,0,0,Math.PI*2);
  pen.fillStyle=shade;pen.fill();
  pen.strokeStyle='rgba(240,248,255,.55)';pen.lineWidth=2;
  pen.beginPath();pen.ellipse(23,34,14,21,0,Math.PI*1.12,Math.PI*1.65);pen.stroke();
  pen.fillStyle='rgba(255,255,255,.42)';pen.beginPath();pen.ellipse(16,21,3,5,-.4,0,Math.PI*2);pen.fill();
  return image;
}

function newGlass(i) {
  const side=i%2;
  const x=width*(side? .82+random()*.17 : .01+random()*.17);
  return {x,y:random()*height,size:3+random()*8,speed:9+random()*25,phase:random()*6.28,delay:random()*4};
}

function drawGlass(dt,light,fx) {
  if(root.dataset.glass==='off' || root.dataset.motion==='off' ||
    reducedMotion.matches) return;
  if(mode==='rain' && quality<.6)return;
  const n=width<650?8:14;
  while(glass.length<n)glass.push(newGlass(glass.length));
  if(!glassSprite||glassLight!==light){glassSprite=makeGlass(light);glassLight=light;}
  for(let i=0;i<n;i++) {
    const p=glass[i];
    if(mode==='rain') {
      p.delay-=dt/1000;
      if(p.delay<0) {
        const speed=p.speed*(1+fx.hit*.5);
        p.y+=speed*dt/1000;
        p.x+=Math.sin(elapsed*.001+p.phase)*dt*.002;
      }
      if(p.y>height+30){glass[i]=newGlass(i);glass[i].y=-15;continue;}
      ctx.globalAlpha=.65;
      const size=p.size*2;
      ctx.drawImage(glassSprite,p.x-size/2,p.y-size,size,size*1.5);
      // A short transparent runoff trail above moving glass droplets.
      if(p.delay<0 && p.size>6) {
        ctx.strokeStyle='rgba(175,200,223,.17)';ctx.lineWidth=.65;
        ctx.beginPath();ctx.moveTo(p.x,p.y-size*.9);ctx.lineTo(p.x,p.y-size*2.4);ctx.stroke();
      }
    } else {
      ctx.globalAlpha=.24+fx.hit*.16;
      const size=p.size*2.5;
      ctx.drawImage(sprite,p.x-size/2,p.y-size/2,size,size);
    }
  }
}

function draw(dt) {
  ctx.clearRect(0,0,width,height);
  const light=root.dataset.theme==='light';
  const fx=weatherPulse(bass,1.15);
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
  const energy=root.dataset.reactiveWeather==='true'?(window.ngpSiteMusic?.bass?.()||0):0;
  bass+=(clamp(energy,0,1)-bass)*(1-Math.exp(-dt/(energy>bass?7:115)));
  draw(dt);
  frame=requestAnimationFrame(tick);
}

function stop() {
  if(frame)cancelAnimationFrame(frame);
  frame=0;last=null;pointer=null;pointerY=null;previousX=null;pointerKick=0;wind=0;bass=0;frameAverage=16.7;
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
window.addEventListener('resize',sync,{passive:true});
document.addEventListener('visibilitychange',sync);
window.addEventListener('pageshow',sync);
const observer=new MutationObserver(sync);
observer.observe(root,{attributes:true,attributeFilter:['data-weather','data-snow-density','data-theme']});
observer.observe(document.body,{attributes:true,attributeFilter:['data-page','data-game-active']});
sync();
})();
