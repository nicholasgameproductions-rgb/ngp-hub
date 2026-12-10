(function(){
'use strict';
const root=document.documentElement,layer=document.querySelector('.ngp-weather');
if(!layer)return;
function clamp(n,min,max){return Math.max(min,Math.min(max,n))}
function windTarget(x,width,velocity){const position=clamp((x/Math.max(1,width)-.5)*2,-1,1);return clamp(position*.82+clamp(velocity/1400,-1,1)*.42,-1,1)}
function easeWind(current,target,dt){return current+(target-current)*(1-Math.exp(-dt/180))}
function wrap(x,width){const margin=75,span=width+margin*2;return ((x+margin)%span+span)%span-margin}
const snow=[...layer.querySelectorAll('.snowfall')],rain=[...layer.querySelectorAll('.drop')];
const particles=[...snow,...rain].map(el=>({el,base:parseFloat(el.style.getPropertyValue('--x'))/100||0,offset:0,rain:el.classList.contains('drop')}));
let frame=0,last=0,wind=0,pointer=null,gust=0,previous=null,viewport=Math.max(1,innerWidth);
function allowed(){return !document.hidden&&root.dataset.weather!=='off'&&!(document.body.dataset.page==='play'&&document.body.dataset.gameActive==='true')}
function schedule(){if(!frame&&allowed())frame=requestAnimationFrame(tick)}
function stop(){if(frame)cancelAnimationFrame(frame);frame=0;last=0;pointer=null;previous=null;gust=0;wind=0;layer.style.setProperty('--wind-angle','0deg')}
function tick(now){frame=0;if(!allowed()){stop();return}
 if(!last)last=now;const dt=clamp(now-last,0,50);last=now;
 const width=Math.max(1,innerWidth);if(width!==viewport){for(const p of particles)p.offset*=width/viewport;viewport=width}
 gust*=Math.exp(-dt/240);
 const target=pointer===null?0:windTarget(pointer,width,gust);
 wind=easeWind(wind,target,dt);if(Math.abs(wind)<.002&&Math.abs(target)<.002)wind=0;
 const isRain=root.dataset.weather==='rain',heavy=root.dataset.snowDensity==='high';
 const count=isRain?(width<=650?(heavy?72:48):(heavy?120:80)):(heavy?24:12);
 const list=isRain?particles.slice(snow.length,snow.length+count):particles.slice(0,count);
 // Wind changes horizontal velocity, not just the position of particles near the cursor.
 // Rain keeps falling while the streak angle matches the wind. The parent carries its splash too.
 const speed=wind*(isRain?Math.min(350,innerHeight*.44):86);
 for(const p of list){const base=p.base*width;p.offset=wrap(base+p.offset+speed*dt/1000,width)-base;p.el.style.translate=p.offset.toFixed(2)+'px 0px'}
 if(isRain)layer.style.setProperty('--wind-angle',(-Math.atan2(speed,Math.max(240,innerHeight*.82))*180/Math.PI).toFixed(2)+'deg');
 if(pointer!==null||wind!==0)schedule();else last=0;
}
window.addEventListener('pointermove',e=>{if(e.pointerType==='touch'||!allowed())return;const now=performance.now();if(previous){const dt=now-previous.time;if(dt>0&&dt<180)gust=clamp((e.clientX-previous.x)*1000/dt,-2200,2200)}pointer=e.clientX;previous={x:e.clientX,time:now};schedule()},{passive:true});
function leave(){pointer=null;previous=null;gust=0;schedule()}
document.addEventListener('pointerout',e=>{if(!e.relatedTarget)leave()},{passive:true});
window.addEventListener('blur',leave);
window.addEventListener('resize',schedule,{passive:true});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();else schedule()});
const observer=new MutationObserver(()=>{if(allowed())schedule();else stop()});
observer.observe(root,{attributes:true,attributeFilter:['data-weather','data-snow-density']});
observer.observe(document.body,{attributes:true,attributeFilter:['data-page','data-game-active']});
})();