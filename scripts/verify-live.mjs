import { readFile } from 'node:fs/promises';

const root = new URL(process.argv[2] || 'https://nicholasgp.lol/');
const local = new URL('../public/', import.meta.url);
const pages = ['', 'projects/', 'server/', 'music/', 'tools/', 'workspace/', 'updates/', 'profiles/', 'admin/', 'play/'];
const styles = html => [...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map(match => match[1]);

async function get(url) {
  const response = await fetch(url, {
    cache: 'no-store',
    signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new Error(url + ': HTTP ' + response.status);
  return response.text();
}

for (const path of pages) {
  try {
    const expected = styles(await readFile(new URL(path + 'index.html', local), 'utf8'));
    const actual = styles(await get(new URL(path, root)));
    if (JSON.stringify(expected) !== JSON.stringify(actual)) {
      throw new Error('stylesheet versions differ\n  expected: ' + expected.join(', ') +
        '\n  live: ' + actual.join(', '));
    }
    console.log('/' + path + ': current');
  } catch (error) {
    console.error('/' + path + ': ' + error.message);
    process.exitCode = 1;
  }
}
for (const file of ['tokens.css', 'design-system.css', 'site.css', 'hub-finish.css']) {
  try {
    const html = await readFile(new URL('index.html', local), 'utf8');
    const path = styles(html).find(link => link.startsWith('/' + file + '?'));
    if (!path) throw new Error('missing local stylesheet link');
    const live = await get(new URL(path, root));
    const expected = await readFile(new URL(file, local), 'utf8');
    if (live.replace(/\r\n/g, '\n') !== expected.replace(/\r\n/g, '\n')) {
      throw new Error('response differs from local source (could be a stale asset or CDN transformation)');
    }
    console.log(file + ': current');
  } catch (error) {
    console.error(file + ': ' + error.message);
    process.exitCode = 1;
  }
}
