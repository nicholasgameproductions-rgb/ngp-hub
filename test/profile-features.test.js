import { test } from 'node:test';
import assert from 'node:assert/strict';
import { typingImage, validExtras, audioType, accountFeature, profileFeature } from '../profile-features.js';
const extras = { bioEffect: 'type', cursor: 'crosshair', cursorImage: '', hotX: 0, hotY: 31 };
test('Profile extras reject arbitrary CSS and executable image formats', () => {
  assert.deepEqual(validExtras(extras), extras);
  for (const x of [
    { ...extras, hotX: 32 },
    { ...extras, cursor: 'url(evil)' },
    { ...extras, cursor: 'custom' },
    { ...extras, cursorImage: 'data:image/svg+xml;base64,AAAA' }
  ])
    assert.equal(validExtras(x), null);
});
test('Audio file signatures reject HTML and recognize supported audio', () => {
  const b = (s) => new TextEncoder().encode(s);
  assert.equal(audioType(b('<html>bad file</html>')), '');
  assert.equal(audioType(b('OggS12345678')), 'audio/ogg');
  assert.equal(audioType(b('ID3123456789')), 'audio/mpeg');
  assert.equal(audioType(b('RIFF1234WAVE')), 'audio/wav');
  assert.equal(audioType(b('1234ftyp1234')), 'audio/mp4');
});
test('Private features require authentication and mutations require same origin', async () => {
  const ctx = { sql: {}, session: async () => null, env: {}, permit: () => true };
  for (const op of ['settings', 'friends', 'analytics', 'security'])
    assert.equal(
      (await accountFeature(ctx, new Request('https://hub.example/api/account/features/' + op), op))
        .status,
      401
    );
  assert.equal(
    (
      await accountFeature(
        ctx,
        new Request('https://hub.example/api/account/features/settings', {
          method: 'POST',
          headers: { Origin: 'https://evil.example' }
        }),
        'settings'
      )
    ).status,
    403
  );
  assert.equal(
    (
      await accountFeature(
        ctx,
        new Request('https://hub.example/api/account/features/admin/list'),
        'admin/list'
      )
    ).status,
    403
  );
});

test('Advanced creator controls are allowlisted and discovery is explicit', () => {
  const x = {
    ...extras,
    font: 'mono',
    nameEffect: 'glow',
    radius: 0,
    blur: 24,
    cardWidth: 'wide',
    linkMotion: 'lift',
    discover: true
  };
  assert.deepEqual(validExtras(x), x);
  for (const bad of [
    { font: 'url(x)' },
    { nameEffect: 'html' },
    { radius: 33 },
    { blur: -1 },
    { cardWidth: 'huge' },
    { linkMotion: 'javascript' },
    { discover: 'true' }
  ])
    assert.equal(validExtras({ ...x, ...bad }), null);
});

test('Public profiles accept only NGP typing images and preserve the text fallback', () => {
  const url = 'https://ngp-typing-svg.nicholasgameproductions.workers.dev/api?lines=hello%7C~%7Cworld&separator=%7C~%7C&color=e5a7bb';
  assert.deepEqual(typingImage(url), {url, text: 'hello\nworld'});
  assert.equal(validExtras({...extras, typingImage: '![NGP]('+url+')'}).typingImage,url);
  const gif = url.replace('/api?', '/typing.gif?');
  assert.equal(validExtras({...extras,typingImage:gif}).typingImage,gif);
  assert.deepEqual(validExtras({...extras,typingImage:''}),extras);
  for(const bad of [
    'https://evil.example/api?lines=hi',
    'https://ngp-typing-svg.nicholasgameproductions.workers.dev.evil.example/api?lines=hi',
    'javascript:alert(1)',
    'data:image/svg+xml;base64,AAA',
    url.replace('/api?', '/demo?'),
    url.replace('https:', 'http:'),
    url+'&lines=duplicate',
    url+'#fragment',
    url.replace('hello%7C~%7Cworld', '%FF'),
    url.replace('hello%7C~%7Cworld','x'.repeat(101)),
    url+' &bad=1'
  ]) assert.equal(validExtras({...extras,typingImage:bad}),null);
});

test('Profiles accept canonical typing SVG and GIF links without opening arbitrary same-origin paths', () => {
 const url='https://nicholasgp.lol/typingsvg/api?lines=hello';
 assert.equal(typingImage(url).url,url);
 assert.equal(typingImage(url.replace('/api?', '/typing.gif?')).url,url.replace('/api?', '/typing.gif?'));
 assert.equal(typingImage('https://nicholasgp.lol/api?lines=hello'),null);
 assert.equal(typingImage('https://nicholasgp.lol.evil.example/typingsvg/api?lines=hello'),null);
});
