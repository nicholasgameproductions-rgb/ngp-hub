(() => {
'use strict';
const $=id=>document.getElementById(id), root=document.documentElement, audio=$('profileAudio');
const catalog=new Map((window.NGP_HUB_TRACKS||[]).map(t=>[t.id,t]));
if(!catalog.has('track-145'))catalog.set('track-145',{id:'track-145',title:'i love u. - slowed + reverb - wiv',file:'track-145.ogg'});
const slugPattern=/^[a-z0-9][a-z0-9_-]{2,23}$/,keyPattern=/^[a-f0-9]{64}$/;
const pathUser=location.pathname.match(/^\/([a-z0-9][a-z0-9_-]{2,23})\/?$/i)?.[1];
const requested=((pathUser&&pathUser.toLowerCase()!=='profiles'?pathUser:'')||new URLSearchParams(location.search).get('u')||'').toLowerCase();
let account=null,authMode='login',authBusy=false;
let saved=null,avatar='',background='',playlist=[],index=0,busy=false,uploading=0;
let context,analyser,bins,peak=.03,previous=0,pulse=0,sampleTime=0;
audio.volume=.25;
function unlock(){
  try{
    const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
    if(!context){
      context=new AC();analyser=context.createAnalyser();analyser.fftSize=1024;analyser.smoothingTimeConstant=.1;
      bins=new Float32Array(analyser.frequencyBinCount);
      const source=context.createMediaElementSource(audio);source.connect(analyser);analyser.connect(context.destination);
    }
    if(context.state!=='running')context.resume().catch(()=>{});
  }catch{}
}
window.ngpSiteMusic={bass(){
  if(!analyser||context.state!=='running'||audio.paused||audio.muted||!audio.volume)return 0;
  const now=context.currentTime,dt=Math.min(.1,now-sampleTime||.016);if(dt<.012)return pulse;sampleTime=now;
  analyser.getFloatFrequencyData(bins);
  let sum=0,n=0;for(let i=1;i<Math.min(bins.length,Math.ceil(250*analyser.fftSize/context.sampleRate));i++){sum+=Number.isFinite(bins[i])?10**(bins[i]/10):0;n++;}
  const energy=Math.sqrt(sum/Math.max(n,1));peak=Math.max(.0003,energy,peak*Math.exp(-dt/2));
  const gain=energy/peak,rise=Math.max(0,energy-previous)/Math.max(.0003,previous);previous=energy;
  pulse=Math.max(energy>.00004?Math.min(1,gain*.35+rise*.8):0,pulse*Math.exp(-dt/.18));return pulse;
}};
for(const id of ['song1','song2'])for(const t of catalog.values()){
  const option=document.createElement('option');option.value=t.id;option.textContent=t.title;$(id).append(option);
}
const status=(text,editing=true)=>$(editing?'formStatus':'publicStatus').textContent=text;
const editKey=slug=>{try{return localStorage.getItem('ngp-profile-key:'+slug)||'';}catch{return '';}};
function shareURL(slug){return location.origin+'/'+encodeURIComponent(slug);}
async function api(slug,method='GET',data,key,op=''){
  const headers={};if(data)headers['Content-Type']='application/json';if(key)headers.Authorization='Bearer '+key;
  const response=await fetch('/api/profiles/'+encodeURIComponent(slug)+op,{method,credentials:'same-origin',headers,body:data?JSON.stringify(data):undefined,cache:'no-store'});
  let result;try{result=await response.json();}catch{throw Error('Profile service unavailable.');}
  if(!response.ok)throw Error(result.error||'Request failed.');return result;
}
function setTrack(i,play=false){
  if(!playlist.length)return;
  index=(i+playlist.length)%playlist.length;
  const track=catalog.get(playlist[index]);
  audio.src='/api/audio/'+encodeURIComponent(track.file);audio.load();
  $('trackTitle').textContent=track.title;$('trackIndex').textContent=(index+1)+' / '+playlist.length;
  $('seek').value=0;$('time').textContent='0:00';
  for(const [i,button] of [...$('playlist').children].entries())button.setAttribute('aria-current',String(i===index));
  if(play){unlock();audio.play().catch(()=>status('Press Play to retry.',false));}
}
function setPlaylist(songs){
  const next=songs.filter(id=>catalog.has(id)).slice(0,2);
  if(JSON.stringify(next)===JSON.stringify(playlist))return;
  audio.pause();playlist=next;$('player').hidden=!playlist.length;$('playlist').replaceChildren();
  if(!playlist.length){audio.removeAttribute('src');audio.load();return;}
  for(const [i,id] of playlist.entries()){
    const b=document.createElement('button');b.type='button';b.textContent=(i+1)+'. '+catalog.get(id).title;
    b.addEventListener('click',()=>setTrack(i,true));$('playlist').append(b);
  }
  setTrack(0);
}
$('playSong').onclick=()=>{if(!playlist.length)return;if(audio.paused){unlock();audio.play().catch(()=>status('Audio unavailable. Try again.',false));}else audio.pause();};
$('nextSong').onclick=()=>setTrack(index+1,true);
audio.addEventListener('ended',()=>setTrack(index+1,true));
for(const event of ['play','pause','ended'])audio.addEventListener(event,()=>$('playSong').textContent=audio.paused?'Play':'Pause');
audio.addEventListener('timeupdate',()=>{const t=audio.currentTime||0;$('time').textContent=Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');$('seek').value=Number.isFinite(audio.duration)?Math.round(t/audio.duration*1000):0;});
audio.addEventListener('error',()=>{if(audio.getAttribute('src'))status('This track could not load. Try the other song.',false);});
$('seek').oninput=()=>{if(Number.isFinite(audio.duration))audio.currentTime=audio.duration*Number($('seek').value)/1000;};
$('volume').oninput=()=>audio.volume=Number($('volume').value)/100;
function safeLink(value){try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password?u.href:'';}catch{return '';}}
function display(p){
  root.style.setProperty('--accent',p.accent);root.style.setProperty('--bg',p.color);root.dataset.weather=p.weather;
  $('card').dataset.layout=p.layout;$('namePreview').textContent=p.name||'your name';$('handlePreview').textContent='@'+(p.slug||'username');
  $('bioPreview').textContent=p.bio||'';$('initial').textContent=(p.name||'?').slice(0,1).toUpperCase();
  $('avatarPreview').hidden=!p.avatar;$('initial').hidden=Boolean(p.avatar);
  if(p.avatar)$('avatarPreview').src=p.avatar;else $('avatarPreview').removeAttribute('src');
  $('wallpaper').style.backgroundImage=p.background?'url("'+p.background+'")':'none';
  $('linksPreview').replaceChildren();
  for(const item of p.links){const href=safeLink(item.url);if(!href||!item.label)continue;const a=document.createElement('a');a.href=href;a.target='_blank';a.rel='noopener noreferrer nofollow ugc';a.textContent=item.label;$('linksPreview').append(a);}
  setPlaylist(p.songs);
}
function collect(){
  const links=[...$('linkFields').children].map(row=>({label:row.querySelector('.link-label').value.trim(),url:row.querySelector('.link-url').value.trim()})).filter(l=>l.label||l.url);
  return {slug:$('slug').value.trim().toLowerCase(),name:$('name').value.trim(),bio:$('bio').value,accent:$('accent').value,color:$('color').value,layout:$('layout').value,weather:$('weather').value,avatar,background,songs:[$('song1').value,$('song2').value].filter(Boolean),links};
}
function preview(){display(collect());}
function addLink(label='',url=''){
  if($('linkFields').children.length>=6)return;
  const row=document.createElement('div');row.className='link-row';
  const a=document.createElement('input');a.className='link-label';a.placeholder='Label';a.maxLength=32;a.value=label;a.setAttribute('aria-label','Link label');
  const b=document.createElement('input');b.className='link-url';b.placeholder='https://';b.type='url';b.maxLength=400;b.value=url;b.setAttribute('aria-label','Link URL');
  const remove=document.createElement('button');remove.type='button';remove.textContent='×';remove.setAttribute('aria-label','Remove link');
  remove.onclick=()=>{row.remove();preview();};row.append(a,b,remove);$('linkFields').append(row);
}
function edit(open){
  $('editor').hidden=!open;document.querySelector('.profile-workspace').classList.toggle('editing',open);
  $('shareProfile').hidden=open||!saved;$('editProfile').hidden=open||!saved||account?.username!==saved.slug;$('reportProfile').hidden=open||!saved;
  $('cancel').hidden=!saved;$('deleteProfile').hidden=!saved||account?.username!==saved.slug;
  $('editorTitle').textContent=saved?'Edit your profile':'Create your profile';$('publish').textContent=saved?'Save changes':'Publish profile';
  $('slug').readOnly=Boolean(account);
  if(account&&!saved)$('slug').value=account.username;
  if(open&&saved){
    for(const id of ['slug','name','bio','accent','color','layout','weather'])$(id).value=saved[id];
    avatar=saved.avatar;background=saved.background;$('song1').value=saved.songs[0]||'';$('song2').value=saved.songs[1]||'';
    $('linkFields').replaceChildren();for(const link of saved.links)addLink(link.label,link.url);
  }
  if(!open&&saved)display(saved);else if(open)preview();
}
async function compress(file,maxSide,maxLength){
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>12000000)throw Error('Choose a PNG, JPEG or WebP image under 12 MB.');
  const bitmap=await createImageBitmap(file);
  try{
    const canvas=document.createElement('canvas'),scale=Math.min(1,maxSide/Math.max(bitmap.width,bitmap.height));
    canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
    canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
    for(let q=.86;q>=.26;q-=.12){const data=canvas.toDataURL('image/webp',q);if(data.length<=maxLength)return data;}
    throw Error('Image too detailed. Try a smaller image.');
  }finally{bitmap.close();}
}
for(const id of ['avatar','background'])$(id).onchange=async()=>{
  const file=$(id).files[0];if(!file)return;uploading++;$('publish').disabled=true;
  try{const data=await compress(file,id==='avatar'?360:1200,id==='avatar'?80000:200000);if(id==='avatar')avatar=data;else background=data;preview();status('Image ready.');}
  catch(e){status(e.message);}finally{uploading--;if(!uploading&&!busy)$('publish').disabled=false;$(id).value='';}
};
$('clearAvatar').onclick=()=>{avatar='';preview();};$('clearBackground').onclick=()=>{background='';preview();};
$('addLink').onclick=()=>addLink();$('profileForm').addEventListener('input',e=>{if(e.target.id!=='key'&&e.target.type!=='file')preview();});
$('profileForm').onsubmit=async e=>{
  e.preventDefault();if(busy||uploading)return;const p=collect();
  if(!slugPattern.test(p.slug)){status('Use 3–24 lowercase letters, numbers, underscores or hyphens.');return;}
  if(new Set(p.songs).size!==p.songs.length){status('Choose two different songs.');return;}
  if(p.links.some(l=>!l.label||!safeLink(l.url))){status('Each link needs a label and HTTPS address.');return;}
  if(!account||account.username!==p.slug){openAuth('register',p.slug);status('Sign up or log in to publish.');return;}
  busy=true;$('publish').disabled=true;
  try{
    const result=await api(p.slug,saved?'PUT':'POST',p);
    saved=result.profile;account.hasProfile=true;accountNav();history.replaceState(null,'',shareURL(saved.slug));document.title=saved.name+' / NGP';
    edit(false);status('Profile published. Copy your link to share it.',false);
  }catch(err){status(err.message);}finally{busy=false;$('publish').disabled=false;}
};
async function copy(value){if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(value);return;}throw Error('Clipboard unavailable');}
$('shareProfile').onclick=async()=>{try{await copy(shareURL(saved.slug));status('Profile link copied.',false);}catch{status(shareURL(saved.slug),false);}};
$('editProfile').onclick=()=>{if(account?.username===saved?.slug)edit(true);};$('cancel').onclick=()=>edit(false);
$('deleteProfile').onclick=async()=>{if(!saved||!confirm('Permanently delete this profile?'))return;try{await api(saved.slug,'DELETE');try{localStorage.removeItem('ngp-profile-key:'+saved.slug);}catch{}location.href='/profiles/';}catch(e){status(e.message);}};
$('reportProfile').onclick=async()=>{if(!saved||!confirm('Report this profile for review?'))return;try{await api(saved.slug,'POST',null,null,'/report');status('Report sent.',false);$('reportProfile').disabled=true;}catch(e){status(e.message,false);}};
$('enterProfile').onclick=()=>{ $('profileEntry').hidden=true;setTrack(0,true);$('playSong').focus({preventScroll:true}); };
$('enterQuietProfile').onclick=()=>{ $('profileEntry').hidden=true;$('shareProfile').focus({preventScroll:true}); };
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('profileEntry').hidden)$('enterQuietProfile').click();});
async function accountAPI(op,data){
 const r=await fetch('/api/account/'+op,{method:data===undefined?'GET':'POST',credentials:'same-origin',headers:data===undefined?{}:{'Content-Type':'application/json'},body:data===undefined?undefined:JSON.stringify(data),cache:'no-store'});
 const result=await r.json();if(!r.ok)throw Error(result.error||'Account service unavailable');return result;
}
function accountNav(){
 $('accountOpen').textContent=account?'Account':'Log in';
 $('accountHome').textContent=account?'Dashboard':'Create profile';
 $('accountHome').href='/profiles/';
 $('publicProfileLink').hidden=!account?.hasProfile;
 $('publicProfileLink').href=account?.hasProfile?shareURL(account.username):'/profiles/';
 $('logout').hidden=!account;
}
function openAuth(mode='login',username=''){
 if(authBusy)return;
 authMode=mode;$('authForm').hidden=false;$('recoveryCard').hidden=true;
 $('authTitle').textContent=mode==='register'?'Create account':mode==='recover'?'Reset password':mode==='password'?'Change password':'Log in';
 $('authSubmit').textContent=$('authTitle').textContent;
 $('authUser').value=username||account?.username||$('authUser').value;
 $('authUser').readOnly=mode==='password';
 $('authPassword').value='';$('confirmPassword').value='';$('currentPassword').value='';$('recoveryInput').value='';
 $('claimKey').value=mode==='register'?editKey($('authUser').value):'';
 $('confirmLabel').hidden=mode==='login';$('claimLabel').hidden=mode!=='register';$('recoveryLabel').hidden=mode!=='recover';$('currentLabel').hidden=mode!=='password';
 $('passwordLabel').textContent=mode==='login'?'Password':'New password (12+ characters)';
 $('authPassword').autocomplete=mode==='login'?'current-password':'new-password';
 $('authStatus').textContent='';authPreview();
 if(!$('accountDialog').open)$('accountDialog').showModal();
}
$('accountOpen').onclick=()=>openAuth(account?'password':'login',account?.username||$('slug').value||requested);
$('loginTab').onclick=()=>openAuth('login');$('registerTab').onclick=()=>openAuth('register');$('recoverTab').onclick=()=>openAuth('recover');
$('authClose').onclick=()=>{if(!authBusy)$('accountDialog').close();};
function authPreview(){const name=$('authUser').value.trim().toLowerCase();$('authURL').textContent=authMode==='register'&&slugPattern.test(name)?shareURL(name):'';}
$('authUser').addEventListener('input',authPreview);
$('authUser').addEventListener('change',()=>{if(authMode==='register'&&!$('claimKey').value)$('claimKey').value=editKey($('authUser').value.trim().toLowerCase());});
function afterAuth(){
 $('accountDialog').close();$('recoveryOutput').value='';
 if(account.hasProfile){if(saved?.slug===account.username){edit(false);return;}location.href='/profiles/';return;}
 if(saved&&saved.slug!==account.username){location.href='/profiles/';return;}
 $('slug').value=account.username;$('slug').readOnly=true;
 if($('editor').hidden)edit(true);else preview();
 status('Account ready. Publish your profile when you are done.');
}
$('authForm').onsubmit=async e=>{
 e.preventDefault();if(authBusy)return;
 if(authMode!=='login'&&$('authPassword').value!==$('confirmPassword').value){$('authStatus').textContent='Passwords do not match.';return;}
 authBusy=true;$('authSubmit').disabled=true;
 try{
  const data={username:$('authUser').value.trim().toLowerCase(),password:$('authPassword').value};
  if(authMode==='register')data.editKey=$('claimKey').value.trim();
  if(authMode==='recover')data.recovery=$('recoveryInput').value.trim();
  if(authMode==='password')data.current=$('currentPassword').value;
  const result=await accountAPI(authMode,data);
  account={username:result.username,hasProfile:result.hasProfile};accountNav();
  $('authPassword').value='';$('confirmPassword').value='';$('currentPassword').value='';$('claimKey').value='';$('recoveryInput').value='';
  if(result.recovery){$('recoveryOutput').value=result.recovery;$('authForm').hidden=true;$('recoveryCard').hidden=false;$('recoveryStatus').textContent='';$('copyRecovery').focus();}
  else afterAuth();
 }catch(e){$('authStatus').textContent=e.message;}finally{authBusy=false;$('authSubmit').disabled=false;}
};
$('copyRecovery').onclick=async()=>{try{await copy($('recoveryOutput').value);$('recoveryStatus').textContent='Copied. Keep this private.';}catch{$('recoveryOutput').select();$('recoveryStatus').textContent='Copy the selected key manually.';}};
$('finishAuth').onclick=afterAuth;
$('accountDialog').addEventListener('cancel',e=>{if(authBusy||!$('recoveryCard').hidden)e.preventDefault();});
$('logout').onclick=async()=>{try{await accountAPI('logout',{});location.href='/profiles/';}catch(e){status(e.message,false);}};
async function start(){
 try{const session=await accountAPI('me');if(session.username)account=session;}catch{}
 accountNav();
 if(requested){
  if(!slugPattern.test(requested)){status('Invalid username.',false);return;}
  try{saved=(await api(requested)).profile;document.title=saved.name+' / NGP';edit(false);if(saved.songs.length&&account?.username!==saved.slug){$('entryProfileName').textContent=saved.name;$('profileEntry').hidden=false;$('enterProfile').focus({preventScroll:true});}}catch(e){$('namePreview').textContent='Profile unavailable';$('bioPreview').textContent='';status(e.message,false);}
 }else if(account?.hasProfile){try{saved=(await api(account.username)).profile;edit(true);}catch(e){status(e.message,false);}}
 else{edit(true);addLink();preview();}
}
start();
})();
