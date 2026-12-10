(function(){
'use strict';
const root=document.documentElement,layer=document.querySelector('.ngp-weather');
if(!layer)return;
const snow=[...layer.querySelectorAll('.snowfall')],rain=[...layer.querySelectorAll('.rain-streak')];
const states=new Map([...snow,...rain].map(el=>[el,{x:0,y:0}]));
let pointer=null,frame=0,last=0,mode='';
function force(dx,dy,radius,power){const distance=Math.hypot(dx,dy);if(distance>=radius)return {x:0,y:0};const angle=distance<.01?-Math.PI/2:Math.atan2(dy,dx);const amount=power*(1-distance/radius)**2;return {x:Math.cos(angle)*amount,y:Math.sin(angle)*amount}}
function allowed(){return !document.hidden&&root.dataset.weather!=='off'&&!(document.body.dataset.page==='play'&&document.body.dataset.gameActive==='true')}
function clear(){for(const [el,s] of states){if(s.x||s.y){s.x=s.y=0;el.style.removeProperty('translate')}}}
function stop(){if(frame)cancelAnimationFrame(frame);frame=0;last=0;clear()}
function schedule(){if(!frame&&allowed())frame=requestAnimationFrame(tick)}
function tick(now){frame=0;if(!allowed()){stop();return}if(now-last<30){schedule();return}last=now;
 const current=root.dataset.weather==='rain'?'rain':'snow';
 if(mode!==current){clear();mode=current}
 const heavy=root.dataset.snowDensity==='high',small=innerWidth<=650;
 const nodes=current==='snow'?snow.slice(0,heavy?24:12):rain.slice(0,small?(heavy?72:48):(heavy?120:80));
 const active=new Set(nodes),writes=[];let settling=false;
 // Read positions first; write offsets afterward. Independent CSS translate never replaces the falling animation.
 for(const el of nodes){const s=states.get(el);let target={x:0,y:0};
  if(pointer){const rect=el.getBoundingClientRect();const x=rect.left+rect.width/2-s.x,y=rect.top+rect.height/2-s.y;
   if(rect.width&&rect.height){target=force(x-pointer.x,y-pointer.y,current==='snow'?145:105,current==='snow'?95:70);if(current==='rain')target.y*=.35}}
  const x=s.x+(target.x-s.x)*.28,y=s.y+(target.y-s.y)*.28;
  const nx=Math.abs(x)<.12?0:x,ny=Math.abs(y)<.12?0:y;
  if(nx!==s.x||ny!==s.y){s.x=nx;s.y=ny;writes.push([el,nx,ny])}if(nx||ny)settling=true;
 }
 for(const [el,s] of states)if(!active.has(el)&&(s.x||s.y)){s.x=s.y=0;writes.push([el,0,0])}
 for(const [el,x,y] of writes){if(x||y)el.style.translate=x.toFixed(2)+'px '+y.toFixed(2)+'px';else el.style.removeProperty('translate')}
 if(pointer||settling)schedule();
}
function leave(){pointer=null;schedule()}
window.addEventListener('pointermove',e=>{if(e.pointerType==='touch')return;pointer={x:e.clientX,y:e.clientY};schedule()},{passive:true});
document.addEventListener('pointerout',e=>{if(!e.relatedTarget)leave()},{passive:true});
window.addEventListener('blur',()=>{pointer=null;stop()});
document.addEventListener('visibilitychange',()=>{if(document.hidden){pointer=null;stop()}else schedule()});
const observer=new MutationObserver(()=>{if(allowed())schedule();else{pointer=null;stop()}});
observer.observe(root,{attributes:true,attributeFilter:['data-weather','data-snow-density']});
observer.observe(document.body,{attributes:true,attributeFilter:['data-page','data-game-active']});
})();