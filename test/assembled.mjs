// Reproduce the markup visible to deferred scripts after route-panels.js runs.
import { readFile } from 'node:fs/promises';
const read = path => readFile(new URL('../public/' + path, import.meta.url), 'utf8');
const [home, bundle] = await Promise.all([read('index.html'), read('route-panels.js')]);
const panels = JSON.parse(bundle.match(/const panels = ([\s\S]*?);\n  const main/)[1]);
const rest = Object.entries(panels).filter(([route]) => route !== 'home')
  .map(([, markup]) => markup).join('\n');
export const assembled = home.replace('</main>', () => rest + '\n</main>');
