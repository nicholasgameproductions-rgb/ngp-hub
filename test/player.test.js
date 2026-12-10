
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const [html,script,catalogCode]=await Promise.all(['index.html','music-player.js','music-catalog.js'].map(p=>readFile(new URL('../public/'+p,import.meta.url),'utf8')));
function harness({quiet=true,query='',fail=0,alwaysFail=false,rate=1}={}){
 const storage=new Map([['ngp-hub-music',JSON.stringify({rate})]]),session=new Map(quiet?[['ngp-sound-mode','quiet']]:[]);
 const area=m=>({getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)});
 class E{
  constructor(tag='div'){this.tag=tag;this.children=[];this.dataset={};this.style={};this.attrs={};this.events={};this.className='';this.textContent='';this.value='';this.hidden=false;this.files=[];this.classList={toggle:(k,v)=>{const s=new Set(this.className.split(/\s+/).filter(Boolean));v?s.add(k):s.delete(k);this.className=[...s].join(' ')},contains:k=>this.className.split(/\s+/).includes(k)}}
  append(...x){this.children.push(...x)} replaceChildren(...x){this.children=x} setAttribute(k,v){this.attrs[k]=String(v)} addEventListener(k,fn){(this.events[k]??=[]).push(fn)} emit(k,e={}){for(const f of this.events[k]||[])f(e)} focus(){} closest(){return null}
  querySelector(sel){const q=sel.match(/^\[data-track="(\d+)"\] (.+)$/);if(q)return this.children.find(x=>String(x.dataset.track)===q[1])?.querySelector(q[2])||null;for(const n of this.children){if(sel.startsWith('.')&&n.classList.contains(sel.slice(1)))return n;const v=n.querySelector(sel);if(v)return v}return null}
 }
 const ids=Object.fromEntries([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>[m[1],new E()]));ids.enterScreen.hidden=true;ids.musicRate.value='1';ids.sleepMusic.value='0';ids.musicSort.value='original';
 const body=new E(),bars=new E(),header=new E(),main=new E(),footer=new E();body.dataset.page='music';
 const doc={body,getElementById:k=>ids[k],createElement:t=>new E(t),querySelector:s=>({'.sound-bars':bars,'header':header,'main':main,'footer':footer,'#enterScreen':ids.enterScreen}[s]||null),addEventListener(){}};
 const win={};new Function('window',catalogCode)(win);
 const a=ids.musicAudio;let calls=0;Object.assign(a,{paused:true,volume:.25,muted:false,duration:NaN,currentTime:0,playbackRate:1,src:'',
 load(){this.currentTime=0;this.duration=NaN},pause(){const was=!this.paused;this.paused=true;if(was)this.emit('pause')},
 async play(){calls++;if(alwaysFail||calls<=fail){const e=new Error('bad source');e.name='NotSupportedError';throw e}this.paused=false;this.emit('playing')}});
 const TestURL=class{constructor(h){this.searchParams={get:k=>{const match=h.match(new RegExp('[?&]'+k+'=([^&]+)'));return match?decodeURIComponent(match[1]):null}}}};
 new Function('window','document','localStorage','sessionStorage','location','navigator','setInterval','setTimeout','toast','copy','URL',script)(win,doc,area(storage),area(session),{href:'https://example.com/music/'+query,origin:'https://example.com'},{},()=>0,()=>0,()=>{},()=>{},TestURL);
 return{ids,a,storage,calls:()=>calls};
}
async function settle(){for(let i=0;i<20;i++)await Promise.resolve()}
test('145 songs and correct intro; silent entry respected',()=>{const {ids,a}=harness();assert.equal(ids.musicQueue.children.length,145);assert.equal(ids.trackTitle.textContent,'Nightcrawler - Instrumental Slowed');assert.equal(a.paused,true)});
test('deep links and favorite filtering',()=>{const {ids}=harness({query:'?track=track-03'});assert.equal(ids.trackTitle.textContent,'Fluxxwave');ids.favoriteMusic.onclick();ids.savedMusic.onclick();assert.equal(ids.musicQueue.children.length,1);assert.equal(ids.musicQueue.children[0].dataset.track,4)});
test('queue reorders, persists and overrides ordinary next track',async()=>{const {ids,a,storage}=harness();ids.musicQueue.children[4].children[4].onclick();ids.musicQueue.children[5].children[4].onclick();ids.nextList.children[1].children[1].children[0].onclick();assert.deepEqual(JSON.parse(storage.get('ngp-hub-music')).queue,['track-04','track-03']);ids.nextMusic.onclick();await settle();assert.equal(ids.trackTitle.textContent,'i love u. - slowed + reverb');a.emit('ended');await settle();assert.equal(ids.trackTitle.textContent,'MIDNIGHT SUN');assert.equal(a.paused,false);assert.equal(ids.queueCount.textContent,'(1)')});
test('opening sequence precedes shuffle',async()=>{const {ids,a,storage}=harness();assert.equal(ids.homeShuffle.attrs['aria-pressed'],'true');ids.playMusic.onclick();await settle();assert.equal(JSON.parse(storage.get('ngp-hub-music')).id,'track-124');a.emit('ended');await settle();assert.equal(JSON.parse(storage.get('ngp-hub-music')).id,'intro-wiv');a.emit('ended');await settle();assert.equal(['track-124','intro-wiv'].includes(JSON.parse(storage.get('ngp-hub-music')).id),false)});
test('all failed sources terminate, then manual retry restarts',async()=>{const {ids,calls}=harness({alwaysFail:true});ids.playMusic.onclick();await settle();assert.equal(calls(),3);assert.equal(ids.playerState.textContent,'Unavailable');ids.playMusic.onclick();await settle();assert.equal(calls(),6)});
test('source fallback succeeds and speed persists',async()=>{const {ids,a,calls}=harness({fail:2,rate:.75});ids.playMusic.onclick();await settle();assert.equal(calls(),3);assert.equal(a.paused,false);assert.equal(a.playbackRate,.75);assert.equal(ids.playerState.textContent,'Playing')});
test('duration and seeking stay synchronized',async()=>{const {ids,a}=harness();ids.playMusic.onclick();await settle();a.duration=133;a.emit('loadedmetadata');ids.homeSeek.value=500;ids.homeSeek.oninput();a.emit('timeupdate');assert.equal(a.currentTime,66.5);assert.equal(ids.elapsed.textContent,'1:06');assert.equal(ids.musicQueue.children[0].children[2].textContent,'2:13')});

test('Home volume and previous controls use shared player',async()=>{const {ids,a}=harness();ids.homeVolume.value='41';ids.homeVolume.oninput();assert.equal(a.volume,.41);ids.nextMusic.onclick();await settle();ids.homePrev.onclick();await settle();assert.equal(ids.trackTitle.textContent,'Nightcrawler - Instrumental Slowed')});

test('Homepage favorite control shares library favorites',()=>{const {ids}=harness();ids.homeFavorite.onclick();ids.savedMusic.onclick();assert.equal(ids.musicQueue.children.length,1);assert.equal(ids.homeFavorite.attrs['aria-pressed'],'true')});

test('Automatic shuffle plays each of the 143 regular songs once after both openers',async()=>{const {ids,a,storage}=harness();ids.playMusic.onclick();await settle();a.emit('ended');await settle();assert.equal(JSON.parse(storage.get('ngp-hub-music')).id,'intro-wiv');const heard=new Set();for(let i=0;i<143;i++){a.emit('ended');await settle();const id=JSON.parse(storage.get('ngp-hub-music')).id;assert.equal(['track-124','intro-wiv'].includes(id)||heard.has(id),false);heard.add(id)}assert.equal(heard.size,143)});
test('Home shuffle off restores sequential playback',async()=>{const {ids,a,storage}=harness();ids.homeShuffle.onclick();assert.equal(JSON.parse(storage.get('ngp-hub-music')).shuffle,false);ids.playMusic.onclick();await settle();a.emit('ended');await settle();assert.equal(ids.trackTitle.textContent,'i love u. - slowed + reverb');a.emit('ended');await settle();assert.equal(ids.trackTitle.textContent,'2000')});
test('Queue search results and play matching songs',async()=>{const {ids,storage}=harness();ids.musicSearch.value='Fluxxwave';ids.musicSearch.oninput();ids.queueResults.onclick();assert.equal(JSON.parse(storage.get('ngp-hub-music')).queue.includes('track-03'),true);ids.playResults.onclick();await settle();assert.equal(ids.trackTitle.textContent.toLowerCase().includes('fluxxwave'),true)});
test('Home mute is shared',()=>{const {ids,a}=harness();ids.homeMute.onclick();assert.equal(a.muted,true);assert.equal(ids.muteMusic.attrs['aria-pressed'],'true')});

test('repeat one cannot interrupt opening sequence',async()=>{const {ids,a,storage}=harness();ids.repeatMusic.onclick();ids.playMusic.onclick();await settle();a.emit('ended');await settle();assert.equal(JSON.parse(storage.get('ngp-hub-music')).id,'intro-wiv');a.emit('ended');await settle();assert.equal(['track-124','intro-wiv'].includes(JSON.parse(storage.get('ngp-hub-music')).id),false)});
test('deliberate track selection overrides opening',async()=>{const {ids,a,storage}=harness();ids.musicQueue.children[4].children[1].onclick();await settle();assert.equal(JSON.parse(storage.get('ngp-hub-music')).id,'track-03');assert.equal(a.paused,false)});

test('dock and home volume and mute stay synchronized',()=>{const {ids,a}=harness();ids.dockVolume.value='72';ids.dockVolume.oninput();assert.equal(a.volume,.72);assert.equal(ids.homeVolPercent.textContent,'72%');assert.equal(ids.dockVolPercent.textContent,'72%');ids.dockMute.onclick();assert.equal(a.muted,true);assert.equal(ids.homeVolumeShell.dataset.muted,'true');assert.equal(ids.dockVolumeShell.dataset.muted,'true');ids.homeVolume.value='35';ids.homeVolume.oninput();assert.equal(a.muted,false);assert.equal(ids.dockVolPercent.textContent,'35%')});
