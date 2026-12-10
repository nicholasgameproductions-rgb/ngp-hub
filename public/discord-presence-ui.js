(() => {
'use strict';
const el=(tag,text,cls)=>{const x=document.createElement(tag);if(text)x.textContent=text;if(cls)x.className=cls;return x;};
function button(text,fn){const b=el('button',text);b.type='button';b.onclick=async()=>{b.disabled=true;try{await fn();}finally{b.disabled=false;}};return b;}
window.ngpDiscordLink={render(container,status,get,post,initial){
 let state=initial,version=0;const marker=document.createComment('discord-link');container.append(marker);
 async function refresh(){const seq=++version;const d=await get('status');if(seq===version&&marker.parentNode===container){state=d;draw();void update();}}
 async function run(fn){status.textContent='';try{await fn();}catch(e){status.textContent=e.message||'Discord connection unavailable.';}}
 function draw(){
  if(marker.parentNode!==container)return;container.replaceChildren(marker);const p=el('p',state.linked?'Discord connected. Your public status, game name and Spotify activity can appear on your page.':'Connect your Discord account to display your live status, game name and Spotify activity.');container.append(p);
  const help=el('a','Join the Lanyard server');help.href='https://discord.com/servers/819285379982557265';help.target='_blank';help.rel='noopener noreferrer';container.append(help);
  if(state.linked){container.append(el('p','Connected Discord ID: '+state.linked,'muted'),button('Disconnect',()=>run(async()=>{await post('unlink',{});await refresh();status.textContent='Disconnected.';})));return;}
  const input=el('input');input.placeholder='Discord user ID';input.inputMode='numeric';input.maxLength=20;input.setAttribute('aria-label','Discord user ID');if(state.pending)input.value=state.pending.discord_id;
  const field=el('label','Your Discord user ID');field.append(input);container.append(field,button('Start verification',()=>run(async()=>{await post('begin',{id:input.value.trim()});await refresh();})));
  container.append(el('p','Enable Developer Mode in Discord, then copy your own user ID. The verification command is public and expires after 10 minutes.','muted'));
  if(state.pending){const cmd='/set key:ngp_verify value:'+state.pending.code;const code=el('code',cmd,'discord-verify-code');container.append(el('p','Run this command in the Lanyard server to confirm you control that Discord account.'),code,button('Copy command',()=>run(async()=>{await navigator.clipboard.writeText(cmd);status.textContent='Copied.';})),button('Verify connection',()=>run(async()=>{await post('verify',{});await refresh();status.textContent='Connected. You can remove the verification key with /del key:ngp_verify.';})));}
 }
 draw();
}};
const labels={online:'Online',idle:'Idle',dnd:'Do not disturb',offline:'Offline'};
let slug='',busy=false;
const panels=[...document.querySelectorAll('[data-discord-presence]')];
async function update(){
 if(busy||document.hidden||!panels.length)return;busy=true;
 try{for(const panel of panels){
  const target=panel.dataset.discordPresence==='home'?'home':slug;if(!target||(target==='home'&&document.body.dataset.page!=='home'))continue;
  try{const r=await fetch('/api/account/features/discord-public?profile='+encodeURIComponent(target),{cache:'no-store',signal:AbortSignal.timeout(7000)});if(!r.ok)throw Error();const d=await r.json();if(panel.dataset.discordPresence==='profile'&&target!==slug)continue;panel.hidden=!d.linked;if(!d.linked)continue;const p=d.presence;panel.dataset.status=p?.status||'unavailable';panel.querySelector('[data-discord-state]').textContent=p?labels[p.status]||'Unavailable':'Unavailable';panel.querySelector('[data-discord-name]').textContent=p?.username||'Discord activity';panel.querySelector('[data-discord-activity]').textContent=p?.activity?(p.activity.type==='listening'?'Listening to ':'Playing ')+p.activity.name:'';panel.querySelector('[data-discord-detail]').textContent=p?.activity?.detail||'';
  }catch{if(!panel.hidden){panel.dataset.status='unavailable';panel.querySelector('[data-discord-state]').textContent='Unavailable';panel.querySelector('[data-discord-activity]').textContent='';panel.querySelector('[data-discord-detail]').textContent='';}}
 }}finally{busy=false;}
}
document.addEventListener('ngp-profile-ready',e=>{slug=e.detail.slug||'';void update();});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void update();});if(panels.length){void update();setInterval(()=>void update(),30000);}
})();
