import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VisitorCount, HubLive } from '../live.js';
import { readFile } from 'node:fs/promises';

test('Visitor heartbeats deduplicate, leave and expire', () => {
  const visitors = new VisitorCount();
  assert.equal(visitors.update('a', 100), 1);
  assert.equal(visitors.update('a', 200), 1);
  assert.equal(visitors.update('b', 300), 2);
  assert.equal(visitors.update('a', 400, true), 1);
  assert.equal(visitors.update(null, 90300), 0);
});

function peer(id) {
  return {
    readyState: 1,
    attachment: { id, muted: true, window: 0, messages: 0 },
    sent: [],
    deserializeAttachment() {
      return this.attachment;
    },
    serializeAttachment(value) {
      this.attachment = value;
    },
    send(value) {
      this.sent.push(JSON.parse(value));
    },
    close() {
      this.readyState = 3;
    }
  };
}

test('Voice signals stay inside a room and cannot spoof sender IDs', () => {
  const a = peer('a'),
    b = peer('b'),
    c = peer('c');
  const room = new HubLive({ getWebSockets: () => [a, b, c] });
  room.webSocketMessage(
    a,
    JSON.stringify({
      type: 'signal',
      to: 'b',
      from: 'c',
      description: { type: 'offer', sdp: 'example' }
    })
  );
  assert.equal(b.sent.length, 1);
  assert.equal(b.sent[0].from, 'a');
  assert.equal(c.sent.length, 0);
  room.webSocketMessage(
    a,
    JSON.stringify({ type: 'signal', to: 'outside', candidate: { candidate: 'test' } })
  );
  assert.equal(b.sent.length, 1);
  room.webSocketMessage(a, JSON.stringify({ type: 'mute', muted: false }));
  assert.equal(a.attachment.muted, false);
  assert.equal(c.sent[0].id, 'a');
  room.webSocketClose(a, 1000);
  assert.equal(c.sent[1].type, 'left');
});

test('Voice and visitor UI, boot screen and weather settings are wired', async () => {
  const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
  for (const id of [
    'liveVisitors',
    'headerVisitors',
    'voiceDialog',
    'voiceMic',
    'voiceLeave',
    'hubBoot',
    'glassWeather'
  ])
    assert.ok(html.includes('id="' + id + '"'));
  const voice = await readFile(new URL('../public/voice.js', import.meta.url), 'utf8');
  const weather = await readFile(
    new URL('../public/weather-interaction.js', import.meta.url),
    'utf8'
  );
  const preferences = await readFile(new URL('../public/atmosphere.js', import.meta.url), 'utf8');
  assert.ok(voice.includes('getUserMedia'));
  assert.ok(voice.includes('microphone.stop()'));
  assert.ok(voice.includes('replaceTrack(null)'));
  assert.ok(weather.includes('drawRain(dt, light)') && weather.includes('drawSnow(dt, light)'));
  assert.ok(weather.includes('Math.max(0.45, quality - 0.15)'));
  assert.ok(preferences.includes('root.dataset.glass'));
  new Function(voice);
  new Function(weather);
});
