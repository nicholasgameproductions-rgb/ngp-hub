(() => {
  'use strict';
  const $ = (id) => document.getElementById(id),
    root = document.documentElement,
    audio = $('profileAudio');

  // Muffle the music when the tab loses focus. Don't jumpscare the whole room.
  function createFocusAudio(audio, doc, win) {
    const AudioContext = win.AudioContext || win.webkitAudioContext;
    if (!AudioContext) return { unlock() {}, sync() {} };

    audio.crossOrigin = 'anonymous';
    let context,
      dry,
      wet,
      attached = false,
      lastAway;
    let focused = doc.hasFocus();
    function away() {
      return doc.hidden || !focused;
    }

    function fade(param, value) {
      const now = context.currentTime;
      if (typeof param.cancelAndHoldAtTime === 'function') {
        param.cancelAndHoldAtTime(now);
      } else {
        param.cancelScheduledValues(now);
      }
      param.setTargetAtTime(value, now, 0.18);
    }

    function sync() {
      if (!attached) return;
      const next = away();
      if (next === lastAway) return;
      lastAway = next;
      fade(dry.gain, next ? 0 : 1);
      fade(wet.gain, next ? 0.72 : 0);
    }

    function connect() {
      if (attached || context.state !== 'running') return;
      dry = context.createGain();
      wet = context.createGain();
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 780;
      filter.Q.value = 0.707;
      lastAway = away();
      dry.gain.value = lastAway ? 0 : 1;
      wet.gain.value = lastAway ? 0.72 : 0;
      const source = context.createMediaElementSource(audio);
      source.connect(dry);
      source.connect(filter);
      filter.connect(wet);
      dry.connect(context.destination);
      wet.connect(context.destination);
      attached = true;
    }

    function unlock() {
      try {
        if (!context) context = new AudioContext();
        if (context.state === 'running') connect();
        else
          context
            .resume()
            .then(connect)
            .catch(() => {});
      } catch {}
    }

    doc.addEventListener('visibilitychange', () => {
      focused = doc.hasFocus();
      sync();
    });
    win.addEventListener('blur', () => {
      focused = false;
      sync();
    });
    win.addEventListener('focus', () => {
      focused = true;
      sync();
      if (context && context.state !== 'running') unlock();
    });
    doc.addEventListener('pointerdown', unlock, true);
    doc.addEventListener('keydown', unlock, true);
    audio.addEventListener('playing', unlock);
    return { unlock, sync };
  }
  const focusAudio = createFocusAudio(audio, document, window);

  const catalog = new Map((window.NGP_HUB_TRACKS || []).map((t) => [t.id, t]));
  if (!catalog.has('track-145'))
    catalog.set('track-145', {
      id: 'track-145',
      title: 'i love u. - slowed + reverb - wiv',
      file: 'track-145.ogg'
    });
  const slugPattern = /^[a-z0-9][a-z0-9_-]{2,23}$/,
    keyPattern = /^[a-f0-9]{64}$/;
  const pathUser = location.pathname.match(/^\/([a-z0-9][a-z0-9_-]{2,23})\/?$/i)?.[1];
  const requested = (
    (pathUser && pathUser.toLowerCase() !== 'profiles' ? pathUser : '') ||
    new URLSearchParams(location.search).get('u') ||
    ''
  ).toLowerCase();
  if (requested) {
    document.body.classList.add('public-profile');
    $('accountWelcome').hidden = true;
    document.querySelector('.profile-workspace').hidden = false;
    $('namePreview').textContent = 'Loading profile…';
    $('handlePreview').textContent = '@' + requested;
    $('initial').hidden = true;
  }
  let oauthBusy = '',
    authReady = false;
  const authTitles = {
    login: 'Sign in',
    register: 'Create account',
    recover: 'Reset password',
    password: 'Account settings'
  };
  let account = null,
    authVersion = 0,
    authMode = 'login',
    authBusy = false,
    google = { enabled: false, linked: false, pending: false },
    discordLogin = { enabled: false, linked: false, pending: false },
    claimProvider = 'google';
  let saved = null,
    avatar = '',
    background = '',
    cursorImage = '',
    cursorVariants = new Map(),
    cursorRender = 0,
    playlist = [],
    index = 0,
    busy = false,
    uploading = 0;
  audio.volume = 0.25;
  const songFields = ['song1', 'song2', 'song3', 'song4', 'song5'];
  for (const id of songFields)
    for (const t of catalog.values()) {
      const option = document.createElement('option');
      option.value = t.id;
      option.textContent = t.title;
      $(id).append(option);
    }
  const status = (text, editing = true) =>
    ($(editing ? 'formStatus' : 'publicStatus').textContent = text);
  const editKey = (slug) => {
    try {
      return localStorage.getItem('ngp-profile-key:' + slug) || '';
    } catch {
      return '';
    }
  };
  function shareURL(slug) {
    return location.origin + '/' + encodeURIComponent(slug);
  }
  async function api(slug, method = 'GET', data, key, op = '') {
    const headers = {};
    if (data) headers['Content-Type'] = 'application/json';
    if (key) headers.Authorization = 'Bearer ' + key;
    const response = await fetch('/api/profiles/' + encodeURIComponent(slug) + op, {
      method,
      credentials: 'same-origin',
      headers,
      body: data ? JSON.stringify(data) : undefined,
      cache: 'no-store',
      ...(method === 'GET' ? { signal: AbortSignal.timeout(8000) } : {})
    });
    let result;
    try {
      result = await response.json();
    } catch {
      throw Error('Profile service unavailable.');
    }
    if (!response.ok) throw Error(result.error || 'Request failed.');
    return result;
  }
  function setTrack(i, play = false) {
    if (!playlist.length) return;
    index = (i + playlist.length) % playlist.length;
    const track = catalog.get(playlist[index]);
    audio.src = track.url || '/api/audio/' + encodeURIComponent(track.file);
    audio.load();
    $('trackTitle').textContent = track.title;
    $('trackIndex').textContent = index + 1 + ' / ' + playlist.length;
    $('seek').value = 0;
    $('seek').setAttribute('aria-disabled', 'true');
    $('seek').setAttribute('aria-valuetext', 'Loading track duration');
    $('time').textContent = '0:00';
    $('duration').textContent = '0:00';
    for (const [i, button] of [...$('playlist').children].entries())
      button.setAttribute('aria-current', String(i === index));
    if (play) {
      audio
        .play()
        .then(() => status('', false))
        .catch(() => status('Press Play to retry.', false));
    }
  }
  function setPlaylist(songs) {
    const next = [...new Set(songs.filter((id) => catalog.has(id)))].slice(0, 5);
    if (JSON.stringify(next) === JSON.stringify(playlist)) return;
    audio.pause();
    playlist = next;
    $('player').hidden = !playlist.length;
    $('playlist').replaceChildren();
    if (!playlist.length) {
      audio.removeAttribute('src');
      audio.load();
      return;
    }
    for (const [i, id] of playlist.entries()) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = i + 1 + '. ' + catalog.get(id).title;
      b.addEventListener('click', () => setTrack(i, true));
      $('playlist').append(b);
    }
    setTrack(0);
  }
  $('playSong').onclick = () => {
    if (!playlist.length) return;
    if (audio.paused) {
      audio
        .play()
        .then(() => status('', false))
        .catch(() => status('Audio unavailable. Try again.', false));
    } else audio.pause();
  };
  $('nextSong').onclick = () => setTrack(index + 1, true);
  $('previousSong').onclick = () => setTrack(index - 1, true);
  $('swapSongs').onclick = () => {
    const v = $('song1').value;
    $('song1').value = $('song2').value;
    $('song2').value = v;
    preview();
  };
  $('rotateSongs').onclick = () => {
    const list = songFields.map((id) => $(id).value).filter(Boolean);
    if (list.length > 1) {
      list.push(list.shift());
      songFields.forEach((id, i) => ($(id).value = list[i] || ''));
      preview();
    }
  };
  $('clearSongs').onclick = () => {
    songFields.forEach((id) => ($(id).value = ''));
    preview();
  };
  $('songSearch').oninput = () => {
    const query = $('songSearch').value.trim().toLowerCase();
    for (const id of songFields)
      for (const option of $(id).options)
        option.hidden = Boolean(
          option.value &&
            option.value !== $(id).value &&
            !option.textContent.toLowerCase().includes(query)
        );
  };
  function songTime(n) {
    return Number.isFinite(n) && n >= 0
      ? Math.floor(n / 60) + ':' + String(Math.floor(n % 60)).padStart(2, '0')
      : '0:00';
  }
  function songProgress() {
    const d = audio.duration,
      t = audio.currentTime || 0,
      valid = Number.isFinite(d) && d > 0,
      slider = $('seek');
    slider.value = valid ? Math.round(Math.max(0, Math.min(1, t / d)) * 1000) : 0;
    slider.setAttribute('aria-disabled', String(!valid));
    slider.setAttribute(
      'aria-valuetext',
      valid ? songTime(t) + ' of ' + songTime(d) : 'Track duration unavailable'
    );
    $('time').textContent = songTime(t);
    $('duration').textContent = songTime(d);
  }
  for (const event of ['loadedmetadata', 'durationchange', 'emptied', 'seeked', 'timeupdate'])
    audio.addEventListener(event, songProgress);
  audio.addEventListener('ended', () => setTrack(index + 1, true));
  for (const event of ['play', 'pause', 'ended'])
    audio.addEventListener(event, () => {
      const b = $('playSong');
      b.dataset.playing = String(!audio.paused);
      b.setAttribute('aria-label', audio.paused ? 'Play' : 'Pause');
      b.title = audio.paused ? 'Play' : 'Pause';
    });

  audio.addEventListener('error', () => {
    if (audio.getAttribute('src')) status('This track could not load. Try the other song.', false);
  });
  $('seek').oninput = () => {
    if (Number.isFinite(audio.duration) && audio.duration > 0)
      audio.currentTime = (audio.duration * Number($('seek').value)) / 1000;
    songProgress();
  };
  $('seek').addEventListener('keydown', (e) => {
    if (
      ![
        'ArrowLeft',
        'ArrowDown',
        'ArrowRight',
        'ArrowUp',
        'Home',
        'End',
        'PageUp',
        'PageDown'
      ].includes(e.key)
    )
      return;
    e.preventDefault();
    const d = audio.duration;
    if (!Number.isFinite(d) || d <= 0) return;
    const delta = ['ArrowLeft', 'ArrowDown'].includes(e.key)
      ? -5
      : ['ArrowRight', 'ArrowUp'].includes(e.key)
        ? 5
        : e.key === 'PageUp'
          ? d / 10
          : -d / 10;
    audio.currentTime =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? d
          : Math.max(0, Math.min(d, audio.currentTime + delta));
    songProgress();
  });
  let visitorPrefs = { autoplay: true, mute: false, volume: null };
  try {
    const p = JSON.parse(localStorage.getItem('ngp-profile-audio'));
    if (p && typeof p === 'object') {
      if (typeof p.autoplay === 'boolean') visitorPrefs.autoplay = p.autoplay;
      if (typeof p.mute === 'boolean') visitorPrefs.mute = p.mute;
      if (Number.isInteger(p.volume) && p.volume >= 0 && p.volume <= 100)
        visitorPrefs.volume = p.volume;
    }
  } catch {}
  function saveVisitor() {
    try {
      localStorage.setItem('ngp-profile-audio', JSON.stringify(visitorPrefs));
    } catch {}
  }
  function syncVisitor() {
    const b = $('muteProfile');
    b.textContent = audio.muted ? 'Unmute' : 'Mute';
    b.setAttribute('aria-pressed', String(audio.muted));
    b.setAttribute('aria-label', audio.muted ? 'Unmute profile music' : 'Mute profile music');
    $('visitorAutoplay').checked = visitorPrefs.autoplay;
  }
  $('volume').oninput = () => {
    audio.volume = Number($('volume').value) / 100;
    if ($('editor').hidden) {
      visitorPrefs.volume = Number($('volume').value);
      saveVisitor();
    }
  };
  $('muteProfile').onclick = () => {
    audio.muted = !audio.muted;
    if ($('editor').hidden) {
      visitorPrefs.mute = audio.muted;
      saveVisitor();
    }
    syncVisitor();
  };
  $('visitorAutoplay').onchange = () => {
    visitorPrefs.autoplay = $('visitorAutoplay').checked;
    saveVisitor();
    if (!visitorPrefs.autoplay) audio.pause();
  };
  syncVisitor();
  const defaults = {
    linkStyle: 'cards',
    align: 'center',
    avatarShape: 'circle',
    opacity: 75,
    wallpaperDim: 25,
    volume: 25,
    entry: true,
    reactive: false
  };
  const platforms = [
    ['GitHub', 'github.com', 'https://github.com/', 'github'],
    ['Discord', 'discord.gg', 'https://discord.gg/', 'discord'],
    ['YouTube', 'youtube.com', 'https://youtube.com/@', 'youtube'],
    ['TikTok', 'tiktok.com', 'https://www.tiktok.com/@', 'tiktok'],
    ['Instagram', 'instagram.com', 'https://instagram.com/', 'instagram'],
    ['Spotify', 'open.spotify.com', 'https://open.spotify.com/', 'spotify'],
    ['Twitch', 'twitch.tv', 'https://twitch.tv/', 'twitch'],
    ['X', 'x.com', 'https://x.com/', 'x'],
    ['Roblox', 'roblox.com', 'https://www.roblox.com/', 'game'],
    ['Steam', 'steamcommunity.com', 'https://steamcommunity.com/id/', 'game'],
    ['SoundCloud', 'soundcloud.com', 'https://soundcloud.com/', 'music']
  ];
  function safeLink(value) {
    const raw = String(value || '').trim();
    if (!raw || /\s/.test(raw)) return '';
    try {
      const u = new URL(/^[a-z][a-z\d+.-]*:/i.test(raw) ? raw : 'https://' + raw);
      if (
        u.protocol !== 'https:' ||
        u.username ||
        u.password ||
        !u.hostname.includes('.') ||
        u.href.length > 400
      )
        return '';
      return u.href;
    } catch {
      return '';
    }
  }
  function platform(url) {
    try {
      const host = new URL(url).hostname.toLowerCase().replace(/^www\./, '');
      if (host === 'youtu.be') return platforms[2];
      if (host === 'discord.com' || host === 'discordapp.com') return platforms[1];
      if (host === 'twitter.com') return platforms[7];
      return (
        platforms.find((p) => host === p[1] || host.endsWith('.' + p[1])) || [
          host,
          host,
          '',
          'link'
        ]
      );
    } catch {
      return ['Website', '', '', 'link'];
    }
  }
  const iconPaths = {
    github:
      'M9 19c-4 1-4-2-6-2m12 4v-3.5a3 3 0 0 0-.8-2.3c2.8-.3 5.8-1.4 5.8-6A4.7 4.7 0 0 0 18.7 6a4.4 4.4 0 0 0-.1-3S17.5 2.7 15 4a12 12 0 0 0-6 0C6.5 2.7 5.4 3 5.4 3a4.4 4.4 0 0 0-.1 3A4.7 4.7 0 0 0 4 9.2c0 4.6 3 5.7 5.8 6A3 3 0 0 0 9 17.5V21',
    discord:
      'M8 6 5 7c-2 3-3 6-3 9l5 2 1-2m8-10 3 1c2 3 3 6 3 9l-5 2-1-2M7 16c3 1 7 1 10 0M9 12h.01M15 12h.01',
    youtube: 'M3 7c0-2 2-2 9-2s9 0 9 2v10c0 2-2 2-9 2s-9 0-9-2ZM10 9l5 3-5 3Z',
    tiktok: 'M14 3v12a4 4 0 1 1-4-4m4-8c1 4 3 5 7 5',
    instagram:
      'M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4Zm5 5a4 4 0 1 0 0 8 4 4 0 1 0 0-8Zm5-2h.01',
    spotify:
      'M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20ZM6 9c5-2 9-1 12 1M7 13c4-1 7-.5 10 1M8 16c3-.7 5-.3 8 .8',
    twitch: 'M3 3h18v12l-5 5h-5l-3 3v-3H3Zm6 4v6m6-6v6',
    x: 'M4 3h4l12 18h-4ZM20 3 4 21',
    game: 'M6 7h12c3 0 4 3 4 7s-2 5-5 2l-2-2H9l-2 2c-3 3-5 2-5-2s1-7 4-7Zm1 3v4m-2-2h4m7-1h.01m3 2h.01',
    music: 'M9 18V5l12-2v13M9 18a3 3 0 1 1-3-3h3m12 1a3 3 0 1 1-3-3h3',
    link: 'M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2m3 6a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2',
    arrow: 'M7 17 17 7M7 7h10v10'
  };
  function icon(key) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'),
      path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    for (const [k, v] of Object.entries({
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '1.7',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true'
    }))
      svg.setAttribute(k, v);
    path.setAttribute('d', iconPaths[key] || iconPaths.link);
    svg.append(path);
    return svg;
  }
  let bioTimer = 0,
    lastBioKey = '';
  function displayBio(text, effect, restart = false) {
    const b = $('bioPreview'),
      key = JSON.stringify([text, effect]);
    if (!restart && key === lastBioKey) return;
    lastBioKey = key;
    clearTimeout(bioTimer);
    b.dataset.effect = effect;
    b.classList.remove('bio-animate');
    b.textContent = text;
    b.removeAttribute('aria-label');
    if (!text) return;
    if (effect === 'fade') {
      void b.offsetWidth;
      b.classList.add('bio-animate');
    }
    if (effect === 'type') {
      const chars = Array.from(text);
      let i = 0;
      b.setAttribute('aria-label', text);
      b.textContent = '';
      const tick = () => {
        b.textContent = chars.slice(0, ++i).join('');
        if (i < chars.length)
          bioTimer = setTimeout(tick, Math.max(12, Math.min(45, 2400 / chars.length)));
      };
      tick();
    }
  }
  function typingImage(value) {
    if (typeof value !== 'string' || value.length > 4200) return null;
    let url = value.trim();
    if (!url) return { url: '', text: '' };
    const markdown = /^!\[[^\]\r\n]*\]\((https:\/\/[^\r\n]+)\)$/.exec(url);
    if (markdown) url = markdown[1];
    const match = /^https:\/\/(?:ngp-typing-svg\.nicholasgameproductions\.workers\.dev\/|nicholasgp\.lol\/typingsvg\/)(?:api\/?|svg\/?|typing\.svg|gif\/?|typing\.gif|api\.gif)?\?([^\s<>"'#]+)$/.exec(url);
    if (!match || url.length > 4096) return null;
    try {
      const params = new Map();
      for (const field of match[1].split('&')) {
        const i = field.indexOf('=');
        if (i < 1) return null;
        const key = decodeURIComponent(field.slice(0, i).replace(/\+/g, ' '));
        const val = decodeURIComponent(field.slice(i + 1).replace(/\+/g, ' '));
        if (params.has(key)) return null;
        params.set(key, val);
      }
      const lines = params.get('lines') || '';
      const separator = params.get('separator') || ';';
      if (!lines.trim() || lines.length > 3000 || separator.length > 20) return null;
      const phrases = lines.split(separator).filter(s => s.trim());
      if (!phrases.length || phrases.length > 16 || phrases.some(s => Array.from(s).length > 100)) return null;
      return { url, text: phrases.join('\n'), phrases, params };
    } catch {
      return null;
    }
  }
  const typingText = $('typingImageFallback');
  let currentTyping = null;
  let typingTimer = 0;
  let typingPlaying = false;

  function stopTyping() {
    clearTimeout(typingTimer);
    typingTimer = 0;
    typingPlaying = false;
  }

  function startTyping(data) {
    stopTyping();
    typingPlaying = true;
    const { params, phrases } = data;
    const number = (raw, min, max, fallback) => {
      if (raw == null || raw.trim() === '') return fallback;
      const n = Number(raw);
      return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
    };
    const flag = (name, fallback = false) => params.has(name)
      ? /^(true|1|yes)$/i.test(params.get(name)) : fallback;
    const groups = (params.get('groups') || '').split(',').map(Number);
    const sizes = groups.every(n => Number.isInteger(n) && n > 0) &&
      groups.reduce((a, b) => a + b, 0) === phrases.length
      ? groups : flag('multiline') ? [phrases.length] : phrases.map(() => 1);
    const duration = number(params.get('duration'), 100, 30000, 3500);
    const pause = number(params.get('pause'), 0, 30000, 500);
    const delays = (params.get('delay') || '0').split(';').map(n => number(n, 0, 30000, 0));
    const widths = (params.get('width') || '500').split(';').map(n => number(n, 40, 2400, 500));
    const widest = Math.max(...widths);
    const segmenter = typeof Intl.Segmenter === 'function'
      ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
    const lines = phrases.map(phrase => segmenter
      ? Array.from(segmenter.segment(phrase), x => x.segment) : Array.from(phrase));
    let index = 0, group = 0, row = 0, completed = [];
    const repeat = flag('repeat', true);

    function next() {
      if (!typingPlaying) return;
      if (index === lines.length) {
        if (!repeat) {
          stopTyping();
          return;
        }
        index = group = row = 0;
        completed = [];
      }
      const chars = lines[index];
      const time = flag('widthSpeed')
        ? Math.max(100, duration * (widths[index] ?? widths[0]) / widest) : duration;
      const step = Math.max(12, time * .68 / chars.length);
      let count = 0;
      typingText.textContent = completed.join('\n');
      function type() {
        if (!typingPlaying) return;
        typingText.textContent = [...completed, chars.slice(0, ++count).join('')].join('\n');
        if (count < chars.length) {
          typingTimer = setTimeout(type, step);
          return;
        }
        completed.push(phrases[index++]);
        row++;
        typingTimer = setTimeout(() => {
          if (row === sizes[group] && index < lines.length) {
            completed = [];
            row = 0;
            group++;
          }
          next();
        }, Math.max(0, time - step * (chars.length - 1)) + pause);
      }
      typingTimer = setTimeout(type, delays[index] ?? delays[0]);
    }
    next();
  }

  function renderTyping(value) {
    const data = typingImage(value || '');
    if (currentTyping?.url === data?.url) return;
    stopTyping();
    currentTyping = data?.url ? data : null;
    const wrap = $('typingImagePreview');
    wrap.hidden = !currentTyping;
    typingText.textContent = '';
    if (!currentTyping) return;
    typingText.setAttribute('aria-label', data.text);
    typingText.textContent = data.text;
    startTyping(currentTyping);
  }

  function resizedCursor(source, size) {
    const key = size + ':' + source;
    if (cursorVariants.has(key)) return cursorVariants.get(key);
    const result = new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = canvas.height = size;
          const context = canvas.getContext('2d');
          if (!context) throw Error('Canvas unavailable');
          context.imageSmoothingEnabled = true;
          context.imageSmoothingQuality = 'high';
          context.drawImage(image, 0, 0, size, size);
          resolve(canvas.toDataURL('image/png'));
        } catch (error) {
          reject(error);
        }
      };
      image.onerror = () => reject(Error('Cursor image unavailable'));
      image.src = source;
    });
    cursorVariants.set(key, result);
    return result;
  }

  function applyCursor(extra) {
    const request = ++cursorRender;
    if (extra.cursor === 'custom' && extra.cursorImage) {
      const percent = Math.max(2, Math.min(150, Number(extra.cursorSize ?? 100) || 100));
      const size = Math.max(1, Math.round(32 * percent / 100));
      const hotX = Math.max(0, Math.min(size - 1, Math.round((Number(extra.hotX) || 0) * size / 32)));
      const hotY = Math.max(0, Math.min(size - 1, Math.round((Number(extra.hotY) || 0) * size / 32)));
      resizedCursor(extra.cursorImage, size)
        .then((image) => {
          if (request === cursorRender)
            root.style.cursor = 'url("' + image + '") ' + hotX + ' ' + hotY + ', auto';
        })
        .catch(() => {
          if (request === cursorRender)
            root.style.cursor =
              'url("' + extra.cursorImage + '") ' + (Number(extra.hotX) || 0) + ' ' +
              (Number(extra.hotY) || 0) + ', auto';
        });
      return;
    }
    root.style.cursor = ['crosshair', 'pointer'].includes(extra.cursor) ? extra.cursor : 'auto';
  }

  function display(p) {
    const style = { ...defaults, ...p.appearance };
    const extra = p.extras || {},
      card = $('card');
    card.dataset.font = extra.font || 'system';
    card.dataset.nameEffect = extra.nameEffect || 'none';
    card.dataset.cardWidth = extra.cardWidth || 'normal';
    card.dataset.linkMotion = extra.linkMotion || 'none';
    card.style.setProperty('--profile-radius', (extra.radius ?? 12) + 'px');
    card.style.setProperty('--profile-blur', (extra.blur ?? 12) + 'px');
    applyCursor(extra);
    root.style.setProperty('--accent', p.accent);
    root.style.setProperty('--bg', p.color);
    root.style.setProperty('--card-opacity', String(style.opacity / 100));
    root.style.setProperty('--wallpaper-dim', String(style.wallpaperDim / 100));
    root.dataset.weather = p.weather;
    $('card').dataset.layout = p.layout;
    $('card').dataset.align = style.align;
    $('card').dataset.avatarShape = style.avatarShape;
    $('namePreview').textContent = p.name || 'your name';
    $('handlePreview').textContent = '@' + (p.slug || 'username');
    displayBio(p.bio || '', extra.bioEffect || 'none');
    renderTyping(extra.typingImage);
    $('initial').textContent = (p.name || '?').slice(0, 1).toUpperCase();
    $('avatarPreview').hidden = !p.avatar;
    $('initial').hidden = Boolean(p.avatar);
    if (p.avatar) {
      if ($('avatarPreview').getAttribute('src') !== p.avatar) $('avatarPreview').src = p.avatar;
    } else $('avatarPreview').removeAttribute('src');
    const wall = p.background ? 'url("' + p.background + '")' : 'none';
    if ($('wallpaper').style.backgroundImage !== wall) $('wallpaper').style.backgroundImage = wall;
    $('linksPreview').dataset.style = style.linkStyle;
    $('linksPreview').replaceChildren();
    for (const item of p.links) {
      const href = safeLink(item.url);
      if (!href || !item.label) continue;
      const service = platform(href);
      const a = document.createElement('a');
      a.href = href;
      a.target = '_blank';
      a.rel = 'noopener noreferrer nofollow ugc';
      a.title = item.label + ' · ' + new URL(href).hostname;
      a.setAttribute('aria-label', a.title);
      a.className = 'public-link';
      if (saved?.slug === p.slug)
        a.addEventListener('click', () => {
          if ($('editor').hidden)
            fetch('/api/profiles/' + encodeURIComponent(p.slug) + '/click', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ url: href }),
              keepalive: true
            }).catch(() => {});
        });
      if (item.featured) a.dataset.featured = 'true';
      const badge = document.createElement('span');
      badge.className = 'link-icon';
      badge.append(icon(service[3]));
      const words = document.createElement('span');
      words.className = 'link-copy';
      const title = document.createElement('strong');
      title.textContent = item.label;
      words.append(title);
      const desc = document.createElement('small');
      desc.textContent = item.description || new URL(href).hostname;
      words.append(desc);
      const arrow = icon('arrow');
      arrow.classList.add('link-arrow');
      a.append(badge, words, arrow);
      $('linksPreview').append(a);
    }
    setPlaylist(p.songs);
  }
  function appearance() {
    return {
      linkStyle: $('linkStyle').value,
      align: $('align').value,
      avatarShape: $('avatarShape').value,
      opacity: Number($('opacity').value),
      wallpaperDim: Number($('wallpaperDim').value),
      volume: Number($('defaultVolume').value),
      entry: $('entryEnabled').checked,
      reactive: false
    };
  }
  function collect() {
    const links = [...$('linkFields').children]
      .map((row) => ({
        label: row.querySelector('.link-label').value.trim(),
        url:
          safeLink(row.querySelector('.link-url').value) ||
          row.querySelector('.link-url').value.trim(),
        description: row.querySelector('.link-desc').value.trim(),
        featured: row.querySelector('.link-feature').checked
      }))
      .filter((l) => l.label || l.url || l.description);
    return {
      slug: $('slug').value.trim().toLowerCase(),
      name: $('name').value.trim(),
      bio: $('bio').value,
      accent: $('accent').value,
      color: $('color').value,
      layout: $('layout').value,
      weather: $('weather').value,
      avatar,
      background,
      songs: songFields.map((id) => $(id).value).filter(Boolean),
      links,
      appearance: appearance(),
      extras: {
        discover: $('discoverEnabled').checked,
        font: $('profileFont').value,
        nameEffect: $('nameEffect').value,
        cardWidth: $('cardWidth').value,
        linkMotion: $('linkMotion').value,
        radius: Number($('cardRadius').value),
        blur: Number($('cardBlur').value),
        bioEffect: $('bioEffect').value,
        typingImage: typingImage($('typingImage').value)?.url ?? $('typingImage').value.trim(),
        cursor: $('cursorMode').value,
        cursorImage,
        cursorSize: Number($('cursorSize').value),
        hotX: Math.max(0, Math.min(31, Math.floor(Number($('hotX').value) || 0))),
        hotY: Math.max(0, Math.min(31, Math.floor(Number($('hotY').value) || 0)))
      }
    };
  }
  let baseline = '',
    dirty = false,
    lastPreviewVolume = -1;
  function updateLinks() {
    const rows = [...$('linkFields').children];
    $('linkCount').textContent = rows.length + ' / 12';
    $('addLink').disabled = rows.length >= 12;
    $('quickAdd').disabled = rows.length >= 12;
    rows.forEach((row, i) => {
      row.querySelector('.link-up').disabled = i === 0;
      row.querySelector('.link-down').disabled = i === rows.length - 1;
    });
  }
  $('copyAddress').onclick = async () => {
    const slug = $('slug').value.trim().toLowerCase();
    if (!slugPattern.test(slug)) {
      status('Choose a valid username first.');
      return;
    }
    try {
      await copy(shareURL(slug));
      status('Profile URL copied.');
    } catch {
      status(shareURL(slug));
    }
  };
  function preview() {
    const p = collect();
    $('cursorSizeValue').textContent = p.extras.cursorSize + '%';
    display(p);
    if (lastPreviewVolume !== p.appearance.volume) {
      lastPreviewVolume = p.appearance.volume;
      audio.volume = p.appearance.volume / 100;
      $('volume').value = p.appearance.volume;
    }
    $('profileAddress').textContent = p.slug ? shareURL(p.slug) : 'Choose your username';
    $('bioLength').textContent = $('bio').value.length + ' / 400';
    const typed = $('typingImage').value.trim();
    const validTyping = typingImage(typed);
    $('typingImage').setAttribute('aria-invalid', String(!validTyping));
    $('typingImageNote').textContent = !typed ? 'Optional. Appears below your bio.' : validTyping ? 'Ready to publish.' : 'Paste a valid NGP Typing SVG or GIF URL (or Markdown image link).';
    for (const id of ['opacity', 'wallpaperDim', 'defaultVolume'])
      $(id + 'Value').textContent = $(id).value + '%';
    updateLinks();
    dirty = Boolean(baseline && JSON.stringify(p) !== baseline);
    $('saveState').textContent = dirty
      ? 'Unsaved changes'
      : saved
        ? 'All changes saved'
        : 'Not published';
  }
  function addLink(label = '', url = '', description = '', featured = false) {
    if ($('linkFields').children.length >= 12) {
      status('You can add up to 12 links.');
      return;
    }
    const row = document.createElement('div');
    row.className = 'link-row';
    const heading = document.createElement('div');
    heading.className = 'link-row-heading';
    const mark = document.createElement('span');
    mark.className = 'link-row-platform';
    heading.append(mark);
    const button = (title, symbol, className, fn) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = symbol;
      b.title = title;
      b.setAttribute('aria-label', title);
      b.className = className;
      b.onclick = fn;
      return b;
    };
    const up = button('Move link up', '↑', 'link-up', () => {
      if (row.previousElementSibling) row.parentNode.insertBefore(row, row.previousElementSibling);
      preview();
    });
    const down = button('Move link down', '↓', 'link-down', () => {
      if (row.nextElementSibling) row.parentNode.insertBefore(row.nextElementSibling, row);
      preview();
    });
    const remove = button('Remove link', '×', 'link-remove', () => {
      row.remove();
      preview();
    });
    heading.append(up, down, remove);
    const field = (className, placeholder, value, max) => {
      const input = document.createElement('input');
      input.className = className;
      input.placeholder = placeholder;
      input.setAttribute('aria-label', placeholder);
      input.maxLength = max;
      input.value = value;
      return input;
    };
    const a = field('link-label', 'Link title', label, 48),
      b = field('link-url', 'Website URL', url, 400),
      d = field('link-desc', 'Subtitle (optional)', description, 100);
    b.inputMode = 'url';
    b.autocapitalize = 'none';
    b.spellcheck = false;
    const feature = document.createElement('label');
    feature.className = 'profile-check';
    const check = document.createElement('input');
    check.type = 'checkbox';
    check.className = 'link-feature';
    check.checked = featured;
    feature.append(check, document.createTextNode(' Feature this link'));
    function identify() {
      const href = safeLink(b.value),
        service = platform(href);
      mark.replaceChildren(icon(service[3]), document.createTextNode(service[0]));
    }
    b.addEventListener('input', identify);
    b.addEventListener('change', () => {
      const href = safeLink(b.value);
      if (href) {
        b.value = href;
        if (!a.value) a.value = platform(href)[0];
      }
      identify();
      preview();
    });
    row.append(heading, a, b, d, feature);
    $('linkFields').append(row);
    identify();
    updateLinks();
    return b;
  }
  function addQuick() {
    const href = safeLink($('quickLink').value);
    if (!href) {
      status('Paste a valid HTTPS website address.');
      return;
    }
    if (
      [...$('linkFields').children].some(
        (r) => safeLink(r.querySelector('.link-url').value) === href
      )
    ) {
      status('That link is already added.');
      return;
    }
    if ($('linkFields').children.length >= 12) return;
    addLink(platform(href)[0], href);
    $('quickLink').value = '';
    preview();
    status('Link added.');
  }
  $('quickAdd').onclick = addQuick;
  $('quickLink').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addQuick();
    }
  });
  for (const p of platforms.slice(0, 8)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.append(icon(p[3]), document.createTextNode(p[0]));
    b.onclick = () => {
      const field = addLink(p[0], p[2]);
      if (field) {
        field.focus();
        field.setSelectionRange(field.value.length, field.value.length);
        preview();
      }
    };
    $('linkPresets').append(b);
  }
  const themes = [
    ['Rose', '#dcb6c9', '#190d14'],
    ['Midnight', '#a5c7ef', '#101521'],
    ['Forest', '#9cc5a7', '#101b17'],
    ['Mono', '#e0e0e0', '#151515'],
    ['Violet', '#cbb6f8', '#1b1328']
  ];
  for (const [name, accent, color] of themes) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = name;
    b.style.setProperty('--swatch', accent);
    b.onclick = () => {
      $('accent').value = accent;
      $('color').value = color;
      preview();
    };
    $('themePresets').append(b);
  }
  function setPreviewSize(size) {
    const preview = document.querySelector('.preview');
    preview.dataset.previewSize = size;
    $('desktopPreview').setAttribute('aria-pressed', String(size === 'desktop'));
    $('mobilePreview').setAttribute('aria-pressed', String(size === 'mobile'));
  }
  $('desktopPreview').onclick = () => setPreviewSize('desktop');
  $('mobilePreview').onclick = () => setPreviewSize('mobile');
  function tab(name) {
    for (const el of document.querySelectorAll('[data-editor-tab]'))
      el.setAttribute('aria-pressed', String(el.dataset.editorTab === name));
    for (const el of document.querySelectorAll('[data-editor-panel]'))
      el.hidden = el.dataset.editorPanel !== name;
  }
  for (const b of document.querySelectorAll('[data-editor-tab]'))
    b.onclick = () => tab(b.dataset.editorTab);
  for (const b of document.querySelectorAll('[data-editor-next]'))
    b.onclick = () => {
      tab(b.dataset.editorNext);
      document
        .querySelector('[data-editor-tab="' + b.dataset.editorNext + '"]')
        .focus({ preventScroll: true });
      $('editor').scrollIntoView({ block: 'start', behavior: 'instant' });
    };
  function applyAppearance(style) {
    const a = { ...defaults, ...style };
    for (const id of ['linkStyle', 'align', 'avatarShape', 'opacity', 'wallpaperDim'])
      $(id).value = a[id];
    $('defaultVolume').value = a.volume;
    $('entryEnabled').checked = a.entry;
  }
  window.addEventListener('beforeunload', (e) => {
    if (dirty && !$('editor').hidden) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
  function applyExtras(p) {
    const e = p?.extras || {};
    $('discoverEnabled').checked = e.discover === true;
    $('profileFont').value = e.font || 'system';
    $('nameEffect').value = e.nameEffect || 'none';
    $('cardWidth').value = e.cardWidth || 'normal';
    $('linkMotion').value = e.linkMotion || 'none';
    $('cardRadius').value = e.radius ?? 12;
    $('cardBlur').value = e.blur ?? 12;
    $('bioEffect').value = e.bioEffect || 'none';
    $('typingImage').value = e.typingImage || '';
    $('cursorMode').value = e.cursor || 'default';
    cursorImage = e.cursorImage || '';
    $('hotX').value = e.hotX || 0;
    $('hotY').value = e.hotY || 0;
    $('cursorSize').value = e.cursorSize ?? 100;
    $('cursorSizeValue').textContent = $('cursorSize').value + '%';
  }
  const themeKeys = [
    'font',
    'nameEffect',
    'cardWidth',
    'linkMotion',
    'radius',
    'blur',
    'bioEffect'
  ];
  function exportStyle() {
    const p = collect();
    return {
      format: 'ngp-theme',
      version: 1,
      accent: p.accent,
      color: p.color,
      layout: p.layout,
      weather: p.weather,
      appearance: { ...p.appearance },
      extras: Object.fromEntries(themeKeys.map((k) => [k, p.extras[k]]))
    };
  }
  function importStyle(t) {
    if (!t || t.format !== 'ngp-theme' || t.version !== 1)
      throw Error('Choose an NGP theme JSON file.');
    const select = (id, value) => {
      if (typeof value === 'string' && [...$(id).options].some((o) => o.value === value))
        $(id).value = value;
    };
    const number = (id, value, min, max) => {
      if (Number.isInteger(value) && value >= min && value <= max) $(id).value = value;
    };
    for (const id of ['accent', 'color'])
      if (typeof t[id] === 'string' && /^#[0-9a-f]{6}$/i.test(t[id])) $(id).value = t[id];
    select('layout', t.layout);
    select('weather', t.weather);
    const a = t.appearance || {},
      e = t.extras || {};
    for (const id of ['linkStyle', 'align', 'avatarShape']) select(id, a[id]);
    number('opacity', a.opacity, 35, 100);
    number('wallpaperDim', a.wallpaperDim, 0, 85);
    number('defaultVolume', a.volume, 0, 100);
    if (typeof a.entry === 'boolean') $('entryEnabled').checked = a.entry;
    for (const [id, k] of [
      ['profileFont', 'font'],
      ['nameEffect', 'nameEffect'],
      ['cardWidth', 'cardWidth'],
      ['linkMotion', 'linkMotion'],
      ['bioEffect', 'bioEffect']
    ])
      select(id, e[k]);
    number('cardRadius', e.radius, 0, 32);
    number('cardBlur', e.blur, 0, 24);
    preview();
  }
  $('exportTheme').onclick = () => {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(exportStyle(), null, 2)], { type: 'application/json' })
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ngp-theme.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    status('Theme exported.');
  };
  $('importTheme').onclick = () => $('themeFile').click();
  $('themeFile').onchange = async () => {
    const file = $('themeFile').files[0];
    if (!file) return;
    try {
      if (file.size > 32000) throw Error('Theme file is too large.');
      importStyle(JSON.parse(await file.text()));
      status('Theme imported. Save changes to publish.');
    } catch (e) {
      status(e.message);
    } finally {
      $('themeFile').value = '';
    }
  };
  function edit(open) {
    if ($('editor').hidden === open) lastBioKey = '';
    document.body.classList.toggle('profile-editing', open);
    if (!open) setPreviewSize('desktop');
    $('editor').hidden = !open;
    $('previewTag').hidden = !open;
    document.querySelector('.profile-workspace').classList.toggle('editing', open);
    $('shareProfile').hidden = open || !saved;
    $('editProfile').hidden = open || !saved || account?.username !== saved.slug;
    $('reportProfile').hidden = open || !saved;
    $('cancel').hidden = !saved;
    $('deleteProfile').hidden = !saved || account?.username !== saved.slug;
    $('editorTitle').textContent = saved ? 'Edit profile' : 'Create your profile';
    $('publish').textContent = saved
      ? 'Save changes'
      : account
        ? 'Publish profile'
        : 'Continue to publish';
    $('editorIntro').textContent = saved
      ? 'Changes go live when you save.'
      : account
        ? 'Make it yours, then publish when ready.'
        : 'Build your page first. Sign up when you publish.';
    $('slug').readOnly = Boolean(account);
    if (account && !saved) $('slug').value = account.username;
    if (open && saved) {
      for (const id of ['slug', 'name', 'bio', 'accent', 'color', 'layout', 'weather'])
        $(id).value = saved[id];
      avatar = saved.avatar;
      background = saved.background;
      songFields.forEach((id, i) => ($(id).value = saved.songs[i] || ''));
      $('linkFields').replaceChildren();
      for (const link of saved.links)
        addLink(link.label, link.url, link.description || '', Boolean(link.featured));
      applyAppearance(saved.appearance);
      applyExtras(saved);
    }
    if (!open && saved) {
      document.body.classList.add('public-profile');
      dirty = false;
      display(saved);
      audio.volume = (visitorPrefs.volume ?? saved.appearance?.volume ?? 25) / 100;
      audio.muted = visitorPrefs.mute;
      $('volume').value = Math.round(audio.volume * 100);
      syncVisitor();
    } else if (open) {
      lastPreviewVolume = -1;
      baseline = JSON.stringify(collect());
      dirty = false;
      preview();
      tab('identity');
    }
  }
  async function compress(file, maxSide, maxLength) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 12000000)
      throw Error('Choose a PNG, JPEG or WebP image under 12 MB.');
    const bitmap = await createImageBitmap(file);
    try {
      const canvas = document.createElement('canvas'),
        scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      for (let q = 0.86; q >= 0.26; q -= 0.12) {
        const data = canvas.toDataURL('image/webp', q);
        if (data.length <= maxLength) return data;
      }
      throw Error('Image too detailed. Try a smaller image.');
    } finally {
      bitmap.close();
    }
  }
  for (const id of ['avatar', 'background'])
    $(id).onchange = async () => {
      const file = $(id).files[0];
      if (!file) return;
      uploading++;
      $('publish').disabled = true;
      try {
        const data = await compress(
          file,
          id === 'avatar' ? 360 : 1200,
          id === 'avatar' ? 80000 : 200000
        );
        if (id === 'avatar') avatar = data;
        else background = data;
        preview();
        status('Image ready.');
      } catch (e) {
        status(e.message);
      } finally {
        uploading--;
        if (!uploading && !busy) $('publish').disabled = false;
        $(id).value = '';
      }
    };
  $('cursorFile').onchange = async () => {
    const file = $('cursorFile').files[0];
    if (!file) return;
    try {
      if (file.type !== 'image/png' || file.size > 1000000) throw Error('Choose a PNG under 1 MB.');
      const bitmap = await createImageBitmap(file);
      try {
        const cv = document.createElement('canvas');
        cv.width = cv.height = 32;
        cv.getContext('2d').drawImage(bitmap, 0, 0, 32, 32);
        cursorVariants.clear();
        cursorImage = cv.toDataURL('image/png');
        $('cursorMode').value = 'custom';
        preview();
      } finally {
        bitmap.close();
      }
    } catch (e) {
      status(e.message);
    } finally {
      $('cursorFile').value = '';
    }
  };
  $('clearAvatar').onclick = () => {
    avatar = '';
    preview();
  };
  $('clearBackground').onclick = () => {
    background = '';
    preview();
  };
  $('addLink').onclick = () => {
    addLink();
    preview();
  };
  $('profileForm').addEventListener('input', (e) => {
    if (
      e.target.type !== 'file' &&
      e.target.id !== 'customTitle' &&
      e.target.id !== 'quickLink' &&
      e.target.id !== 'songSearch'
    )
      preview();
  });
  $('clearTypingImage').onclick = () => {
    $('typingImage').value = '';
    preview();
    $('typingImage').focus();
  };
  $('profileForm').onsubmit = async (e) => {
    e.preventDefault();
    if (busy || uploading) return;
    const p = collect();
    if (!p.name || p.name.length > 40 || p.bio.length > 400) {
      tab('identity');
      status('Enter a display name and keep your bio under 400 characters.');
      return;
    }
    if (!typingImage(p.extras.typingImage)) {
      tab('identity');
      status('Use a valid NGP Typing SVG or GIF link, or clear the field.');
      $('typingImage').focus();
      return;
    }
    if (!slugPattern.test(p.slug)) {
      tab('identity');
      status('Use 3–24 lowercase letters, numbers, underscores or hyphens.');
      return;
    }
    if (new Set(p.songs).size !== p.songs.length) {
      tab('music');
      status('Choose different songs for each playlist slot.');
      return;
    }
    if (
      p.links.some((l) => !l.label || !safeLink(l.url)) ||
      new Set(p.links.map((l) => safeLink(l.url))).size !== p.links.length
    ) {
      tab('links');
      status('Each link needs a title, a valid HTTPS address and no duplicates.');
      return;
    }
    if (!account || account.username !== p.slug) {
      if ((google.pending || discordLogin.pending) && !account) {
        showGoogleClaim(discordLogin.pending ? 'discord' : 'google');
        return;
      }
      openAuth('register', p.slug);
      status('Your draft is ready. Create an account or sign in to publish.');
      return;
    }
    busy = true;
    $('publish').disabled = true;
    try {
      const result = await api(p.slug, saved ? 'PUT' : 'POST', p);
      saved = result.profile;
      dirty = false;
      account.hasProfile = true;
      accountNav();
      history.replaceState(null, '', shareURL(saved.slug));
      document.title = saved.name + ' / NGP';
      edit(false);
      document.body.classList.add('public-profile');
      document.dispatchEvent(
        new CustomEvent('ngp-profile-ready', { detail: { slug: saved.slug, countVisit: false } })
      );
      status('Profile published. Copy your link to share it.', false);
    } catch (err) {
      status(err.message);
    } finally {
      busy = false;
      $('publish').disabled = false;
    }
  };
  async function copy(value) {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return;
    }
    throw Error('Clipboard unavailable');
  }
  $('shareProfile').onclick = async () => {
    try {
      await copy(shareURL(saved.slug));
      status('Profile link copied.', false);
    } catch {
      status(shareURL(saved.slug), false);
    }
  };
  $('editProfile').onclick = () => {
    if (account?.username === saved?.slug) edit(true);
  };
  $('cancel').onclick = () => {
    if (!dirty || confirm('Discard unsaved changes?')) edit(false);
  };
  $('deleteProfile').onclick = async () => {
    if (!saved || !confirm('Permanently delete this profile?')) return;
    try {
      await api(saved.slug, 'DELETE');
      try {
        localStorage.removeItem('ngp-profile-key:' + saved.slug);
      } catch {}
      dirty = false;
      location.href = '/profiles/';
    } catch (e) {
      status(e.message);
    }
  };
  $('reportProfile').onclick = async () => {
    if (!saved || !confirm('Report this profile for review?')) return;
    try {
      await api(saved.slug, 'POST', null, null, '/report');
      status('Report sent.', false);
      $('reportProfile').disabled = true;
    } catch (e) {
      status(e.message, false);
    }
  };
  // Don't spend the whole fade behind the damn entry screen.
  function revealProfile() {
    $('profileEntry').hidden = true;
    if (saved) displayBio(saved.bio || '', saved.extras?.bioEffect || 'none', true);
  }
  $('enterProfile').onclick = () => {
    revealProfile();
    audio
      .play()
      .then(() => status('', false))
      .catch(() => status('Press Play to retry.', false));
    $('playSong').focus({ preventScroll: true });
  };
  async function autoplayProfile(profile) {
    if (!playlist.length || !visitorPrefs.autoplay) return;
    try {
      await audio.play();
      status('', false);
    } catch (e) {
      if (e?.name !== 'NotAllowedError') {
        status('This track could not start. Press Play to retry.', false);
        return;
      }
      if (profile.appearance?.entry !== false) {
        $('entryProfileName').textContent = profile.name;
        $('profileEntry').hidden = false;
        $('enterProfile').focus({ preventScroll: true });
      } else status('Press Play to start the music.', false);
    }
  }
  $('enterQuietProfile').onclick = () => {
    audio.pause();
    revealProfile();
    $('shareProfile').focus({ preventScroll: true });
  };
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('profileEntry').hidden) $('enterQuietProfile').click();
  });
  async function accountAPI(op, data) {
    const options = {
      credentials: 'same-origin',
      cache: 'no-store',
      signal: AbortSignal.timeout(15000)
    };
    if (data !== undefined) {
      options.method = 'POST';
      options.headers = { 'Content-Type': 'application/json' };
      options.body = JSON.stringify(data);
    }
    let response;
    try {
      response = await fetch('/api/account/' + op, options);
    } catch {
      throw Error('Could not reach NGP. Try again.');
    }
    const result = await response.json().catch(() => null);
    if (!response.ok || !result)
      throw Error(result?.error || 'Account service unavailable. Try again.');
    return result;
  }
  async function refreshProviders() {
    const results = await Promise.allSettled([
      accountAPI('google/status'),
      accountAPI('discord/status')
    ]);
    if (results[0].status === 'fulfilled') google = results[0].value;
    if (results[1].status === 'fulfilled') discordLogin = results[1].value;
    googleControls();
  }
  function accountNav() {
    $('socialSettings').hidden = !account;
    document.dispatchEvent(
      new CustomEvent('ngp-account', { detail: { username: account?.username || null } })
    );
    $('editorAccount').hidden = !account;
    $('editorHandle').textContent = account ? '@' + account.username : '';
    $('editorCopy').disabled = !account?.hasProfile;
    $('accountOpen').textContent = account ? 'Settings' : 'Sign in';
    $('accountHome').textContent = account ? 'My profile' : 'Profiles';
    $('accountHome').hidden = !account && !requested;
    $('accountHome').href = '/profiles/';
    $('publicProfileLink').hidden = !account?.hasProfile;
    $('publicProfileLink').href = account?.hasProfile ? shareURL(account.username) : '/profiles/';
    $('logout').hidden = !account;
  }
  function openAuth(mode = 'login', username = '') {
    if (authBusy) return;
    authMode = mode;
    $('accountDialog').setAttribute('aria-labelledby', 'authTitle');
    $('authForm').hidden = false;
    $('recoveryCard').hidden = true;
    $('googleOnboarding').hidden = true;
    $('authTitle').textContent = authTitles[mode];
    $('authSubmit').textContent = mode === 'password' ? 'Change password' : authTitles[mode];
    $('authDescription').textContent =
      mode === 'recover'
        ? 'Enter your recovery key and choose a new password.'
        : mode === 'password'
          ? 'Manage how you sign in.'
          : '';
    $('accountDialog').dataset.mode = mode;
    $('loginTab').setAttribute('aria-pressed', String(mode === 'login'));
    $('registerTab').setAttribute('aria-pressed', String(mode === 'register'));
    $('backToLogin').hidden = mode !== 'recover';
    $('passwordHint').hidden = mode === 'login';
    $('legacyClaim').hidden = mode !== 'register';
    $('legacyClaim').open = false;
    $('authPassword').type = 'password';
    $('togglePassword').textContent = 'Show';
    $('togglePassword').setAttribute('aria-pressed', 'false');
    $('togglePassword').setAttribute('aria-label', 'Show password');
    $('authUser').value = username || account?.username || $('authUser').value;
    $('authUser').readOnly = mode === 'password';
    $('authPassword').value = '';
    $('confirmPassword').value = '';
    $('currentPassword').value = '';
    $('recoveryInput').value = '';
    $('claimKey').value = mode === 'register' ? editKey($('authUser').value) : '';
    $('confirmLabel').hidden = mode === 'login';
    $('claimLabel').hidden = mode !== 'register';
    $('recoveryLabel').hidden = mode !== 'recover';
    $('currentLabel').hidden = mode !== 'password';
    $('passwordLabel').textContent =
      mode === 'login' || mode === 'register' ? 'Password' : 'New password';
    $('authPassword').minLength = mode === 'login' ? 0 : 8;
    $('authPassword').autocomplete = mode === 'login' ? 'current-password' : 'new-password';
    $('authStatus').textContent = '';
    authPreview();
    googleControls();
    if (!$('accountDialog').open) $('accountDialog').showModal();
  }
  $('accountOpen').onclick = () => {
    if ((google.pending || discordLogin.pending) && !account) {
      showGoogleClaim(discordLogin.pending ? 'discord' : 'google');
      return;
    }
    openAuth(account ? 'password' : 'login', account?.username || '');
  };
  $('loginTab').onclick = () => openAuth('login');
  $('registerTab').onclick = () => openAuth('register');
  $('recoverTab').onclick = () => openAuth('recover');
  $('authClose').onclick = () => {
    if (!authBusy) $('accountDialog').close();
  };
  function authPreview() {
    const name = $('authUser').value.trim().toLowerCase();
    $('authURL').textContent =
      authMode === 'register' && slugPattern.test(name) ? shareURL(name) : '';
  }
  $('authUser').addEventListener('input', authPreview);
  $('authUser').addEventListener('change', () => {
    if (authMode === 'register') {
      const key = editKey($('authUser').value.trim().toLowerCase());
      if (key) {
        $('claimKey').value = key;
        $('legacyClaim').open = true;
      }
    }
  });
  $('togglePassword').onclick = () => {
    const show = $('authPassword').type === 'password';
    $('authPassword').type = show ? 'text' : 'password';
    $('togglePassword').textContent = show ? 'Hide' : 'Show';
    $('togglePassword').setAttribute('aria-pressed', String(show));
    $('togglePassword').setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  };
  $('findProfile').onsubmit = (e) => {
    e.preventDefault();
    const slug = $('findUsername').value.trim().toLowerCase().replace(/^@/, '');
    if (!slugPattern.test(slug)) {
      $('findStatus').textContent = 'Enter a valid username.';
      return;
    }
    location.assign(shareURL(slug));
  };
  $('editorCopy').onclick = async () => {
    if (!account?.hasProfile) return;
    try {
      await copy(shareURL(account.username));
      status('Profile link copied.');
    } catch {
      status(shareURL(account.username));
    }
  };
  $('backToLogin').onclick = () => openAuth('login');
  $('welcomeRegister').onclick = () => beginProfile();
  $('welcomeLogin').onclick = () => openAuth('login');
  function showWelcome(show) {
    $('accountWelcome').hidden = !show;
    document.querySelector('.profile-workspace').hidden = show;
  }
  function beginProfile(focus = true) {
    if (requested || account) return;
    showWelcome(false);
    edit(true);
    if (!$('slug').value) {
      $('weather').value = 'snow';
      preview();
      baseline = JSON.stringify(collect());
      dirty = false;
      preview();
    }
    if (focus) $('slug').focus({ preventScroll: true });
  }
  async function afterAuth() {
    $('accountDialog').close();
    $('recoveryOutput').value = '';
    showWelcome(false);
    void refreshProviders();
    if (account.hasProfile) {
      if (saved?.slug === account.username) {
        if ($('editor').hidden) edit(false);
        return;
      }
      dirty = false;
      location.href = '/profiles/';
      return;
    }
    if (saved && saved.slug !== account.username) {
      dirty = false;
      location.href = '/profiles/';
      return;
    }
    $('slug').value = account.username;
    $('slug').readOnly = true;
    $('publish').textContent = 'Publish profile';
    $('editorIntro').textContent = 'Make it yours, then publish when ready.';
    await loadCustom(account.username, true);
    if ($('editor').hidden) edit(true);
    else {
      preview();
    }
    status('Account ready. Publish your profile when you are done.');
  }
  $('authForm').onsubmit = async (e) => {
    e.preventDefault();
    if (authBusy) return;
    if (authMode !== 'login' && $('authPassword').value !== $('confirmPassword').value) {
      $('authStatus').textContent = 'Passwords do not match.';
      return;
    }
    authBusy = true;
    $('authSubmit').disabled = true;
    $('authSubmit').textContent = 'Please wait…';
    $('authForm').setAttribute('aria-busy', 'true');
    googleControls();
    try {
      const data = {
        username: $('authUser').value.trim().toLowerCase(),
        password: $('authPassword').value
      };
      if (authMode === 'register') data.editKey = $('claimKey').value.trim();
      if (authMode === 'recover') data.recovery = $('recoveryInput').value.trim();
      if (authMode === 'password') data.current = $('currentPassword').value;
      const result = await accountAPI(authMode, data);
      authVersion++;
      account = {
        username: result.username,
        hasProfile: result.hasProfile,
        googleOnly: Boolean(result.googleOnly),
        discordOnly: Boolean(result.discordOnly)
      };
      accountNav();
      $('authPassword').value = '';
      $('confirmPassword').value = '';
      $('currentPassword').value = '';
      $('claimKey').value = '';
      $('recoveryInput').value = '';
      if (result.recovery) {
        $('recoveryOutput').value = result.recovery;
        $('authForm').hidden = true;
        $('recoveryCard').hidden = false;
        $('recoveryStatus').textContent = '';
        $('copyRecovery').focus();
      } else afterAuth();
    } catch (e) {
      $('authStatus').textContent = e.message;
    } finally {
      authBusy = false;
      $('authSubmit').disabled = false;
      $('authSubmit').textContent = {
        login: 'Sign in',
        register: 'Create account',
        recover: 'Reset password',
        password: 'Change password'
      }[authMode];
      $('authForm').removeAttribute('aria-busy');
      googleControls();
    }
  };
  $('copyRecovery').onclick = async () => {
    try {
      await copy($('recoveryOutput').value);
      $('recoveryStatus').textContent = 'Copied. Keep this private.';
    } catch {
      $('recoveryOutput').select();
      $('recoveryStatus').textContent = 'Copy the selected key manually.';
    }
  };
  $('finishAuth').onclick = () => void afterAuth();
  $('accountDialog').addEventListener('cancel', (e) => {
    if (authBusy || !$('recoveryCard').hidden) e.preventDefault();
  });
  $('logout').onclick = async () => {
    if (dirty && !confirm('Log out and discard unsaved changes?')) return;
    try {
      await accountAPI('logout', {});
      dirty = false;
      location.href = '/profiles/';
    } catch (e) {
      status(e.message, false);
    }
  };

  function googleControls() {
    const settings = Boolean(account),
      providerOnly = Boolean(account?.googleOnly || account?.discordOnly);
    const recovering = authMode === 'recover';
    $('authSubmit').disabled = authBusy || !authReady;
    // keep both sign-in routes usable, even if the provider status call fails
    $('discordLoginArea').hidden = authMode === 'recover';
    $('welcomeDiscord').disabled = authBusy || !authReady;
    $('welcomeLogin').disabled = !authReady;
    $('accountOpen').disabled = !authReady;
    $('discordLoginButton').disabled =
      authBusy || !authReady || Boolean(settings && discordLogin.linked);
    $('discordLoginText').textContent =
      oauthBusy === 'discord'
        ? 'Opening Discord…'
        : settings
          ? discordLogin.linked
            ? 'Discord connected'
            : 'Connect Discord'
          : 'Continue with Discord';
    $('discordLoginInfo').textContent = settings
      ? discordLogin.linked
        ? 'Enabled for sign-in.'
        : providerOnly
          ? 'Use Discord as another sign-in method.'
          : 'Enter your current password below to connect.'
      : '';
    $('authMethodDivider').hidden = settings || recovering;
    $('googleArea').hidden = recovering || (!google.enabled && !account?.googleOnly);
    $('googleSignIn').disabled =
      authBusy || !authReady || !google.enabled || Boolean(settings && google.linked);
    $('googleButtonText').textContent =
      oauthBusy === 'google'
        ? 'Opening Google…'
        : settings
          ? google.linked
            ? 'Google connected'
            : 'Connect Google'
          : 'Continue with Google';
    $('googleInfo').textContent = settings
      ? google.linked
        ? 'Enabled for sign-in.'
        : providerOnly
          ? 'Add another sign-in method.'
          : 'Enter your current password below to connect.'
      : '';
    $('passwordArea').hidden = providerOnly;
    for (const id of ['loginTab', 'registerTab']) $(id).hidden = settings || recovering;
    $('recoverTab').hidden = settings || authMode !== 'login';
    if (providerOnly) $('authTitle').textContent = 'Account settings';
  }
  function saveDraft() {
    if ($('editor').hidden) return;
    try {
      sessionStorage.setItem(
        'ngp-google-draft',
        JSON.stringify({ time: Date.now(), owner: account?.username || null, profile: collect() })
      );
    } catch {}
  }
  function restoreDraft() {
    try {
      const raw = sessionStorage.getItem('ngp-google-draft');
      sessionStorage.removeItem('ngp-google-draft');
      const d = JSON.parse(raw);
      if (!d || Date.now() - d.time > 600000 || !d.profile) return;
      // don't paste someone's draft over a different account
      if (d.owner && d.owner !== account?.username) return;
      if (saved && (!account || saved.slug !== account.username || d.profile.slug !== saved.slug))
        return;
      const p = d.profile;
      for (const id of ['slug', 'name', 'bio', 'accent', 'color', 'layout', 'weather'])
        if (typeof p[id] === 'string') $(id).value = p[id];
      if (account) $('slug').value = account.username;
      avatar = p.avatar || '';
      background = p.background || '';
      songFields.forEach((id, i) => ($(id).value = p.songs?.[i] || ''));
      $('linkFields').replaceChildren();
      for (const link of p.links || [])
        addLink(link.label, link.url, link.description || '', Boolean(link.featured));
      applyAppearance(p.appearance);
      applyExtras(p);
      preview();
    } catch {}
  }
  async function startOAuth(provider) {
    if (authBusy || !authReady) return;
    oauthBusy = provider;
    authBusy = true;
    googleControls();
    $('authStatus').textContent = '';
    try {
      const data = account ? { current: $('currentPassword').value } : {};
      const result = await accountAPI(provider + '/start', data);
      const url = new URL(result.url);
      const valid =
        provider === 'discord'
          ? url.origin === 'https://discord.com' && url.pathname === '/oauth2/authorize'
          : url.origin === 'https://accounts.google.com' && url.pathname === '/o/oauth2/v2/auth';
      if (!valid) throw Error('Invalid sign-in destination.');
      saveDraft();
      dirty = false;
      location.assign(url.href);
    } catch (error) {
      oauthBusy = '';
      authBusy = false;
      if (!$('accountDialog').open) openAuth('login');
      $('authStatus').textContent = error.message;
      googleControls();
    }
  }
  const discordErrors = {
    config: 'Discord sign-in is not configured on this host.',
    state: 'This sign-in link is invalid. Start again.',
    browser:
      'Your browser lost the sign-in cookie. Try again in the same tab, with cookies enabled.',
    expired: 'This sign-in expired or was already used. Try again.',
    origin: 'The sign-in started on a different website. Try again here.',
    cancelled: 'Discord sign-in cancelled.',
    grant:
      'Discord rejected the authorization code. Try again. If it keeps happening, contact NGP.',
    client: 'Discord rejected the application credentials. Contact NGP.',
    token: 'Discord could not complete sign-in. Try again.',
    'token-network': 'Could not reach Discord. Try again.',
    identity: 'Discord did not return your account. Try again.',
    'identity-network': 'Could not load your Discord account. Try again.',
    rate: 'Too many requests. Try again in a few minutes.',
    session: 'Your NGP session changed. Sign in again.',
    duplicate: 'That Discord account is already connected to another NGP account.',
    account: 'The linked NGP account is unavailable.'
  };
  function discordError(reason) {
    return (
      (Object.hasOwn(discordErrors, reason)
        ? discordErrors[reason]
        : 'Could not sign in with Discord. Try again.') +
      (Object.hasOwn(discordErrors, reason) ? ' (' + reason + ')' : '')
    );
  }
  window.addEventListener('pageshow', (event) => {
    if (event.persisted && oauthBusy) {
      oauthBusy = '';
      authBusy = false;
      googleControls();
    }
  });
  $('googleSignIn').onclick = () => startOAuth('google');
  $('discordLoginButton').onclick = () => startOAuth('discord');
  $('welcomeDiscord').onclick = () => startOAuth('discord');
  function showGoogleClaim(provider = 'google') {
    claimProvider = provider;
    $('claimProviderLabel').textContent =
      provider === 'discord' ? 'Discord verified' : 'Google verified';
    $('googleClaimStatus').textContent = '';
    $('accountDialog').setAttribute('aria-labelledby', 'claimTitle');
    $('authForm').hidden = true;
    $('recoveryCard').hidden = true;
    $('googleOnboarding').hidden = false;
    $('googleUsername').value = ($('slug').value || $('authUser').value).trim().toLowerCase();
    $('googleAddress').textContent = $('googleUsername').value
      ? shareURL($('googleUsername').value)
      : '';
    if (!$('accountDialog').open) $('accountDialog').showModal();
    $('googleUsername').focus();
  }
  $('googleUsername').oninput = () => {
    $('googleAddress').textContent = slugPattern.test(
      $('googleUsername').value.trim().toLowerCase()
    )
      ? shareURL($('googleUsername').value.trim().toLowerCase())
      : '';
  };
  async function cancelClaim(signIn = false) {
    if (authBusy) return;
    authBusy = true;
    $('googleClaim').disabled = $('googleCancel').disabled = $('claimExisting').disabled = true;
    try {
      await accountAPI(claimProvider + '/cancel', {});
      (claimProvider === 'discord' ? discordLogin : google).pending = false;
      authBusy = false;
      if (signIn) openAuth('login');
      else $('accountDialog').close();
    } catch (error) {
      $('googleClaimStatus').textContent = error.message;
    } finally {
      authBusy = false;
      $('googleClaim').disabled = $('googleCancel').disabled = $('claimExisting').disabled = false;
      googleControls();
    }
  }
  $('googleCancel').onclick = () => cancelClaim();
  $('claimExisting').onclick = () => cancelClaim(true);
  $('googleClaimForm').onsubmit = async (e) => {
    e.preventDefault();
    if (authBusy) return;
    authBusy = true;
    $('googleClaim').disabled = true;
    try {
      const r = await accountAPI(claimProvider + '/claim', {
        username: $('googleUsername').value.trim().toLowerCase()
      });
      authVersion++;
      account = {
        username: r.username,
        hasProfile: r.hasProfile,
        googleOnly: Boolean(r.googleOnly),
        discordOnly: Boolean(r.discordOnly)
      };
      if (claimProvider === 'discord')
        discordLogin = { ...discordLogin, linked: true, pending: false };
      else google = { ...google, linked: true, pending: false };
      accountNav();
      $('googleOnboarding').hidden = true;
      afterAuth();
    } catch (e) {
      $('googleClaimStatus').textContent = e.message;
    } finally {
      authBusy = false;
      $('googleClaim').disabled = false;
    }
  };
  function installAudio(meta, slug) {
    if (!meta || !slug) return;
    const wasPlaying = playlist[index] === 'custom-1',
      oldUrl = catalog.get('custom-1')?.url;
    catalog.set('custom-1', {
      id: 'custom-1',
      title: meta.title,
      url: '/api/profiles/' + encodeURIComponent(slug) + '/audio?v=' + meta.updated
    });
    for (const id of songFields) {
      const s = $(id);
      let o = [...s.options].find((x) => x.value === 'custom-1');
      if (!o) {
        o = document.createElement('option');
        o.value = 'custom-1';
        s.append(o);
      }
      o.textContent = meta.title + ' (custom)';
    }
    if (wasPlaying && oldUrl !== catalog.get('custom-1').url) setTrack(index, !audio.paused);
  }
  async function loadCustom(slug, own = false) {
    try {
      const r = await fetch(
        own
          ? '/api/account/features/settings'
          : '/api/profiles/' + encodeURIComponent(slug) + '/social',
        { signal: AbortSignal.timeout(5000) }
      );
      if (r.ok) {
        const d = await r.json();
        installAudio(own ? d.audio : d.custom, slug);
      }
    } catch {}
  }
  $('uploadAudio').onclick = async () => {
    const file = $('customFile').files[0],
      title = $('customTitle').value.trim();
    if (!account || !file || !title || file.size > 4194304) {
      $('audioStatus').textContent = 'Sign in and choose a title and audio file up to 4 MiB.';
      return;
    }
    const b = $('uploadAudio');
    b.disabled = true;
    try {
      const r = await fetch('/api/account/features/upload', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/octet-stream',
          'X-Track-Title': encodeURIComponent(title)
        },
        body: file
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      installAudio(d.audio, account.username);
      $('audioStatus').textContent = 'Uploaded. Select the custom song in your playlist.';
    } catch (e) {
      $('audioStatus').textContent = e.message;
    } finally {
      b.disabled = false;
    }
  };
  $('removeAudio').onclick = async () => {
    try {
      await accountAPI('features/audio/remove', {});
      for (const id of songFields) {
        const o = [...$(id).options].find((x) => x.value === 'custom-1');
        if (o) o.remove();
      }
      catalog.delete('custom-1');
      preview();
      $('audioStatus').textContent = 'Removed.';
    } catch (e) {
      $('audioStatus').textContent = e.message;
    }
  };
  async function start() {
    const initialAuth = authVersion;
    const initialProfile = requested
      ? api(requested).then(
          (value) => ({ value }),
          (error) => ({ error })
        )
      : null;
    const [sessionResult, googleResult, discordResult] = await Promise.allSettled([
      accountAPI('me'),
      accountAPI('google/status'),
      accountAPI('discord/status')
    ]);
    authReady = true;
    if (authVersion !== initialAuth || authBusy) {
      googleControls();
      return;
    }
    if (sessionResult.status === 'fulfilled' && sessionResult.value.username)
      account = sessionResult.value;
    if (googleResult.status === 'fulfilled') google = googleResult.value;
    if (discordResult.status === 'fulfilled') discordLogin = discordResult.value;
    $('startupStatus').textContent =
      sessionResult.status === 'rejected'
        ? 'Account service unavailable. Try signing in again.'
        : '';
    accountNav();
    googleControls();
    if (requested) {
      showWelcome(false);
      if (!slugPattern.test(requested)) {
        status('Invalid username.', false);
        return;
      }
      try {
        const loaded = await initialProfile;
        if (loaded.error) throw loaded.error;
        saved = loaded.value.profile;
        if (saved.songs.includes('custom-1'))
          await loadCustom(saved.slug, account?.username === saved.slug);
        document.title = saved.name + ' / NGP';
        edit(false);
        document.body.classList.add('public-profile');
        document.dispatchEvent(
          new CustomEvent('ngp-profile-ready', {
            detail: { slug: saved.slug, countVisit: account?.username !== saved.slug }
          })
        );
        void autoplayProfile(saved);
      } catch (e) {
        $('namePreview').textContent = 'Profile unavailable';
        $('bioPreview').textContent = '';
        $('initial').hidden = true;
        status(e.message, false);
      }
    } else if (account?.hasProfile) {
      showWelcome(false);
      try {
        saved = (await api(account.username)).profile;
        await loadCustom(account.username, true);
        edit(true);
        document.dispatchEvent(
          new CustomEvent('ngp-profile-ready', { detail: { slug: saved.slug, countVisit: false } })
        );
      } catch (e) {
        $('namePreview').textContent = 'Could not load your profile';
        $('handlePreview').textContent = '@' + account.username;
        status(e.message, false);
      }
    } else if (account) {
      showWelcome(false);
      await loadCustom(account.username, true);
      edit(true);
    } else {
      showWelcome(true);
      const params = new URLSearchParams(location.search);
      let returningDraft = false;
      try {
        returningDraft = Boolean(
          (params.get('google') || params.get('discord')) &&
            sessionStorage.getItem('ngp-google-draft')
        );
      } catch {}
      if (params.get('create') === '1' || returningDraft) beginProfile(!returningDraft);
    }
    const oauthParams = new URLSearchParams(location.search),
      returned = oauthParams.get('google'),
      discordReturned = oauthParams.get('discord');
    if (returned || discordReturned) {
      history.replaceState(null, '', '/profiles/');
      if (account) showWelcome(false);
      restoreDraft();
      if (discordReturned) {
        if (discordLogin.pending) showGoogleClaim('discord');
        else if (discordReturned === 'error') {
          openAuth(account ? 'password' : 'login');
          $('authStatus').textContent = discordError(oauthParams.get('reason'));
        } else if (discordReturned === 'linked') status('Discord sign-in connected.');
        else if (discordReturned === 'success' && !account) {
          openAuth('login');
          $('authStatus').textContent = 'Your sign-in session could not be restored. Try again.';
        } else if (discordReturned === 'choose' && !account) {
          openAuth('login');
          $('authStatus').textContent = 'Your Discord verification expired. Please sign in again.';
        }
      } else if (google.pending) showGoogleClaim();
      else if (returned === 'error') {
        openAuth(account ? 'password' : 'login');
        $('authStatus').textContent = 'Google sign-in did not complete. Try again.';
      } else if (returned === 'linked') status('Google account connected.');
    }
  }
  googleControls();
  start()
    .catch((error) => {
      console.error('Profile startup:', error);
      if (requested) {
        showWelcome(false);
        $('namePreview').textContent = 'Could not load profile';
        status('Reload the page to try again.', false);
      } else {
        showWelcome(true);
        $('startupStatus').textContent = 'Something went wrong. Reload or try signing in.';
      }
    })
    .finally(() => {
      authReady = true;
      $('welcomeRegister').disabled = false;
      googleControls();
    });
})();
