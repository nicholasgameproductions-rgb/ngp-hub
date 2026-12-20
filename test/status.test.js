import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeStatus, queryStatus, retryDelay, createStatusService } from '../worker.js';
test('normalizes actual public status shape and numeric strings', () => {
  const now = Date.now();
  const r = normalizeStatus(
    {
      server: {
        online: true,
        lastChecked: now,
        players: { online: '3', max: 100 },
        ping: { time: '91' },
        version: '1.12.2'
      }
    },
    'current',
    now
  );
  assert.equal(r.server.players.online, 3);
  assert.equal(r.server.ping.time, 91);
  assert.equal(r.success, true);
});
test('does not convert missing fields into zero', () => {
  const r = normalizeStatus({ server: { online: false } }, 'current');
  assert.equal(r.server.players.online, null);
  assert.equal(r.server.ping.time, null);
});
test('rejects stale or malformed reports', () => {
  assert.throws(() =>
    normalizeStatus({ server: { online: true, lastChecked: 1 } }, 'current', 200000)
  );
  assert.throws(() => normalizeStatus({ server: { online: 'false' } }, 'current'));
});
test('queries the public server address', async () => {
  const urls = [];
  const r = await queryStatus(async (url) => {
    urls.push(url);
    return Response.json({
      success: true,
      server: { online: true, players: { online: 4, max: 100 } }
    });
  });
  assert.match(urls[0], /play\.nicholasgp\.lol$/);
  assert.equal(r.source, 'play.nicholasgp.lol');
  assert.equal(urls.length, 1);
  assert.equal(r.server.players.online, 4);
});
test('all upstream failures remain unknown', async () => {
  const r = await queryStatus(async () => new Response('', { status: 503 }));
  assert.equal(r.success, false);
  assert.equal(r.attempts.length, 1);
});

test('429 stops immediately, respects Retry-After', async () => {
  let calls = 0;
  const r = await queryStatus(async () => {
    calls++;
    return new Response('', { status: 429, headers: { 'Retry-After': '900' } });
  });
  assert.equal(calls, 1);
  assert.equal(r.rateLimited, true);
  assert.equal(r.retryMs, 900000);
});
test('Retry-After supports date and minimum cooldown', () => {
  assert.equal(retryDelay('1', 0), 300000);
  assert.equal(retryDelay('Thu, 01 Jan 1970 00:15:00 GMT', 0), 900000);
});
test('single-flight, cache, stale fallback and cooldown', async () => {
  let now = 1000,
    calls = 0,
    limited = false;
  const query = async () => {
    calls++;
    return limited
      ? { success: false, rateLimited: true, retryMs: 600000 }
      : { success: true, server: { online: true, players: { online: 7, max: 100 } } };
  };
  const status = createStatusService({ query, clock: () => now });
  const [a, b] = await Promise.all([status(), status()]);
  assert.equal(calls, 1);
  assert.deepEqual(a, b);
  now += 119999;
  assert.equal((await status()).server.players.online, 7);
  assert.equal(calls, 1);
  now += 1;
  limited = true;
  const r = await status();
  assert.equal(r.stale, true);
  assert.equal(r.server.players.online, 7);
  assert.equal(r.retryAfterSeconds, 600);
  now += 599999;
  await status();
  assert.equal(calls, 2);
  now += 1;
  limited = false;
  assert.equal((await status()).stale, false);
  assert.equal(calls, 3);
});
test('first failure remains unknown and is cached', async () => {
  let calls = 0;
  const service = createStatusService({
    query: async () => {
      calls++;
      return { success: false, rateLimited: true, retryMs: 300000 };
    },
    clock: () => 1000
  });
  const a = await service(),
    b = await service();
  assert.equal(a.success, false);
  assert.equal(b.rateLimited, true);
  assert.equal(calls, 1);
});
test('new isolate honors cached retry deadline', async () => {
  let now = 1000,
    calls = 0,
    record;
  const cache = {
    match: async () => (record ? Response.json(record) : undefined),
    put: async (k, r) => {
      record = await r.json();
    }
  };
  const query = async () => {
    calls++;
    return { success: false, rateLimited: true, retryMs: 300000 };
  };
  await createStatusService({ query, clock: () => now })(cache, 'key');
  now += 5000;
  const r = await createStatusService({ query, clock: () => now })(cache, 'key');
  assert.equal(calls, 1);
  assert.equal(r.retryAfterSeconds, 295);
});

test('a missing custom address falls back to the host listing',async()=>{
  const seen=[];
  const r=await queryStatus(async url=>{
    seen.push(url);
    if(seen.length===1) return new Response(null,{status:404});
    return Response.json({server:{online:false}});
  });
  assert.equal(r.source,'nicholasgp.eagler.host');
  assert.equal(r.server.online,false);
  assert.equal(seen.length,2);
});
