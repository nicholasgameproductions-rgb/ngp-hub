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

const canvas=document.createElement('canvas');
canvas.className='weather-canvas';canvas.setAttribute('aria-hidden','true');
let ctx;try{ctx=canvas.getContext('2d',{alpha:true})}catch{return}if(!ctx)return;
layer.append(canvas);
let width=0,height=0,dpr=1,particles=[],mode='',count=0,wind=0,pointer=null,last=null,frame=0,bass=0;
function allowed(){return !document.hidden&&root.dataset.weather!=='off'&&!(document.body.dataset.page==='play'&&document.body.dataset.gameActive==='true')}
function resize(){const w=Math.max(1,innerWidth),h=Math.max(1,innerHeight);const ratio=Math.min(devicePixelRatio||1,1.5);if(w===width&&h===height&&ratio===dpr)return;for(const p of particles){p.x*=w/Math.max(1,width);p.y*=h/Math.max(1,height);p.splashX*=w/Math.max(1,width)}width=w;height=h;dpr=ratio;canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0)}
function create(i,n,rain){const r=Math.random;return {x:(i+r())/n*width,y:r()*height,phase:r()*Math.PI*2,speed:rain?440+r()*320:32+r()*37,size:rain?1+r()*.5:13+r()*7,length:rain?18+r()*25:20,alpha:rain?.34+r()*.34:.7+r()*.26,splash:0,splashX:0}}
function configure(){const next=root.dataset.weather==='rain'?'rain':'snow';const heavy=root.dataset.snowDensity==='high';const n=next==='rain'?(width<=650?(heavy?70:45):(heavy?110:75)):(heavy?24:12);if(next!==mode){mode=next;particles=[];count=0}if(n!==count){particles=particles.slice(0,n);while(particles.length<n)particles.push(create(particles.length,n,mode==='rain'));count=n}}
function draw(dt){const rain=mode==='rain',light=root.dataset.theme==='light';ctx.clearRect(0,0,width,height);ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineCap='round';for(const p of particles){const vx=step(p,dt*(1+bass*(rain?.45:.85)),width,height,wind,rain);ctx.globalAlpha=Math.min(1,p.alpha*(1+bass*.45));if(rain){const speed=p.speed*Math.max(.55,height/850);const length=p.length*(1+bass*.38);const lean=vx/speed*length;ctx.strokeStyle=light?'#7186a5':'#c6d6ee';ctx.lineWidth=p.size*(1+bass*.25);ctx.beginPath();ctx.moveTo(p.x-lean,p.y-length);ctx.lineTo(p.x,p.y);ctx.stroke();if(p.splash>0){const t=1-p.splash/.23;ctx.globalAlpha=p.alpha*(1-t);ctx.lineWidth=.7;ctx.beginPath();ctx.ellipse(p.splashX,height-3,2+t*7,1+t*1.6,0,0,Math.PI*2);ctx.stroke()}}else{ctx.fillStyle=light?'#806475':'#e8d5de';ctx.font=(p.size*(1+bass*.40)).toFixed(1)+'px Arial,sans-serif';ctx.fillText('❅',p.x,p.y)}}ctx.globalAlpha=1}
function tick(now){frame=0;if(!allowed()){stop();return}const dt=last===null?0:clamp(now-last,0,50);last=now;const target=pointer===null?0:windTarget(pointer,width);wind=easeWind(wind,target,dt);const energy=root.dataset.reactiveWeather==='true'?(window.ngpSiteMusic?.bass?.()||0):0;bass+=(energy-bass)*(1-Math.exp(-dt/(energy>bass?28:120)));draw(dt);frame=requestAnimationFrame(tick)}
function stop(){if(frame)cancelAnimationFrame(frame);frame=0;last=null;pointer=null;wind=0;bass=0}
function sync(){if(!allowed()){stop();layer.removeAttribute('data-canvas-weather');return}resize();configure();if(!frame){draw(0);layer.dataset.canvasWeather='true';frame=requestAnimationFrame(tick)}}
window.addEventListener('pointermove',e=>{if(e.pointerType!=='touch'&&allowed())pointer=e.clientX},{passive:true});
document.addEventListener('pointerout',e=>{if(!e.relatedTarget)pointer=null},{passive:true});
window.addEventListener('blur',()=>{pointer=null});
window.addEventListener('resize',sync,{passive:true});
document.addEventListener('visibilitychange',sync);window.addEventListener('pageshow',sync);
const observer=new MutationObserver(sync);observer.observe(root,{attributes:true,attributeFilter:['data-weather','data-snow-density','data-theme']});observer.observe(document.body,{attributes:true,attributeFilter:['data-page','data-game-active']});sync();
})();