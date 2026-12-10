
(function(){
'use strict';
const $=id=>document.getElementById(id), audio=$('musicAudio');

// make it sound like normal music when you're on the tab
// muffled when u tab out (sounds way better)
function createFocusAudio(audio, doc, win) {
  const AudioContext = win.AudioContext || win.webkitAudioContext;
  if (!AudioContext) return { unlock() {}, sync() {} };

  audio.crossOrigin = 'anonymous';
  let context, dry, wet, analyser, bins, attached = false, lastAway;
  let focused = doc.hasFocus();
  let floor = 0, previous = 0, pulse = 0, lastSample = 0, lastBeat = -1;
  let wave, spectrum, peak = .012, previousRaw = 0, averageRaw = 0, lastSignal = 0, lastFlux = 0;
  let previousBands = new Float32Array(3);

  function away() {
    return doc.hidden || !focused;
  }

  function fade(param, value) {
    const now = context.currentTime;
    if (typeof param.cancelAndHoldAtTime === 'function') {
      param.cancelAndHoldAtTime(now);
    } else {
      param.cancelScheduledValues(now);
    }
    param.setTargetAtTime(value, now, 0.18);
  }

  function sync() {
    if (!attached) return;
    const next = away();
    if (next === lastAway) return;
    lastAway = next;
    fade(dry.gain, next ? 0 : 1);
    fade(wet.gain, next ? 0.72 : 0);
  }

  function connect() {
    if (attached || context.state !== 'running') return;
    dry = context.createGain();
    wet = context.createGain();
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 780;
    filter.Q.value = 0.707;
    lastAway = away();
    dry.gain.value = lastAway ? 0 : 1;
    wet.gain.value = lastAway ? 0.72 : 0;
    const source = context.createMediaElementSource(audio);
    if (typeof context.createAnalyser === 'function') {
      analyser = context.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.08;
      analyser.minDecibels = -100;
      analyser.maxDecibels = -5;
      bins = new Uint8Array(analyser.frequencyBinCount);
      wave = new Float32Array(analyser.fftSize);
      spectrum = new Float32Array(analyser.frequencyBinCount);
      source.connect(analyser);
      analyser.connect(dry);
      analyser.connect(filter);
    } else {
      source.connect(dry);
      source.connect(filter);
    }
    filter.connect(wet);
    dry.connect(context.destination);
    wet.connect(context.destination);
    attached = true;
  }

  function unlock() {
    try {
      if (!context) context = new AudioContext();
      if (context.state === 'running') connect();
      else context.resume().then(connect).catch(() => {});
    } catch {}
  }

  doc.addEventListener('visibilitychange', () => {
    focused = doc.hasFocus();
    sync();
  });
  win.addEventListener('blur', () => { focused = false; sync(); });
  win.addEventListener('focus', () => {
    focused = true;
    sync();
    if (context && context.state !== 'running') unlock();
  });
  doc.addEventListener('pointerdown', unlock, true);
  doc.addEventListener('keydown', unlock, true);
  audio.addEventListener('playing', unlock);
  // read the actual music not how far the song is in
  // silence is NOT a beat bro
  function bass() {
    if (!analyser || context.state !== 'running' || audio.paused || audio.muted || audio.volume === 0) {
      floor = previous = pulse = lastSample = previousRaw = averageRaw = 0;
      peak = .012; lastBeat = -1; lastSignal = lastFlux = 0; previousBands.fill(0);
      return 0;
    }
    const now = context.currentTime;
    const dt = lastSample ? Math.max(0, Math.min(.15, now-lastSample)) : .025;
    if(lastSample && dt < .012) return pulse;
    lastSample = now;
    const floatFFT = typeof analyser.getFloatFrequencyData === 'function';
    if(floatFFT) analyser.getFloatFrequencyData(spectrum);
    else analyser.getByteFrequencyData(bins);
    const hz = (context.sampleRate || 48000) / analyser.fftSize;
    // float dB bc the other one was clipping like crazy
    // split the frequencies so the kick doesn't just disappear
    // in songs with bass that never stops
    const bands = [0,0,0], counts = [0,0,0];
    let kick = 0;
    for(let i=Math.max(1,Math.floor(25/hz));i<=Math.min(bins.length-1,Math.ceil(5500/hz));i++) {
      const db = floatFFT ? spectrum[i] : -100 + 95*bins[i]/255;
      const amplitude = Number.isFinite(db) && db > -100 ? Math.pow(10,db/20) : 0;
      const band = i*hz<180 ? 0 : i*hz<1000 ? 1 : 2;
      bands[band] += amplitude*amplitude;
      counts[band]++;
      if(band===0) kick=Math.max(kick,amplitude);
    }
    let flux=0;
    for(let i=0;i<3;i++) {
      bands[i]=Math.sqrt(bands[i]/Math.max(1,counts[i]));
      flux+=Math.max(0,bands[i]-previousBands[i])*(i===0?1:i===1?.65:.4);
      previousBands[i]=bands[i];
    }
    let rms=0;
    if(typeof analyser.getFloatTimeDomainData === 'function') {
      analyser.getFloatTimeDomainData(wave);
      for(let i=0;i<wave.length;i+=4) rms += wave[i]*wave[i];
      rms=Math.sqrt(rms/Math.ceil(wave.length/4));
    }
    const raw = bands[0]*.4 + kick*.27 + bands[1]*.15 + bands[2]*.06 + rms*.12;
    lastFlux=flux;
    if(raw>.000025)lastSignal=now;
    if(raw < .000025) {
      pulse *= Math.exp(-dt/.12);
      previousRaw = previous = 0;
      averageRaw *= Math.exp(-dt/.6);
      return pulse < .01 ? 0 : pulse;
    }
    // detect the kick BEFORE normalizing
    // otherwise the louder songs somehow do absolutely nothing
    const rawRise = Math.max(0,raw-previousRaw);
    const relativeRise = rawRise/Math.max(.000025,averageRaw);
    const accent = Math.max(0,raw-averageRaw)/Math.max(.000025,averageRaw);
    averageRaw += (raw-averageRaw)*(1-Math.exp(-dt/.48));
    previousRaw = raw;
    peak = Math.max(.00008, raw, peak*Math.exp(-dt/.9));
    const normalized = Math.min(1, raw/peak);
    floor += (normalized-floor)*(1-Math.exp(-dt/.45));
    const rise = Math.max(0,normalized-previous);
    previous = normalized;
    const kickHit = relativeRise > .085 || (accent > .22 && relativeRise > .025) || rise > .055 || lastFlux > Math.max(.00004, averageRaw*.13);
    if(kickHit && now-lastBeat>.12) {
      pulse = 1;
      lastBeat=now;
    }
    const base = Math.min(.58,normalized*.38+Math.max(0,normalized-floor)*.6);
    pulse = Math.max(base,pulse*Math.exp(-dt/.21));
    return Math.min(1,pulse);
  }
  audio.addEventListener('pause', () => bass());
  return { unlock, sync, bass, ready: () => Boolean(attached && analyser && context.state === 'running'), hasSignal: () => Boolean(lastSignal && context.currentTime-lastSignal<1.5) };
}
const focusAudio = createFocusAudio(audio, document, window);
// weather asks for the audio data when it needs it
// no more random timer nonsense eating the input
function weatherBeat() {
  return focusAudio.bass?.() || 0;
}

const read=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}};
const put=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
const notify=t=>{try{toast(t)}catch{}};
const owner='nicholasgameproductions-rgb', repo=owner+'/ngpclientfr';
const urls=file=>['/api/audio/'+encodeURIComponent(file),'https://cdn.jsdelivr.net/gh/'+repo+'@main/music/'+encodeURIComponent(file),'https://'+owner+'.github.io/ngpclientfr/music/'+encodeURIComponent(file),'https://raw.githubusercontent.com/'+repo+'/main/music/'+encodeURIComponent(file)];
const catalog=Array.isArray(window.NGP_HUB_TRACKS)?window.NGP_HUB_TRACKS:[];
const night=catalog.find(t=>t.id==='track-124')||{id:'track-124',title:'Nightcrawler - Instrumental Slowed - fam0uz',file:'track-124.m4a'};
const tracks=[{...night,intro:true,urls:urls(night.file)},{id:'intro-wiv',title:'i love u. - slowed + reverb - wiv',intro:true,urls:['/api/intro-audio?v=26',...urls('track-145.ogg')]},...catalog.filter(t=>!['track-124','track-145'].includes(t.id)&&!['track-124.m4a','track-145.ogg'].includes(t.file)).map(t=>({...t,urls:urls(t.file)}))];
const saved=read('ngp-hub-music',{})||{};
const durations=read('ngp-track-durations',{})||{};
const favorites=new Set(Array.isArray(saved.favorites)?saved.favorites:[]);
let recent=read('ngp-recent-music',[]);if(!Array.isArray(recent))recent=[];
let index=0, source=0, loaded=-1, generation=0, intent=false, switching=false, failed=false, advancing=false, playRequest=0;
let shuffle=saved.shuffle!==false, repeat='all', filter='all', sort='original', bag=[], played=[], sleepUntil=0, pendingPosition=null;
let upcoming=(Array.isArray(saved.queue)?saved.queue:[]).map(id=>tracks.findIndex(t=>t.id===id)).filter(i=>i>=0).slice(0,100);
const requested=new URL(location.href).searchParams.get('track');
const explicit=tracks.findIndex(t=>t.id===requested);
if(explicit>=0)index=explicit;
// NIGHTCRAWLER THEN I LOVE U. unless u pick something else
let opening=explicit>=0?2:0;
audio.volume=Number.isFinite(saved.volume)?Math.min(1,Math.max(0,saved.volume)):.25;
audio.muted=saved.muted===true;
audio.playbackRate=[.75,1,1.25,1.5].includes(saved.rate)?saved.rate:1;
function parts(t){const s=t?.title||'Choose a track';if(t?.local)return[s,'Local audio'];const i=s.lastIndexOf(' - ');return i>=0?[s.slice(0,i),s.slice(i+3)]:[s,'']}
function fmt(n){return Number.isFinite(n)&&n>=0?Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0'):'0:00'}
function save(){put('ngp-hub-music',{id:tracks[index]?.id,volume:audio.volume,muted:audio.muted,rate:audio.playbackRate,shuffle,favorites:[...favorites],queue:upcoming.filter(i=>!tracks[i]?.local).map(i=>tracks[i]?.id).filter(Boolean)})}
function node(tag,cls,txt){const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n}
function button(cls,txt,label,fn){const b=node('button',cls,txt);b.type='button';b.setAttribute('aria-label',label);b.onclick=fn;return b}
function playLabel(id,paused){const b=$(id);b.textContent=paused?'▶':'Ⅱ';b.setAttribute('aria-label',paused?'Play':'Pause')}
function note(s){$('musicNote').textContent=s;$('homeAudioNote').textContent=s}
function syncVolume(){const percent=Math.round(audio.volume*100);$('musicVolume').value=$('dockVolume').value=$('homeVolume').value=percent;for(const prefix of ['home','dock']){$(prefix+'VolPercent').textContent=percent+'%';$(prefix+'VolumeShell').dataset.muted=String(audio.muted||percent===0);$(prefix+'VolToggle').setAttribute('aria-label',audio.muted?'Volume controls (muted)':'Volume controls ('+percent+'%)')}for(const id of ['homeMute','dockMute']){$(id).textContent=audio.muted?'unmute':'mute';$(id).setAttribute('aria-pressed',String(audio.muted));$(id).setAttribute('aria-label',audio.muted?'Unmute music':'Mute music')}}
function updateControls(){const t=tracks[index],p=parts(t),paused=audio.paused;
 $('trackTitle').textContent=p[0];$('trackArtist').textContent=p[1]||'NGP playlist';$('homeTrack').textContent=p[0];$('homeArtist').textContent=p[1]||'NGP playlist';$('dockTitle').textContent=p[0];$('dockArtist').textContent=p[1]||'NGP playlist';
 for(const id of ['playMusic','dockPlay','homePlay'])playLabel(id,paused&&!intent);
 $('playerState').textContent=failed?'Unavailable':!paused?'Playing':intent?'Loading…':'Paused';$('playDot').classList.toggle('active',!paused);
 $('shuffleMusic').setAttribute('aria-pressed',String(shuffle));$('shuffleMusic').textContent=shuffle?'Shuffle on':'Shuffle off';$('homeShuffle').setAttribute('aria-pressed',String(shuffle));$('homeShuffle').textContent=shuffle?'shuffle on':'shuffle off';$('homeMute').setAttribute('aria-label',audio.muted?'Unmute music':'Mute music');$('homeMute').setAttribute('aria-pressed',String(audio.muted));$('homeListening').textContent=paused?'music':'now playing';showNextPreview();$('repeatMusic').textContent=repeat==='one'?'Repeat one':repeat==='off'?'Repeat off':'Repeat all';$('repeatMusic').setAttribute('aria-pressed',String(repeat!=='off'));$('profileRepeat').textContent=repeat==='one'?'repeat one':repeat==='off'?'repeat off':'repeat all';
 $('favoriteMusic').setAttribute('aria-pressed',String(favorites.has(t.id)));$('favoriteMusic').textContent=favorites.has(t.id)?'Saved':'Save';$('homeFavorite').setAttribute('aria-pressed',String(favorites.has(t.id)));$('homeFavorite').textContent=favorites.has(t.id)?'saved':'save song';$('muteMusic').textContent=audio.muted?'Unmute':'Mute';$('muteMusic').setAttribute('aria-pressed',String(audio.muted));
 syncVolume();$('musicRate').value=String(audio.playbackRate);document.querySelector('.sound-bars')?.classList.toggle('playing',!paused);
 try{if('mediaSession'in navigator){navigator.mediaSession.metadata=new MediaMetadata({title:p[0],artist:p[1],album:'NGP Music'});navigator.mediaSession.playbackState=paused?'paused':'playing'}}catch{}
 for(const row of $('musicQueue').children){const i=Number(row.dataset.track);if(!Number.isInteger(i)||!tracks[i])continue;row.classList.toggle('current',i===index);row.querySelector('.track-number').textContent=i===index&&!paused?'Ⅱ':String(i+1).padStart(2,'0');row.querySelector('.track-select').setAttribute('aria-current',String(i===index));const f=row.querySelector('.track-save');f.textContent=favorites.has(tracks[i].id)?'★':'☆';f.setAttribute('aria-pressed',String(favorites.has(tracks[i].id)))}
 save();
}
function visibleTracks(){const q=$('musicSearch').value.trim().toLowerCase();let list=tracks.map((t,i)=>({t,i})).filter(({t})=>(filter==='all'||filter==='saved'&&favorites.has(t.id)||filter==='recent'&&recent.includes(t.id)||filter==='local'&&t.local)&&t.title.toLowerCase().includes(q));
 if(sort==='title')list.sort((a,b)=>parts(a.t)[0].localeCompare(parts(b.t)[0]));else if(sort==='artist')list.sort((a,b)=>parts(a.t)[1].localeCompare(parts(b.t)[1]));else if(filter==='recent')list.sort((a,b)=>recent.indexOf(a.t.id)-recent.indexOf(b.t.id));
 return list}
function drawLibrary(){const root=$('musicQueue');root.replaceChildren();const list=visibleTracks();$('musicCount').textContent=list.length+' / '+tracks.length;
 for(const {t,i} of list){const r=node('div','library-track');r.dataset.track=i;const p=parts(t);
 const n=button('track-number',String(i+1).padStart(2,'0'),'Play '+p[0],()=>i===index&&!audio.paused?pause():choose(i,true));const title=button('track-select','','Play '+p[0],()=>i===index&&!audio.paused?pause():choose(i,true));title.append(node('span','track-title',p[0]),node('span','track-artist',p[1]||'—'));
 const dur=node('span','track-time',Number.isFinite(durations[t.id])?fmt(durations[t.id]):'—');
 const f=button('track-action track-save',favorites.has(t.id)?'★':'☆','Save '+p[0],()=>toggleFavorite(i));const add=button('track-action','+','Queue '+p[0],()=>enqueue(i));f.title='Favorite';add.title='Add to queue';r.append(n,title,dur,f,add);root.append(r)}
 if(!list.length)root.append(node('p','notice','No matching tracks.'));
 updateControls();
}
function toggleFavorite(i){const t=tracks[i];if(!t)return;favorites.has(t.id)?favorites.delete(t.id):favorites.add(t.id);if(filter==='saved')drawLibrary();else updateControls()}
function setFilter(v){filter=v;for(const [id,val] of [['allMusic','all'],['savedMusic','saved'],['recentMusic','recent'],['localFilter','local']])$(id).setAttribute('aria-pressed',String(v===val));drawLibrary()}
function drawNext(){const root=$('nextList');root.replaceChildren();$('queueCount').textContent=upcoming.length?'('+upcoming.length+')':'';
 if(!upcoming.length)root.append(node('p','fine',shuffle?'No manual queue. Shuffle is on.':'No manual queue. Playlist order.'));
 upcoming.forEach((i,j)=>{if(!tracks[i])return;const r=node('div','next-entry'),c=node('div','next-controls');r.append(node('span','',parts(tracks[i])[0]));
 const up=button('text-button','↑','Move up',()=>{[upcoming[j-1],upcoming[j]]=[upcoming[j],upcoming[j-1]];drawNext()});up.disabled=j===0;
 const down=button('text-button','↓','Move down',()=>{[upcoming[j+1],upcoming[j]]=[upcoming[j],upcoming[j+1]];drawNext()});down.disabled=j===upcoming.length-1;
 c.append(up,down,button('text-button','×','Remove from queue',()=>{upcoming.splice(j,1);drawNext()}));r.append(c);root.append(r)});showNextPreview();save()}
function enqueue(i){if(!tracks[i]||upcoming.length>=100)return;upcoming.push(i);drawNext();notify('Added to queue.')}
function progress(){const d=audio.duration, t=audio.currentTime, valid=Number.isFinite(d)&&d>0, v=valid?Math.round(Math.max(0,Math.min(1,t/d))*1000):0;
 for(const [seek,elapsed,duration] of [['musicSeek','elapsed','duration'],['homeSeek','homeElapsed','homeDuration']]){const slider=$(seek);slider.setAttribute('aria-disabled',String(!valid));slider.value=v;slider.setAttribute('aria-valuetext',valid?fmt(t)+' of '+fmt(d):'Track duration unavailable');$(elapsed).textContent=fmt(t);$(duration).textContent=fmt(d)}
 $('dockProgress').style.width=v/10+'%';
}
function setSource(i,s=0){switching=true;loaded=i;source=s;failed=false;generation++;advancing=false;audio.pause();audio.src=tracks[i].urls[s];audio.load();audio.playbackRate=[.75,1,1.25,1.5].includes(Number($('musicRate').value))?Number($('musicRate').value):1;switching=false;progress()}
function failSource(g){if(g!==generation||!intent||advancing)return;advancing=true;
 if(source+1<tracks[index].urls.length){const pos=audio.currentTime;if(Number.isFinite(pos)&&pos>0)pendingPosition=pos;setSource(index,source+1);play(false)}
 else{failed=true;intent=false;note('This track could not be loaded. Retry or choose another.');updateControls()}}
async function play(retry=true){if(!$('enterScreen').hidden)return;focusAudio.unlock();if(document.body.dataset.gameActive==='true'){note('Close the game before playing site music.');return}if(!tracks[index])return;intent=true;if(loaded!==index||(failed&&retry))setSource(index,0);const g=generation,req=++playRequest;note('Loading…');updateControls();
 try{await audio.play();if(g===generation&&req===playRequest&&intent){note('');updateControls()}}
 catch(e){if(g!==generation||req!==playRequest||!intent)return;if(e?.name==='NotAllowedError'){intent=false;note('Press play to start audio.');updateControls();if(!dismissed&&document.body.dataset.page==='home')reveal()}else if(e?.name!=='AbortError')failSource(g)}}
function pause(remember=true){intent=false;playRequest++;audio.pause();note('');if(remember)try{sessionStorage.setItem('ngp-sound-mode','quiet')}catch{}updateControls()}
function choose(i,go=true,remember=true,automaticOpening=false){if(!tracks[i])return;if(!automaticOpening)opening=2;if(remember&&i!==index){played.push(index);played=played.slice(-100)}intent=false;playRequest++;pendingPosition=null;index=i;bag=bag.filter(j=>j!==i);setSource(i,0);note('');updateControls();if(go)play()}

function mix(a){for(let k=a.length-1;k>0;k--){const j=Math.floor(Math.random()*(k+1));[a[k],a[j]]=[a[j],a[k]]}return a}
function shuffled(){bag=mix(tracks.map((_,i)=>i).filter(i=>i>=2&&i!==index))}
function nextIndex(){if(opening===0&&index===0)return 1;if(opening===2&&repeat==='one')return index;if(upcoming.length)return upcoming[0];if(shuffle)return bag[bag.length-1]??null;return index+1<tracks.length?index+1:repeat==='all'&&tracks.length>2?2:null}
function showNextPreview(){const i=nextIndex(),t=tracks[i];const text=t?'next: '+parts(t)[0]:shuffle&&repeat==='all'?'next: new shuffle cycle':'end of playlist';$('homeNextNote').textContent=text;$('nextPreview').textContent=text;$('openingSequence').textContent=opening===0?'opening track 1 / 2':opening===1?'opening track 2 / 2':shuffle?'shuffle':'playlist order'}
function next(auto=false){if(opening===0&&index===0){opening=1;choose(1,true,true,true);return}if(opening===1)opening=2;if(upcoming.length){const i=upcoming.shift();choose(i);drawNext();return}let i=index+1;if(shuffle&&tracks.length>2){bag=bag.filter(j=>j!==index&&tracks[j]);if(!bag.length){if(auto===true&&repeat==='off'){pause();return}shuffled()}i=bag.pop()}if(i>=tracks.length||i==null){if(auto===true&&repeat==='off'){pause();return}i=tracks.length>2?2:0}choose(i)}
function previous(){if(audio.currentTime>3){audio.currentTime=0;return}choose(played.length?played.pop():Math.max(0,index-1),true,false)}
function seek(value){if(Number.isFinite(audio.duration)&&audio.duration>0)audio.currentTime=audio.duration*Number(value)/1000}
audio.addEventListener('loadedmetadata',()=>{if(Number.isFinite(audio.duration)){durations[tracks[index].id]=audio.duration;if(!tracks[index].local)put('ngp-track-durations',durations);const r=$('musicQueue').querySelector('[data-track="'+index+'"] .track-time');if(r)r.textContent=fmt(audio.duration)}if(pendingPosition!==null&&Number.isFinite(audio.duration)){try{audio.currentTime=Math.min(pendingPosition,audio.duration)}catch{}pendingPosition=null}progress()});
audio.addEventListener('timeupdate',progress);audio.addEventListener('durationchange',progress);audio.addEventListener('emptied',progress);audio.addEventListener('seeked',progress);audio.addEventListener('volumechange',()=>{ syncVolume();save() });
audio.addEventListener('error',()=>{if(!switching)failSource(generation)});
audio.addEventListener('playing',()=>{if(!intent){audio.pause();return}failed=false;note('');const t=tracks[index];if(t&&!t.local){recent=[t.id,...recent.filter(x=>x!==t.id)].slice(0,50);put('ngp-recent-music',recent)}try{sessionStorage.setItem('ngp-sound-mode','sound')}catch{}dismiss();if(filter==='recent')drawLibrary();else updateControls()});
audio.addEventListener('pause',()=>{if(!switching)updateControls()});
audio.addEventListener('ended',()=>{if(opening>=2&&repeat==='one'){audio.currentTime=0;play()}else next(true)});
for(const id of ['playMusic','homePlay','dockPlay'])$(id).onclick=()=>audio.paused&&!intent?play():pause();
for(const id of ['prevMusic','dockPrev','homePrev'])$(id).onclick=previous;for(const id of ['nextMusic','homeNext','dockNext'])$(id).onclick=()=>next(false);
$('replayMusic').onclick=()=>{if(loaded===index)audio.currentTime=0;play()};
// let keyboard users skip the boring part too
for(const id of ['musicSeek','homeSeek']){
 const slider=$(id);
 slider.oninput=()=>{if(slider.getAttribute('aria-disabled')==='true'){progress();return;}seek(slider.value);progress();};
 slider.addEventListener('keydown',e=>{
  if(!['ArrowLeft','ArrowDown','ArrowRight','ArrowUp','Home','End','PageUp','PageDown'].includes(e.key))return;
  e.preventDefault();
  const d=audio.duration;if(!Number.isFinite(d)||d<=0)return;
  const delta=['ArrowLeft','ArrowDown'].includes(e.key)?-5:['ArrowRight','ArrowUp'].includes(e.key)?5:e.key==='PageUp'?d/10:-d/10;
  audio.currentTime=e.key==='Home'?0:e.key==='End'?d:Math.max(0,Math.min(d,audio.currentTime+delta));
  progress();
 });
}
for(const id of ['musicVolume','dockVolume','homeVolume'])$(id).oninput=()=>{audio.volume=Number($(id).value)/100;audio.muted=false;updateControls()};
$('musicRate').onchange=()=>{audio.playbackRate=Number($('musicRate').value);save()};
$('muteMusic').onclick=$('homeMute').onclick=$('dockMute').onclick=()=>{audio.muted=!audio.muted;updateControls()};
$('shuffleMusic').onclick=$('homeShuffle').onclick=()=>{shuffle=!shuffle;if(shuffle)shuffled();else bag=[];drawNext();updateControls()};
$('repeatMusic').onclick=()=>{repeat=repeat==='all'?'one':repeat==='one'?'off':'all';updateControls()};
$('favoriteMusic').onclick=$('homeFavorite').onclick=()=>toggleFavorite(index);
$('allMusic').onclick=()=>setFilter('all');$('savedMusic').onclick=()=>setFilter('saved');$('recentMusic').onclick=()=>setFilter('recent');$('localFilter').onclick=()=>setFilter('local');
$('playResults').onclick=()=>{const list=visibleTracks().map(x=>x.i);if(!list.length)return notify('No songs to play.');const order=shuffle?mix(list.slice()):list;const first=order.shift();upcoming=order.slice(0,100);choose(first);drawNext()};
$('queueResults').onclick=()=>{const list=visibleTracks().map(x=>x.i);upcoming=upcoming.concat(list).slice(0,100);drawNext();notify('Added search results to queue.')};
$('randomTrack').onclick=()=>{const pool=visibleTracks().map(x=>x.i).filter(i=>i!==index&&i>=2);if(pool.length)choose(pool[Math.floor(Math.random()*pool.length)]);else notify('No other matching songs.')};
$('jumpTrack').onclick=()=>{$('musicSearch').value='';setFilter('all');const row=[...$('musicQueue').children].find(r=>Number(r.dataset.track)===index);row?.scrollIntoView?.({block:'center',behavior:'auto'});row?.querySelector('.track-select')?.focus()};
$('clearRecent').onclick=()=>{recent=[];put('ngp-recent-music',recent);if(filter==='recent')drawLibrary();notify('Listening history cleared.')};
$('shuffleQueue').onclick=()=>{mix(upcoming);drawNext()};
$('musicSearch').oninput=drawLibrary;$('musicSort').onchange=()=>{sort=$('musicSort').value;drawLibrary()};
$('clearNext').onclick=()=>{upcoming=[];drawNext()};$('queueFavorite').onclick=()=>{const list=tracks.map((t,i)=>favorites.has(t.id)?i:-1).filter(i=>i>=0);if(!list.length){notify('Save some songs first.');return}upcoming=upcoming.concat(list).slice(0,100);drawNext()};
$('exportPlaylist').onclick=()=>{const list={format:'ngp-playlist',version:1,favorites:[...favorites].filter(id=>tracks.some(t=>t.id===id&&!t.local)),queue:upcoming.map(i=>tracks[i]).filter(t=>t&&!t.local).map(t=>t.id)};const url=URL.createObjectURL(new Blob([JSON.stringify(list,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='ngp-playlist.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);$('playlistNote').textContent='Playlist exported.'};
$('importPlaylist').onchange=async()=>{const f=$('importPlaylist').files[0];if(!f)return;try{if(f.size>100000)throw Error('File too large');const data=JSON.parse(await f.text());const count=applyPlaylist(data);$('playlistNote').textContent='Added '+count+' entries from playlist.'}catch(e){$('playlistNote').textContent='Invalid playlist: '+String(e.message||e).slice(0,100)}finally{$('importPlaylist').value=''}};
function applyPlaylist(data){if(data?.format!=='ngp-playlist'||data.version!==1||!Array.isArray(data.favorites)||!Array.isArray(data.queue))throw Error('Unsupported format');const available=new Map(tracks.map((t,i)=>[t.id,i]).filter(([id,i])=>!tracks[i].local));let added=0;for(const id of data.favorites.slice(0,500))if(available.has(id)&&!favorites.has(id)){favorites.add(id);added++}for(const id of data.queue.slice(0,100))if(available.has(id)&&upcoming.length<100){upcoming.push(available.get(id));added++}drawLibrary();drawNext();return added}
let routedTrack=requested;window.addEventListener?.('ngp:route',()=>{const id=document.body.dataset.page==='music'?new URL(location.href).searchParams.get('track'):null;if(id&&id!==routedTrack){const i=tracks.findIndex(t=>t.id===id);if(i>=0&&i!==index)choose(i,!audio.paused||intent)}routedTrack=id});
$('shareTrack').onclick=()=>{if(tracks[index].local){notify('Local audio cannot be shared.');return}const u=new URL('/music/',location.origin);u.searchParams.set('track',tracks[index].id);try{copy(u.href)}catch{}};
$('localMusic').onchange=()=>{let count=0;for(const f of $('localMusic').files){if(tracks.length>=400||(!f.type.startsWith('audio/')&&!/\.(ogg|m4a|mp3|wav|flac|aac|opus)$/i.test(f.name)))continue;const id='local-'+f.name+'-'+f.size+'-'+f.lastModified;if(tracks.some(t=>t.id===id))continue;tracks.push({id,title:f.name.replace(/\.[^.]+$/,''),local:true,urls:[URL.createObjectURL(f)]});count++}setFilter('all');$('localMusic').value='';notify(count?count+' local tracks added.':'No new audio files.')};
$('sleepMusic').onchange=()=>{const n=Number($('sleepMusic').value);sleepUntil=n?Date.now()+n*60000:0;updateSleep()};
function updateSleep(){if(!sleepUntil){$('sleepNote').textContent='';return}const left=Math.max(0,sleepUntil-Date.now());if(!left){sleepUntil=0;$('sleepMusic').value='0';pause();$('sleepNote').textContent='Sleep timer finished.';return}$('sleepNote').textContent='Pauses in '+fmt(Math.ceil(left/1000))}
setInterval(updateSleep,1000);
document.addEventListener('keydown',e=>{if(document.body.dataset.page!=='music'||!document.querySelector('#enterScreen').hidden||document.querySelector('dialog[open]')||e.ctrlKey||e.metaKey||e.altKey||e.target.closest('input,textarea,select,button,[contenteditable]'))return;if(e.code==='Space'){e.preventDefault();audio.paused&&!intent?play():pause()}else if(e.key==='ArrowRight'){if(Number.isFinite(audio.duration)){e.preventDefault();audio.currentTime=Math.min(audio.duration,audio.currentTime+5)}}else if(e.key==='ArrowLeft'){e.preventDefault();audio.currentTime=Math.max(0,audio.currentTime-5)}});
try{if('mediaSession'in navigator){for(const [action,handler] of Object.entries({play:()=>play(),pause:()=>pause(),nexttrack:()=>next(false),previoustrack:previous,seekto:e=>{if(Number.isFinite(e.seekTime)&&Number.isFinite(audio.duration))audio.currentTime=Math.max(0,Math.min(audio.duration,e.seekTime))}}))try{navigator.mediaSession.setActionHandler(action,handler)}catch{}}}catch{}
const gate=$('enterScreen');let dismissed=false;
const background=[document.querySelector('header'),document.querySelector('main'),document.querySelector('footer'),$('musicDock')].filter(Boolean);
function reveal(){if(dismissed)return;gate.hidden=false;for(const n of background)n.inert=true;$('enterSound').focus({preventScroll:true})}
function dismiss(){dismissed=true;for(const n of background)n.inert=false;gate.hidden=true}
function enter(sound){if(dismissed)return;dismiss();if(sound&&read('ngp-autoplay',true)!==false){try{sessionStorage.setItem('ngp-sound-mode','sound')}catch{}play()}else{pause();if(loaded!==index){audio.preload='metadata';setSource(index,0);}}document.querySelector('main')?.focus({preventScroll:true})}
$('enterSound').onclick=()=>enter(true);$('enterQuiet').onclick=e=>{e.stopPropagation();enter(false)};
gate.onclick=e=>{if(!e.target.closest('button'))enter(true)};
document.addEventListener('keydown',e=>{if(gate.hidden)return;if(e.key==='Escape'){e.preventDefault();enter(false)}else if(e.key==='Tab'){e.preventDefault();(document.activeElement===$('enterSound')?$('enterQuiet'):$('enterSound')).focus()}});
window.ngpSiteMusic={bass:weatherBeat, reactiveReady:()=>focusAudio.ready?.()||false, reactiveSignal:()=>focusAudio.hasSignal?.()||false, resumeAnalyser:()=>focusAudio.unlock(), listeningTrack:()=>!audio.paused&&!audio.ended&&!audio.muted&&audio.volume>0&&audio.readyState>=2&&!tracks[index]?.local?tracks[index]?.id||null:null,suspendForGame(){pause(false);note('Site music paused while the game is open.');},gameClosed(){note('');}};
$('musicRate').value=String(audio.playbackRate);if(shuffle)shuffled();drawLibrary();drawNext();progress();
// if click to enter shows up every time i switch tabs im gonna lose it
reveal();
})();
