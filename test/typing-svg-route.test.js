
import test from 'node:test';
import assert from 'node:assert/strict';
import {handle} from '../typing-svg/worker.js';
const base='https://nicholasgp.lol/typingsvg';
test('Editor and both image formats work at the new address', async()=>{
 const editor=handle(new Request(base));
 assert.equal(editor.status,200);
 const page=await editor.text();
 const path=page.match(/const svgBase=location.origin\+'([^']+)'/)[1];
 assert.equal(new URL(path,base).href,base+'/api?');
 const svg=handle(new Request(base+'/api?lines=Hello'));
 assert.match(svg.headers.get('content-type'),/image\/svg\+xml/);
 assert.match(await svg.text(),/<svg/);
 const gif=handle(new Request(base+'/typing.gif?lines=Hi&width=120&height=40'));
 assert.equal(gif.status,200);
 assert.equal(gif.headers.get('content-type'),'image/gif');
 assert.match(new TextDecoder().decode((await gif.arrayBuffer()).slice(0,6)),/^GIF8[79]a$/);
 assert.equal(handle(new Request(base+'/missing')).status,404);
 assert.equal(handle(new Request(base+'/api?lines=Hi',{method:'POST'})).status,405);
});
