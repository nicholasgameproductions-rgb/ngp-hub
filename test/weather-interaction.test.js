import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const code=await readFile(new URL('../public/weather-interaction.js',import.meta.url),'utf8');
const {windTarget,easeWind,wrap}=new Function(code.slice(code.indexOf('function clamp'),code.indexOf('const snow='))+';return {windTarget,easeWind,wrap}')();
test('Cursor sets left, neutral and right wind',()=>{assert.ok(windTarget(0,1000,0)<-.8);assert.equal(windTarget(500,1000,0),0);assert.ok(windTarget(1000,1000,0)>.8)});
test('Mouse movement adds bounded directional gusts',()=>{assert.ok(windTarget(500,1000,1500)>0);assert.ok(windTarget(500,1000,-1500)<0);assert.equal(windTarget(5000,1000,5000),1)});
test('Wind eases and particles wrap beyond viewport',()=>{assert.ok(easeWind(1,-1,16)>0&&easeWind(1,-1,16)<1);assert.ok(Math.abs(easeWind(1,0,1000))<.01);assert.equal(wrap(1080,1000),-70);assert.equal(wrap(-80,1000),1070)});
