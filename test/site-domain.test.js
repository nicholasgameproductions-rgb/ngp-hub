import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const root = 'https://nicholasgp.lol';
const routes = [
  '/',
  '/play/',
  '/projects/',
  '/server/',
  '/music/',
  '/tools/',
  '/workspace/',
  '/updates/',
  '/profiles/'
];
const read = (path) => readFile(new URL('../public/' + path, import.meta.url), 'utf8');
test('Every indexable page has one canonical URL on NGP.lol', async () => {
  for (const route of routes) {
    const html = await read(route.slice(1) + 'index.html');
    const canonical = [...html.matchAll(/<link rel="canonical" href="([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(canonical, [root + route]);
    assert.ok(html.includes('property="og:url" content="' + root + route + '"'));
    assert.doesNotMatch(
      html,
      /https:\/\/(?:ngp-hub|ngp-lol)\.nicholasgameproductions\.workers\.dev/
    );
  }
});
test('Robots and sitemap agree with the canonical domain', async () => {
  assert.ok((await read('robots.txt')).includes('Sitemap: ' + root + '/sitemap.xml'));
  const sitemap = await read('sitemap.xml');
  assert.deepEqual(
    [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]),
    routes.map((route) => root + route)
  );
  assert.match(await read('admin/index.html'), /name="robots" content="noindex, nofollow"/);
});
