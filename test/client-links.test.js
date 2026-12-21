import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker, { clientLink, clientAsset, serveClient } from '../worker.js';
const origin = 'https://nicholasgp.lol';
const upstream = 'https://nicholasgameproductions-rgb.github.io/ngpclientfr/';
test('Client links stay on NGP.lol', async () => {
  for (const [path, target] of [
    ['/client/', '/play/'],
    ['/client/wasm/', '/client/files/1_1UT12/WASM/?build=r20-world-height&java=0'],
    ['/client/js/?java=1', '/client/files/1_1UT13/JS/?build=r20-world-height']
  ]) {
    const url = new URL(path, origin);
    assert.equal(clientLink(url), origin + target);
    const res = await worker.fetch(new Request(url), {}, {});
    assert.equal(res.status, 302);
    assert.equal(res.headers.get('location'), origin + target);
  }
});
test('Relative game resources resolve under the client prefix', () => {
  const page = new URL('/client/files/1_1UT12/WASM/', origin);
  for (const [relative, path] of [
    ['', 'files/1_1UT12/WASM/index.html'],
    ['bootstrap.js', 'files/1_1UT12/WASM/bootstrap.js'],
    ['ngp-r20repair.epw.0', 'files/1_1UT12/WASM/ngp-r20repair.epw.0'],
    ['../../../startup-assets.js', 'startup-assets.js'],
    ['../../../world-shaders.js?v=20-world2', 'world-shaders.js?v=20-world2'],
    ['../../../lan/shared-worlds.mjs', 'lan/shared-worlds.mjs'],
    ['../../../music/track-01.ogg', 'music/track-01.ogg']
  ]) {
    assert.equal(clientAsset(new URL(relative, page)).href, upstream + path);
  }
  assert.equal(clientAsset(new URL('/client/.git/config', origin)), null);
  assert.equal(clientAsset(new URL('/client/presence/worker.js', origin)), null);
});
test('Client streams ranges without sending hub cookies or accepting upstream cookies', async () => {
  const url = new URL('/client/files/1_1UT12/WASM/ngp-r20repair.epw.0', origin);
  const res = await serveClient(
    new Request(url, {
      headers: { Cookie: 'session=secret', Authorization: 'Bearer secret', Range: 'bytes=0-2' }
    }),
    url,
    async (target, opts) => {
      assert.equal(target, upstream + 'files/1_1UT12/WASM/ngp-r20repair.epw.0');
      assert.equal(opts.headers.get('range'), 'bytes=0-2');
      assert.equal(opts.headers.get('cookie'), null);
      assert.equal(opts.headers.get('authorization'), null);
      return new Response(new Uint8Array([1, 2, 3]), {
        status: 206,
        headers: { 'Content-Range': 'bytes 0-2/100', 'Set-Cookie': 'bad=1' }
      });
    }
  );
  assert.equal(res.status, 206);
  assert.equal(res.headers.get('content-range'), 'bytes 0-2/100');
  assert.equal(res.headers.get('content-type'), 'application/octet-stream');
  assert.equal(res.headers.get('set-cookie'), null);
  assert.deepEqual([...new Uint8Array(await res.arrayBuffer())], [1, 2, 3]);
});
test('External upstream redirects are rejected', async () => {
  const url = new URL('/client/files/1_1UT12/WASM/', origin);
  const res = await serveClient(
    new Request(url),
    url,
    async () => new Response(null, { status: 302, headers: { Location: 'https://other.example/' } })
  );
  assert.equal(res.status, 502);
});

test('Quick join uses the fixed server on either build and preserves the bridge setting', () => {
  for (const build of ['wasm', 'js']) {
    const base = new URL('/client/' + build + '/?server=wss://untrusted.example', origin);
    assert.equal(new URL(clientLink(base)).searchParams.has('server'), false);
    base.searchParams.set('join','smp');
    base.searchParams.set('java','1');
    const dest = new URL(clientLink(base));
    assert.equal(dest.searchParams.get('server'), 'wss://nicholasgp.eagler.host');
    assert.equal(dest.searchParams.has('java'), false);
  }
});
