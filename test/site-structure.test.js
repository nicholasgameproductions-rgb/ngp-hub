import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = path => readFile(new URL('../public/' + path, import.meta.url), 'utf8');
test('Each hub route has a single primary heading and current navigation before JS', async () => {
  for (const page of ['home','projects','server','music','tools','workspace','updates']) {
    const html = await read(page === 'home' ? 'index.html' : page + '/index.html');
    const headings = [...html.matchAll(/<h1\b[^>]*id="heading-([^"]+)"/g)];
    assert.deepEqual(headings.map(m => m[1]), [page]);
    assert.match(html, new RegExp('data-nav="' + page + '"[^>]*aria-current="page"'));
    const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
    assert.equal(new Set(ids).size, ids.length);
  }
});
test('Tool tabs and panels have matching accessible IDs', async () => {
  const html = await read('index.html');
  const tabs = [...html.matchAll(/role="tab" aria-selected="(?:true|false)" data-tool="([^"]+)" id="tool-tab-\1" aria-controls="tool-pane-\1"/g)];
  const panels = [...html.matchAll(/data-pane="([^"]+)" role="tabpanel" id="tool-pane-\1" aria-labelledby="tool-tab-\1"/g)];
  assert.equal(tabs.length, 26);
  assert.deepEqual(tabs.map(m=>m[1]), panels.map(m=>m[1]));
});
test('Projects are discoverable even without JavaScript', async () => {
  const html = await read('projects/index.html');
  assert.equal([...html.matchAll(/data-project-category="/g)].length, 8);
  assert.match(html, /href="\/client\/"[^>]*>Play here/);
});
