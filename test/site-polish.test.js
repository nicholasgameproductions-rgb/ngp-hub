import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import worker from '../worker.js';
const read = (p) => readFile(new URL('../public/' + p, import.meta.url), 'utf8');
test('Client directory without slash stays on the custom domain', async () => {
  const response = await worker.fetch(
    new Request('https://nicholasgp.lol/client/files/1_1UT12/WASM?java=0'),
    {},
    {}
  );
  assert.equal(response.status, 302);
  assert.equal(
    response.headers.get('location'),
    'https://nicholasgp.lol/client/files/1_1UT12/WASM/?java=0'
  );
});
test('Shared tools open the selected utility and profile drafts preserve empty text', async () => {
  const site = await read('site.js'),
    profile = await read('profile-pages.js');
  const buttons = ['json', 'typing', 'device'].map((tool) => ({
    dataset: { tool },
    click() {
      this.selected = true;
    }
  }));
  const fn = site.slice(
    site.indexOf('function selectTool()'),
    site.indexOf("window.addEventListener('ngp:route', selectTool)")
  );
  new Function('document', 'location', 'toolTabs', 'activateTool', fn + ';selectTool();')(
    { body: { dataset: { page: 'tools' } }, querySelectorAll: () => buttons },
    { search: '?tool=typing' }, buttons, button => button.click()
  );
  assert.deepEqual(
    buttons.map((b) => !!b.selected),
    [false, true, false]
  );
  assert.ok(profile.includes("if (typeof p[id] === 'string') $(id).value = p[id];"));
});
