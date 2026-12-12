import { readFile, writeFile } from 'node:fs/promises';

const site = 'https://nicholasgp.lol';
const publicDir = new URL('../public/', import.meta.url);
const pages = {
  projects: ['Projects / NGP', 'Browse my Minecraft client, server, web projects and developer tools. Source code and live sites are linked here.'],
  server: [
    'NicholasSMP / NGP',
    'NicholasSMP Season 2 — Minecraft 1.12.2 server status, connection address, game modes and how to join.'
  ],
  music: ['Music / NGP', 'Listen to the NGP music library, save favorites, build a queue or play your own local audio.'],
  tools: [
    'Developer tools / NGP',
    'Create animated typing SVGs, format JSON, calculate Minecraft coordinates and use browser-based file and text tools.'
  ],
  workspace: [
    'Workspace / NGP',
    'Keep notes, tasks and code snippets, with a focus timer and stopwatch. Your workspace stays in this browser.'
  ],
  updates: ['Updates / NGP', 'Recent public repository activity from Nicholas Game Productions.']
};

function render(home, page, title, description) {
  const url = site + '/' + page + '/';
  // Do not edit the generated pages by hand; sync will overwrite the lot.
  return home
    .replace(
      '<!doctype html>',
      '<!doctype html>\n<!-- Generated from public/index.html. Edit that file, then run npm run sync. -->'
    )
    .replace(/<title>[^<]*<\/title>/, '<title>' + title + '</title>')
    .replace(
      /(<meta (?:name="description"|property="og:description") content=")[^"]*(")/g,
      '$1' + description + '$2'
    )
    .replace(/(<meta property="og:title" content=")[^"]*(")/, '$1' + title + '$2')
    .replace(
      /(<link rel="canonical" href="|<meta property="og:url" content=")[^"]*(")/g,
      '$1' + url + '$2'
    )
    .replace('data-page="home"', 'data-page="' + page + '"')
    .replace(/(<a\b[^>]*data-nav="([^"]+)"[^>]*)(>)/g, (_, tag, route, close) => tag.replace(/\s+aria-current="page"/g, '') + (route === page ? ' aria-current="page"' : '') + close)
    .replace(/<h([12])([^>]*\bid="heading-([^"]+)"[^>]*)>([^<]*)<\/h[12]>/g, (_, level, attrs, route, text) => '<h' + (route === page ? '1' : '2') + attrs + '>' + text + '</h' + (route === page ? '1' : '2') + '>')
    .replace(/<section\b[^>]*\bdata-route="[^"]+"[^>]*>/g, (tag) => {
      const route = tag.match(/data-route="([^"]+)"/)[1];
      const visible = tag.replace(/\s+hidden(?=\s|>)/, '');
      return route === page ? visible : visible.slice(0, -1) + ' hidden>';
    });
}

const home = await readFile(new URL('index.html', publicDir), 'utf8');
const check = process.argv.includes('--check');

for (const [page, [title, description]] of Object.entries(pages)) {
  const path = new URL(page + '/index.html', publicDir);
  const html = render(home, page, title, description);
  if (check) {
    if ((await readFile(path, 'utf8')) !== html) {
      console.error(page + ': run npm run sync');
      process.exitCode = 1;
    }
  } else {
    await writeFile(path, html);
  }
}

const publicRoutes = [
  '/',
  '/play/',
  ...Object.keys(pages).map((page) => '/' + page + '/'),
  '/profiles/'
];
const robots =
  'User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /client/files/\n\nSitemap: ' +
  site +
  '/sitemap.xml\n';
const sitemap =
  '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  publicRoutes.map((path) => '  <url><loc>' + site + path + '</loc></url>').join('\n') +
  '\n</urlset>\n';
for (const [file, content] of [
  ['robots.txt', robots],
  ['sitemap.xml', sitemap]
]) {
  const path = new URL(file, publicDir);
  if (check) {
    if ((await readFile(path, 'utf8')) !== content) {
      console.error(file + ': run npm run sync');
      process.exitCode = 1;
    }
  } else await writeFile(path, content);
}
