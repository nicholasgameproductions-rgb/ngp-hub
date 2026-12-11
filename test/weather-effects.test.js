import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const read=path=>readFile(new URL('../public/'+path,import.meta.url),'utf8');
test('CSS weather is independent of canvas and loads on both page types',async()=>{
 const js=await read('weather-effects.js'),css=await read('weather-effects.css');
 assert.doesNotMatch(js,/getContext\(/);
 assert.match(js,/requestAnimationFrame\(tick\)/);
 assert.match(css,/@keyframes ngp-fall/);
 assert.match(css,/@keyframes ngp-rain-fall/);
 assert.match(css,/prefers-reduced-motion:reduce/);
 for(const page of ['index.html','profiles/index.html']){
  const html=await read(page);
  assert.match(html,/weather-effects\.js\?v=1/);
  assert.match(html,/weather-effects\.css\?v=1/);
  assert.doesNotMatch(html,/weather-interaction\.js/);
 }
});
