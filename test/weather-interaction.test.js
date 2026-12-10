import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const code=await readFile(new URL('../public/weather-interaction.js',import.meta.url),'utf8');
const force=new Function(code.slice(code.indexOf('function force('),code.indexOf('function allowed()'))+';return force')();
test('Pointer pushes snow away, has bounded radius and handles exact overlap',()=>{assert.ok(force(20,0,145,95).x>60);assert.deepEqual(force(150,0,145,95),{x:0,y:0});assert.equal(force(0,0,145,95).y,-95)});
test('Rain is pushed away from cursor on both axes',()=>{const v=force(-25,25,105,70);assert.ok(v.x<0&&v.y>0)});
