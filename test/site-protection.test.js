import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blockedSiteAsset, secureSiteAsset } from '../site-protection.js';
test('rejects source and configuration files without blocking first-party scripts', () => {
  for (const path of ['/.git/config','/%2eenv','/client/files/a.js.map','/data.DB','/config.yml']) assert.equal(blockedSiteAsset(path),true,path);
  for (const path of ['/','/site.js','/music/a.mp3','/profiles/','/client/files/1_1UT12/WASM/']) assert.equal(blockedSiteAsset(path),false,path);
});
test('first-party assets get appropriate protections without losing cache metadata', async () => {
  const css=secureSiteAsset(new Response('a{}',{headers:{'Content-Type':'text/css','Cache-Control':'public, max-age=300'}}));
  assert.equal(css.headers.get('Cross-Origin-Resource-Policy'),'same-origin');
  assert.equal(css.headers.get('Cache-Control'),'public, max-age=300');
  assert.equal(await css.text(),'a{}');
  const html=secureSiteAsset(new Response('<p>hello</p>',{headers:{'Content-Type':'text/html'}}));
  assert.equal(html.headers.get('X-Frame-Options'),'SAMEORIGIN');
  assert.match(html.headers.get('Content-Security-Policy'),/frame-ancestors 'self'/);
  assert.equal(secureSiteAsset(new Response(null,{status:304})).status,304);
});
