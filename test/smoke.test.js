import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import worker from '../worker.js';
const html = await readFile(new URL('../public/index.html',import.meta.url),'utf8');
test('HTML contains required sections and controls',()=>{for(const id of ['projects','server','tools','updates','search','projectList','hashBtn','svgPreview','refreshStatus'])assert.ok(html.includes('id="'+id+'"'),id)});
test('Shared scripts parse',async()=>{for(const file of ['site.js','music-catalog.js','music-player.js','extras.js','studio.js']){const code=await readFile(new URL('../public/'+file,import.meta.url),'utf8');new vm.Script(code);assert.ok(html.includes('src="/'+file+'"')||html.includes('src="/'+file+'?'))}});
test('Each page has a direct route and initial page state',async()=>{for(const page of ['play','projects','server','music','tools','workspace','updates']){const doc=await readFile(new URL('../public/'+page+'/index.html',import.meta.url),'utf8');assert.ok(doc.includes('data-page="'+page+'"'));assert.ok(doc.includes('data-route="'+page+'"'))}});
test('Intro is first in music player',async()=>{const code=await readFile(new URL('../public/music-player.js',import.meta.url),'utf8');assert.match(code,/const tracks=\[\{id:'intro-wiv'/);assert.match(code,/setSource\(index,0\);play\(\)/)});
test('Asset routing',async()=>{let called=false;const r=await worker.fetch(new Request('https://example.com/'),{ASSETS:{fetch:()=>{called=true;return new Response('ok')}}},{});assert.ok(called);assert.equal(await r.text(),'ok')});
test('Unknown API route returns 404',async()=>{assert.equal((await worker.fetch(new Request('https://example.com/api/nope'),{},{})).status,404)});
test('Status API rejects POST',async()=>{assert.equal((await worker.fetch(new Request('https://example.com/api/status',{method:'POST'}),{},{})).status,405)});

test('No decorative heart or rose on homepage',()=>{assert.ok(!html.includes('♡'));assert.ok(!html.includes('ambient-flower'));assert.ok(!html.includes('enter-heart'));assert.ok(html.includes('id="homePlay"'))});

test('Status moved outside profile into shared header',()=>{const header=html.match(/<header>[\s\S]*?<\/header>/)[0];const landing=html.match(/<section class="landing"[\s\S]*?<\/section>/)[0];assert.ok(header.includes('id="heroState"'));assert.ok(header.includes('id="heroCount"'));assert.ok(!landing.includes('id="heroState"'))});

test('New home and settings controls exist',()=>{for(const id of ['homeSeek','prefsDialog','statusTrend','mcPreview','labText','passOutput','recentMusic'])assert.ok(html.includes('id="'+id+'"'))});

test('Launcher and local utilities present',()=>{for(const id of ['play','taskForm','timerDisplay','imageDownload','tellOutput','nextList','wallpaperChoice'])assert.ok(html.includes('id="'+id+'"'),id)});

test('Music library uses real track rows and no fake artwork',()=>{assert.ok(!html.includes('class="album-art"'));assert.ok(!html.includes('class="record"'));for(const id of ['musicSort','allMusic','shareTrack','musicRate','sleepMusic','queueCount'])assert.ok(html.includes('id="'+id+'"'))});
