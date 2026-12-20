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
  const html = await read('tools/index.html');
  const tabs = [...html.matchAll(/role="tab" aria-selected="(?:true|false)" data-tool="([^"]+)" id="tool-tab-\1" aria-controls="tool-pane-\1"/g)];
  const panels = [...html.matchAll(/data-pane="([^"]+)" role="tabpanel" id="tool-pane-\1" aria-labelledby="tool-tab-\1"/g)];
  assert.equal(tabs.length, 26);
  assert.deepEqual(tabs.map(m=>m[1]), panels.map(m=>m[1]));
});
test('Projects are discoverable even without JavaScript', async () => {
  const html = await read('projects/index.html');
  assert.equal([...html.matchAll(/data-project-category="/g)].length, 7);
  assert.match(html, /href="https:\/\/ai\.nicholasgp\.lol\/"/);
  assert.doesNotMatch(html, /github\.com\/nicholasgameproductions-rgb\/(?:ngp-connect|Eagler1\.12ngp)"/);
  assert.doesNotMatch(html, /<h3>englishisfun\.site<\/h3>/);
  assert.doesNotMatch(await read("route-panels.js"), /My other site\./);
  assert.match(html, /href="\/client\/"[^>]*>Play here/);
});

test('Project filtering preserves DOM nodes and uses one keyboard handler for tools', async () => {
  const code = await read('site.js');
  const match = new Function(code.slice(code.indexOf('function projectMatches('), code.indexOf('function renderProjects()'))+';return projectMatches')();
  const project = {name:'NGP Client R20',desc:'Minecraft browser client',tag:'Gaming'};
  const saved = new Set([project.name]);
  assert.equal(match(project,'All','minecraft',saved),true);
  assert.equal(match(project,'Tools','',saved),false);
  assert.equal(match(project,'Saved','ngp',saved),true);
  assert.equal(match(project,'Saved','',new Set()),false);
  assert.equal(match(project,'Gaming','not found',saved),false);
  const render = code.slice(code.indexOf('function renderProjects()'),code.indexOf('for (const f of'));
  assert.doesNotMatch(render,/replaceChildren/);
  assert.doesNotMatch(code,/for \(const b of document.querySelectorAll\('\[data-tool\]'\)\)\s*b.addEventListener\('keydown'/);
});

test('Each static page contains its own route; shared panels load before site.js', async () => {
  const bundle = await read('route-panels.js');
  const match = bundle.match(/const panels = ([\s\S]*?);\n  const main/);
  assert.ok(match);
  const panels = JSON.parse(match[1]);
  const routes = ['home','music','projects','server','tools','workspace','updates'];
  assert.deepEqual(Object.keys(panels), routes);
  for (const route of routes) {
    const html = await read(route === 'home' ? 'index.html' : route + '/index.html');
    assert.deepEqual([...html.matchAll(/<section\b[^>]*data-route="([^"]+)"/g)].map(m => m[1]), [route]);
    assert.match(html, /<script src="\/route-panels\.js\?v=[a-f0-9]+" defer><\/script>\s*<script src="\/site\.js/);
    assert.match(panels[route], new RegExp('<h2\\b[^>]*id="heading-' + route + '"'));
    const staticIds = [...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
    const restoredIds = routes.filter(other=>other!==route).flatMap(other=>[...panels[other].matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]));
    const ids = [...staticIds, ...restoredIds];
    assert.equal(new Set(ids).size, ids.length);
  }
});

test('Hub design tokens resolve across shared stylesheets', async () => {
  const base = await read('tokens.css');
  const definitions = new Set([...base.matchAll(/(--ngp-[\w-]+)\s*:/g)].map(m=>m[1]));
  assert.ok(definitions.size >= 30);
  for (const file of ['site.css','hub-finish.css','community.css','atmosphere.css','profile-pages.css','profile-finish.css','play/launcher.css']) {
    const css = await read(file);
    for (const match of css.matchAll(/var\((--ngp-[\w-]+)/g)) {
      assert.ok(definitions.has(match[1]), file + ': undefined ' + match[1]);
    }
  }
});

test('Design system loads before hub components on all static routes', async () => {
  for (const page of ['home','projects','server','music','tools','workspace','updates']) {
    const html = await read(page === 'home' ? 'index.html' : page + '/index.html');
    const design = html.indexOf('href="/design-system.css?');
    const components = html.indexOf('href="/site.css?');
    assert.ok(design >= 0 && design < components, page);
  }
});

test('Homepage uses semantic project and community regions with real avatar control', async () => {
  const html = await read('index.html');
  assert.match(html, /<article class="profile-card" aria-labelledby="heading-home">/);
  assert.match(html, /<aside class="profile-aside" aria-label="Projects and community">/);
  assert.match(html, /<nav class="community-links" aria-label="Community links">/);
  assert.match(html, /<button class="avatar-ring" id="avatarButton" type="button"/);
  assert.match(await read('community.js'), /\$\('avatarButton'\)\.addEventListener\('click'/);
  assert.doesNotMatch(html, /class="featured-copy"/);
  assert.match(html, /id="homeShuffle"[^>]*>reshuffle<\/button>/);
  assert.doesNotMatch(html, /id="homeShuffle"[^>]*aria-pressed/);
});

test('Shared sizing tokens load before page styles everywhere', async () => {
  for (const page of ['index.html','projects/index.html','server/index.html','music/index.html','tools/index.html','workspace/index.html','updates/index.html','profiles/index.html','admin/index.html','play/index.html']) {
    const html = await read(page);
    const styles = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map(m => m[1]);
    assert.match(styles[0], /^\/tokens\.css\?v=/, page);
    assert.equal(styles.filter(s => s.startsWith('/tokens.css?')).length, 1, page);
  }
});
