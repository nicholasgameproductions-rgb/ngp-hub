import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const source = await readFile(new URL('../public/workbench.js', import.meta.url), 'utf8');
const cut = (a, b) => source.slice(source.indexOf(a), source.indexOf(b));
const f = new Function(
  cut('function coords(', 'function drawCoords(') +
    cut('function command(', 'function drawCommand(') +
    cut('function properties(', 'function motd()') +
    ';return {coords,command,properties}'
)();
test('Negative Minecraft chunks', () =>
  assert.match(f.coords(-17, -1, 'overworld'), /Source chunk: -2, -1/));
test('Nether scaling', () =>
  assert.match(f.coords(10, -12, 'nether'), /Destination: X 80 \/ Z -96/));
test('Legacy give command', () =>
  assert.equal(f.command('give', '@p', 'minecraft:diamond 1 0'), '/give @p minecraft:diamond 1 0'));
test('Invalid command arguments rejected', () =>
  assert.throws(() => f.command('give', '@p', 'minecraft:diamond -1 0')));
test('MOTD escaping', () => assert.equal(f.properties('§6NGP\nHi'), 'motd=\\u00a76NGP\\nHi'));
