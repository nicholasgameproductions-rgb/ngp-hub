import test from 'node:test';
import assert from 'node:assert/strict';
import {Script} from 'node:vm';
import {handle} from '../typing-svg/worker.js';
const root='https://example.test/typingsvg';
test('editor script parses and preview and export modes use the local renderer',async()=>{
 const html=await handle(new Request(root+'/')).text();
 const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
 new Script(script);
 assert.ok(script.includes("location.origin+'/typingsvg/api?'"));
 for(const id of ['svgMode','gifMode','downloadGif','previewState','output'])assert.ok(html.includes('id="'+id+'"'));
});
test('line breaks preserve a literal semicolon in a phrase',async()=>{
 const query=new URLSearchParams({lines:'a;b\nc',separator:'\n'});
 const svg=await handle(new Request(root+'/api?'+query)).text();
 assert.match(svg,/<title>a;b \/ c<\/title>/);
 const gif=await handle(new Request(root+'/typing.gif?'+query)).arrayBuffer();
 assert.equal(new TextDecoder().decode(gif.slice(0,6)),'GIF89a');
});
