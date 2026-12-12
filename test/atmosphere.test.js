import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ListeningRoom, validTrack, cleanName } from '../listening.js';

test('Listener sessions count once, change tracks and expire', () => {
  const room = new ListeningRoom();
  assert.deepEqual(room.beat('a', 'track-124', 100), { total: 1, same: 1 });
  assert.deepEqual(room.beat('a', 'track-124', 200), { total: 1, same: 1 });
  assert.deepEqual(room.beat('b', 'track-124', 300), { total: 2, same: 2 });
  assert.deepEqual(room.beat('a', 'intro-wiv', 400), { total: 2, same: 1 });
  assert.deepEqual(room.beat('b', null, 500), { total: 1, same: 0 });
  assert.deepEqual(room.count(90400), { total: 0, same: 0 });
  assert.equal(validTrack('local-private.mp3'), false);
  assert.equal(validTrack('intro-wiv'), true);
  assert.equal(validTrack('track-144'), true);
});

test('Atmosphere controls and shared audio hooks are present', async () => {
  const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
  const player = await readFile(new URL('../public/music-player.js', import.meta.url), 'utf8');
  const weather = await readFile(
    new URL('../public/weather-interaction.js', import.meta.url),
    'utf8'
  );
  const atmosphere = await readFile(new URL('../public/atmosphere.js', import.meta.url), 'utf8');
  for (const id of [
    'idleMode',
    'shareListening',
    'idleExit',
    'homeListenerCount',
    'musicListenerCount',
    'musicListeningRows',
    'listeningName',
    'publishListeningName',
    'visitCount'
  ]) {
    assert.ok(html.includes('id="' + id + '"'));
  }
  assert.doesNotMatch(player, /getByteFrequencyData/);
  assert.doesNotMatch(weather, /ngpSiteMusic|weatherPulse/);
  assert.ok(atmosphere.includes('60000'));
  assert.ok(atmosphere.includes('dialog[open]'));
  assert.ok(atmosphere.includes('share.checked'));
  new Function(player);
  new Function(weather);
  new Function(atmosphere);
});

test('Public listening groups songs and only displays valid opt-in names', () => {
  const room = new ListeningRoom();
  room.beat('a', 'track-124', 100, 'Nick');
  room.beat('b', 'track-124', 101, '<script>');
  room.beat('c', 'intro-wiv', 102);
  const snapshot = room.activity(103, 'track-124');
  assert.deepEqual(snapshot, {
    total: 3,
    same: 2,
    songs: [
      { track: 'track-124', count: 2, names: ['Nick'] },
      { track: 'intro-wiv', count: 1, names: [] }
    ]
  });
  assert.equal(cleanName('  someone  '), 'someone');
  room.beat('a', null, 104);
  assert.equal(
    room.activity(105).songs.some((row) => row.names.includes('Nick')),
    false
  );
  assert.equal(room.activity(90103).total, 0);
});
