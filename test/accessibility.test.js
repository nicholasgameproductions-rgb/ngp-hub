import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const read=path=>readFile(new URL('../public/'+path,import.meta.url),'utf8');
test('Weather respects system reduced motion independently of other site animations',async()=>{
 const js=await read('weather-interaction.js'),css=await read('weather.css');
 const allowed=new Function('root','document','reducedMotion',js.slice(js.indexOf('function allowed()'),js.indexOf('function resize()'))+'return allowed();');
 for(const mode of ['snow','rain'])for(const reduce of [true,false])for(const motion of ['off','on'])for(const weatherMotion of ['system','on']){
  assert.equal(allowed({dataset:{weather:mode,motion,weatherMotion}},{hidden:false,body:{dataset:{page:'home'}}},{matches:reduce}),!reduce||weatherMotion==='on');
 }
 assert.match(js,/addEventListener\('change',sync\)/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)\s*\{\s*html:not\(\[data-weather-motion=on\]\) \.ngp-weather \{ display:none!important;/);
});
test('All music seek controls have labels and keyboard instructions',async()=>{
 for(const [page,ids] of [['index.html',['homeSeek','musicSeek']],['profiles/index.html',['seek']]]){
  const html=await read(page);
  for(const id of ids){const tag=html.match(new RegExp('<input[^>]*id="'+id+'"[^>]*>'))[0];assert.match(tag,/aria-label="Song position"/);assert.match(tag,/aria-valuetext=/);assert.match(tag,/aria-describedby=/);assert.doesNotMatch(tag,/\sdisabled(?:\s|>)/);}
 }
 for(const path of ['music-player.js','profile-pages.js']){const js=await read(path);assert.match(js,/\['ArrowLeft','ArrowDown','ArrowRight','ArrowUp','Home','End','PageUp','PageDown'\]/);assert.match(js,/aria-valuetext/);}
});

test('The decorative home avatar is not a keyboard tab stop',async()=>{
 const html=await read('index.html');
 const tag=html.match(/<[^>]*id="profileEgg"[^>]*>/)[0];
 assert.match(tag,/^<img\b/);
 assert.doesNotMatch(tag,/\b(?:tabindex|role)=/i);
 assert.match(tag,/draggable="false"/);
});

test('Weather has a CSS fallback and keeps system reduced motion',async()=>{
 const js=await read('weather-interaction.js'),css=await read('weather.css');
 assert.match(js,/fallbackField\('snow',24\)/);
 assert.match(js,/fallbackField\('rain',100\)/);
 assert.match(js,/catch\{useFallback\(\);\}/);
 assert.doesNotMatch(css,/html\[data-motion=off\] \.ngp-weather/);
});
