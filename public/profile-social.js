(() => {
'use strict';
const $=id=>document.getElementById(id), dialog=$('featureDialog'), content=$('featureContent'), status=$('featureStatus');
let me='',slug='',profile=null,active='settings',presence=false,heartbeatBusy=false;
const req=async(op,data)=>{const r=await fetch('/api/account/features/'+op,{method:data===undefined?'GET':'POST',headers:data===undefined?{}:{'Content-Type':'application/json'},body:data===undefined?undefined:JSON.stringify(data),cache:'no-store'});const d=await r.json();if(!r.ok)throw Error(d.error||'Unavailable');return d;};
const node=(tag,text,cls)=>{const el=document.createElement(tag);el.textContent=text||'';if(cls)el.className=cls;return el;};
function button(label,fn){const b=node('button',label);b.type='button';b.onclick=async()=>{b.disabled=true;try{await fn();}catch(e){status.textContent=e.message;}finally{b.disabled=false;}};return b;}
function row(label,detail){const el=node('div','','feature-row');el.append(node('strong',label),node('small',detail||''));return el;}
function check(label,value){const l=node('label','','feature-check'),i=document.createElement('input');i.type='checkbox';i.checked=value;l.append(i,document.createTextNode(label));return [l,i];}
async function show(tab){
 active=tab;status.textContent='Loading…';content.replaceChildren();for(const b of document.querySelectorAll('[data-feature]'))b.setAttribute('aria-pressed',String(b.dataset.feature===tab));
 try{const d=await req(tab);if(active!==tab)return;status.textContent='';
 if(tab==='settings'){const [l,p]=check('Show online and listening status',d.presence),[l2,f]=check('Allow friend requests',d.requests);content.append(l,l2,button('Save settings',async()=>{await req('settings',{presence:p.checked,requests:f.checked});presence=p.checked;status.textContent='Saved.';void beat();}));}
 if(tab==='security'){content.append(node('p',d.sessions.length+' active session(s).'));for(const s of d.sessions)content.append(row(s.current?'This device':'Other session','Expires '+new Date(s.expires).toLocaleString()));content.append(button('Sign out other devices',async()=>{if(confirm('Sign out all other sessions?')){await req('security/revoke',{});await show(tab);}}),button('Change password',()=>{dialog.close();$('accountOpen').click();}));}
 if(tab==='analytics'){content.append(row('Profile views',$('profileViewCount').textContent),node('h3','Link clicks (last 90 days)'));for(const x of d.clicks)content.append(row(x.url,String(x.count)));if(!d.clicks.length)content.append(node('p','No clicks recorded yet.'));content.append(node('h3','Daily link clicks'));for(const x of d.daily)content.append(row(new Date(x.day*86400000).toISOString().slice(0,10),String(x.count)));}
 if(tab==='friends'){const input=document.createElement('input');input.placeholder='Username';input.maxLength=24;content.append(input,button('Send request',async()=>{await req('friends',{username:input.value.trim().toLowerCase().replace(/^@/,''),action:'request'});await show(tab);}));
 for(const x of d.friends){const line=row('@'+x.username,x.state==='accepted'?(x.online?(x.track?'Listening to '+x.track:'Online'):'Offline'):(x.incoming?'Incoming request':'Request sent'));const a=node('a','Open profile');a.href='/'+encodeURIComponent(x.username);line.append(a);if(x.state==='pending'&&x.incoming)line.append(button('Accept',async()=>{await req('friends',{username:x.username,action:'accept'});await show(tab);}));line.append(button(x.state==='accepted'?'Remove':'Cancel',async()=>{await req('friends',{username:x.username,action:'remove'});await show(tab);}));content.append(line);}}
 }catch(e){if(active===tab)status.textContent=e.message;}
}
$('socialSettings').onclick=()=>{dialog.showModal();void show('settings');};$('closeFeatures').onclick=()=>dialog.close();for(const b of document.querySelectorAll('[data-feature]'))b.onclick=()=>show(b.dataset.feature);
async function beat(){if(!me||!presence||heartbeatBusy||document.hidden)return;heartbeatBusy=true;try{await req('heartbeat',{track:$('profileAudio').paused?'':$('trackTitle').textContent.slice(0,100)});}catch{}finally{heartbeatBusy=false;}}
async function updateProfile(){if(!slug)return;try{const r=await fetch('/api/profiles/'+encodeURIComponent(slug)+'/social',{cache:'no-store'});if(!r.ok)return;profile=await r.json();$('userBadges').replaceChildren(...profile.badges.map(x=>node('span',x,'profile-badge')));$('userBadges').hidden=!profile.badges.length;$('userPresence').hidden=!profile.online;$('userPresence').textContent=profile.online?(profile.track?'Listening to '+profile.track:'Online'):'';
 const b=$('friendProfile');b.hidden=!me||me===slug||(!profile.canRequest&&!profile.relationship);const rel=profile.relationship;b.textContent=rel?.state==='accepted'?'Friends':rel?.state==='pending'?(rel.sender===me?'Request sent':'Accept request'):'Add friend';
 }catch{}}
$('friendProfile').onclick=async()=>{try{const rel=profile?.relationship;if(rel?.state==='accepted'||(rel?.state==='pending'&&rel.sender===me))return;await req('friends',{username:slug,action:rel?'accept':'request'});await updateProfile();}catch(e){$('publicStatus').textContent=e.message;}};
document.addEventListener('ngp-account',async e=>{me=e.detail.username||'';presence=false;if(me){try{presence=(await req('settings')).presence;}catch{}void beat();}void updateProfile();});
document.addEventListener('ngp-profile-ready',e=>{slug=e.detail.slug;void updateProfile();});
setInterval(()=>{void beat();if(!document.hidden)void updateProfile();},30000);for(const type of ['play','pause','ended'])$('profileAudio').addEventListener(type,()=>void beat());
})();
