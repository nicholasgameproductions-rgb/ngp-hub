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
  const vx = wind * speed * (rain ? 0.4 : 0.72) + drift;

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
  return Math.round(clamp(w * h / 6500, 70, 260) * (heavy ? 1.65 : 1));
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
  const speed = drop.speed * clamp(h / 800, .7, 1.35) * (1 + beat * .25);
  drop.vy = speed;
  drop.vx = speed * (.10 + wind * .42 + gust * (.06 + .035 * drop.layer));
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
let haze=null;
const random=Math.random;

function allowed() {
  return !document.hidden && root.dataset.weather!=='off' &&
    !(document.body.dataset.page==='play' && document.body.dataset.gameActive==='true');
}

function resize() {
  const w=Math.max(1,innerWidth), h=Math.max(1,innerHeight);
  const ratio=Math.min(devicePixelRatio||1,1.5);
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
  splashes=[];
  width=w;height=h;dpr=ratio;
  canvas.width=Math.round(w*dpr);
  canvas.height=Math.round(h*dpr);
  ctx.setTransform(dpr,0,0,dpr,0,0);
  haze=null;
}

function snowflake(i,n) {
  return {x:(i+random())/n*width,y:random()*height,phase:random()*Math.PI*2,
    speed:32+random()*37,size:13+random()*7,length:20,alpha:.7+random()*.26,splash:0,splashX:0};
}

function configure() {
  const next=root.dataset.weather==='rain'?'rain':'snow';
  const heavy=root.dataset.snowDensity==='high';
  if(next!==mode) {
    mode=next;particles=[];drops=[];splashes=[];haze=null;
  }
  if(mode==='rain') {
    const n=rainCount(width,height,heavy);
    if(drops.length!==n) {
      drops=drops.slice(0,n);
      while(drops.length<n)drops.push(rainDrop(drops.length,n,width,height));
    }
  } else {
    const n=heavy?24:12;
    particles=particles.slice(0,n);
    while(particles.length<n)particles.push(snowflake(particles.length,n));
  }
}

function drawSnow(dt,light) {
  ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillStyle=light?'#806475':'#e8d5de';
  for(const p of particles) {
    step(p,dt*(1+bass*.85),width,height,wind,false);
    ctx.globalAlpha=Math.min(1,p.alpha*(1+bass*.45));
    ctx.font=(p.size*(1+bass*.4)).toFixed(1)+'px Arial,sans-serif';
    ctx.fillText('❅',p.x,p.y);
  }
}

function drawRain(dt,light) {
  const gust=Math.sin(elapsed*.0009)*.65+Math.sin(elapsed*.0027)*.35;
  if(!haze) {
    haze=ctx.createLinearGradient(0,height*.74,0,height);
    haze.addColorStop(0,'transparent');
    haze.addColorStop(1,light?'rgba(100,119,145,.09)':'rgba(122,151,180,.10)');
  }
  ctx.globalAlpha=1;
  ctx.fillStyle=haze;
  ctx.fillRect(0,height*.74,width,height*.26);
  const secs=dt/1000;
  for(const s of splashes)s.age+=secs;
  splashes=splashes.filter(s=>s.age<s.life);
  for(const drop of drops) {
    const impact=advanceRain(drop,dt,width,height,wind,gust,bass);
    if(impact && impact.layer>0 && impact.x>=0 && impact.x<=width && splashes.length<64) {
      splashes.push({...impact,age:0,life:.28+random()*.17,spread:.75+random()*.5});
    }
  }

  // Batch distant, middle and near drops. A faint tail and bright tip give
  // each streak a little motion blur without creating hundreds of gradients.
  ctx.strokeStyle=light?'#607c9b':'#c7d9ee';
  ctx.lineCap='round';
  for(let i=0;i<RAIN_PLANES.length;i++) {
    const plane=RAIN_PLANES[i];
    ctx.lineWidth=plane.width*(1+bass*.16);
    for(let pass=0;pass<2;pass++) {
      ctx.globalAlpha=plane.alpha*(pass===0?.46:1)*(1+bass*.22);
      ctx.beginPath();
      for(const drop of drops) {
        if(drop.layer!==i)continue;
        const length=drop.length*(1+bass*.35);
        const dx=drop.vx/Math.max(1,drop.vy)*length;
        const from=pass===0?1:.38;
        const to=pass===0?.38:0;
        ctx.moveTo(drop.x-dx*from,drop.y-length*from);
        ctx.lineTo(drop.x-dx*to,drop.y-length*to);
      }
      ctx.stroke();
    }
  }

  for(const s of splashes) {
    const shape=splashShape(s.age,s.life,s.layer);
    ctx.globalAlpha=shape.opacity*(s.layer===2?.52:.28);
    ctx.lineWidth=.7;
    ctx.beginPath();
    ctx.ellipse(s.x,s.y,shape.radius*s.spread,shape.radius*.23,0,0,Math.PI*2);
    ctx.stroke();
    if(s.age<.26) {
      ctx.beginPath();
      for(let sign=-1;sign<=1;sign+=2) {
        const x=s.x+sign*s.age*39*s.spread;
        const y=s.y-shape.lift;
        ctx.moveTo(x,y);
        ctx.lineTo(x+sign*1.6,y-1.5);
      }
      ctx.stroke();
    }
  }
}

function draw(dt) {
  ctx.clearRect(0,0,width,height);
  const light=root.dataset.theme==='light';
  if(mode==='rain')drawRain(dt,light);
  else drawSnow(dt,light);
  ctx.globalAlpha=1;
}

function tick(now) {
  frame=0;
  if(!allowed()){stop();return;}
  const dt=last===null?0:clamp(now-last,0,50);
  last=now;elapsed+=dt;
  wind=easeWind(wind,pointer===null?0:windTarget(pointer,width),dt);
  const energy=root.dataset.reactiveWeather==='true'?(window.ngpSiteMusic?.bass?.()||0):0;
  bass+=(clamp(energy,0,1)-bass)*(1-Math.exp(-dt/(energy>bass?28:120)));
  draw(dt);
  frame=requestAnimationFrame(tick);
}

function stop() {
  if(frame)cancelAnimationFrame(frame);
  frame=0;last=null;pointer=null;wind=0;bass=0;
}
function sync() {
  if(!allowed()) {
    stop();
    layer.removeAttribute('data-canvas-weather');
    return;
  }
  resize();configure();haze=null;
  if(!frame) {
    draw(0);
    layer.dataset.canvasWeather='true';
    frame=requestAnimationFrame(tick);
  }
}

window.addEventListener('pointermove',e=>{if(e.pointerType!=='touch'&&allowed())pointer=e.clientX},{passive:true});
document.addEventListener('pointerout',e=>{if(!e.relatedTarget)pointer=null},{passive:true});
window.addEventListener('blur',()=>{pointer=null});
window.addEventListener('resize',sync,{passive:true});
document.addEventListener('visibilitychange',sync);
window.addEventListener('pageshow',sync);
const observer=new MutationObserver(sync);
observer.observe(root,{attributes:true,attributeFilter:['data-weather','data-snow-density','data-theme']});
observer.observe(document.body,{attributes:true,attributeFilter:['data-page','data-game-active']});
sync();
})();
