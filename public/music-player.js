(function () {
  'use strict';
  const $ = (id) => document.getElementById(id),
    audio = $('musicAudio');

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
  const read = (k, d) => {
    try {
      return JSON.parse(localStorage.getItem(k)) ?? d;
    } catch {
      return d;
    }
  };
  const put = (k, v) => {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch {}
  };
  const notify = (t) => {
    try {
      toast(t);
    } catch {}
  };
  const owner = 'nicholasgameproductions-rgb',
    repo = owner + '/ngpclientfr';
  const urls = (file) => [
    '/api/audio/' + encodeURIComponent(file),
    'https://cdn.jsdelivr.net/gh/' + repo + '@main/music/' + encodeURIComponent(file),
    'https://' + owner + '.github.io/ngpclientfr/music/' + encodeURIComponent(file),
    'https://raw.githubusercontent.com/' + repo + '/main/music/' + encodeURIComponent(file)
  ];
  const catalog = Array.isArray(window.NGP_HUB_TRACKS) ? window.NGP_HUB_TRACKS : [];
  const night = catalog.find((t) => t.id === 'track-124') || {
    id: 'track-124',
    title: 'Nightcrawler - Instrumental Slowed - fam0uz',
    file: 'track-124.m4a'
  };
  const tracks = [
    { ...night, urls: urls(night.file) },
    {
      id: 'intro-wiv',
      title: 'i love u. - slowed + reverb - wiv',
      urls: ['/api/intro-audio?v=26', ...urls('track-145.ogg')]
    },
    ...catalog
      .filter(
        (t) =>
          !['track-124', 'track-145'].includes(t.id) &&
          !['track-124.m4a', 'track-145.ogg'].includes(t.file)
      )
      .map((t) => ({ ...t, urls: urls(t.file) }))
  ];
  const saved = read('ngp-hub-music', {}) || {};
  const durations = read('ngp-track-durations', {}) || {};
  const favorites = new Set(Array.isArray(saved.favorites) ? saved.favorites : []);
  let recent = read('ngp-recent-music', []);
  if (!Array.isArray(recent)) recent = [];
  let index = Math.floor(Math.random() * tracks.length),
    source = 0,
    loaded = -1,
    generation = 0,
    intent = false,
    switching = false,
    failed = false,
    advancing = false,
    playRequest = 0;
  const shuffle = true;
  let repeat = 'all',
    filter = 'all',
    sort = 'original',
    bag = [],
    played = [],
    sleepUntil = 0,
    pendingPosition = null;
  let upcoming = (Array.isArray(saved.queue) ? saved.queue : [])
    .map((id) => tracks.findIndex((t) => t.id === id))
    .filter((i) => i >= 0)
    .slice(0, 100);
  const requested = new URL(location.href).searchParams.get('track');
  const explicit = tracks.findIndex((t) => t.id === requested);
  if (explicit >= 0) index = explicit;

  audio.volume = Number.isFinite(saved.volume) ? Math.min(1, Math.max(0, saved.volume)) : 0.25;
  audio.muted = saved.muted === true;
  audio.playbackRate = [0.75, 1, 1.25, 1.5].includes(saved.rate) ? saved.rate : 1;
  function parts(t) {
    const s = t?.title || 'Choose a track';
    if (t?.local) return [s, 'Local audio'];
    const i = s.lastIndexOf(' - ');
    return i >= 0 ? [s.slice(0, i), s.slice(i + 3)] : [s, ''];
  }
  function fmt(n) {
    return Number.isFinite(n) && n >= 0
      ? Math.floor(n / 60) + ':' + String(Math.floor(n % 60)).padStart(2, '0')
      : '0:00';
  }
  function save() {
    put('ngp-hub-music', {
      id: tracks[index]?.id,
      volume: audio.volume,
      muted: audio.muted,
      rate: audio.playbackRate,
      shuffle,
      favorites: [...favorites],
      queue: upcoming
        .filter((i) => !tracks[i]?.local)
        .map((i) => tracks[i]?.id)
        .filter(Boolean)
    });
  }
  function node(tag, cls, txt) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt !== undefined) n.textContent = txt;
    return n;
  }
  function button(cls, txt, label, fn) {
    const b = node('button', cls, txt);
    b.type = 'button';
    b.setAttribute('aria-label', label);
    b.onclick = fn;
    return b;
  }
  function playLabel(id, paused) {
    const b = $(id);
    b.dataset.playing = String(!paused);
    b.title = paused ? 'Play' : 'Pause';
    b.setAttribute('aria-label', paused ? 'Play' : 'Pause');
  }
  const svgNS = 'http://www.w3.org/2000/svg';
  function svgIcon(size = 15) {
    const icon = document.createElementNS(svgNS, 'svg');
    icon.setAttribute('viewBox', '0 0 24 24');
    icon.setAttribute('width', size);
    icon.setAttribute('height', size);
    icon.setAttribute('aria-hidden', 'true');
    icon.setAttribute('focusable', 'false');
    return icon;
  }
  function pauseIcon() {
    const icon = svgIcon();
    for (const x of [7, 13]) {
      const bar = document.createElementNS(svgNS, 'rect');
      bar.setAttribute('x', x);
      bar.setAttribute('y', '5');
      bar.setAttribute('width', '4');
      bar.setAttribute('height', '14');
      bar.setAttribute('rx', '1');
      bar.setAttribute('fill', 'currentColor');
      icon.append(bar);
    }
    return icon;
  }
  const actionPaths = {
    star: 'm12 3 2.8 5.7 6.3.9-4.5 4.4 1.1 6.2-5.7-3-5.7 3 1.1-6.2L3 9.6l6.2-.9L12 3Z',
    add: 'M12 5v14M5 12h14',
    up: 'M12 19V5m-6 6 6-6 6 6',
    down: 'M12 5v14m-6-6 6 6 6-6',
    remove: 'm6 6 12 12M18 6 6 18'
  };
  function iconButton(cls, name, label, fn) {
    const b = button(cls, '', label, fn);
    const icon = svgIcon();
    const path = document.createElementNS(svgNS, 'path');
    path.setAttribute('d', actionPaths[name]);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '1.7');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    icon.append(path);
    b.append(icon);
    return b;
  }
  function note(s) {
    $('musicNote').textContent = s;
    $('homeAudioNote').textContent = s;
  }
  function syncVolume() {
    const percent = Math.round(audio.volume * 100);
    $('musicVolume').value = $('dockVolume').value = $('homeVolume').value = percent;
    for (const prefix of ['home', 'dock']) {
      $(prefix + 'VolPercent').textContent = percent + '%';
      $(prefix + 'VolumeShell').dataset.muted = String(audio.muted || percent === 0);
      $(prefix + 'VolToggle').setAttribute(
        'aria-label',
        audio.muted ? 'Volume controls (muted)' : 'Volume controls (' + percent + '%)'
      );
    }
    for (const id of ['homeMute', 'dockMute']) {
      $(id).textContent = audio.muted ? 'unmute' : 'mute';
      $(id).setAttribute('aria-pressed', String(audio.muted));
      $(id).setAttribute('aria-label', audio.muted ? 'Unmute music' : 'Mute music');
    }
  }
  function updateControls() {
    const t = tracks[index],
      p = parts(t),
      paused = audio.paused;
    $('trackTitle').textContent = p[0];
    $('trackArtist').textContent = p[1] || 'NGP playlist';
    $('homeTrack').textContent = p[0];
    $('homeArtist').textContent = p[1] || 'NGP playlist';
    $('dockTitle').textContent = p[0];
    $('dockArtist').textContent = p[1] || 'NGP playlist';
    for (const id of ['playMusic', 'dockPlay', 'homePlay']) playLabel(id, paused && !intent);
    $('playerState').textContent = failed
      ? 'Unavailable'
      : !paused
        ? 'Playing'
        : intent
          ? 'Loading…'
          : 'Paused';
    $('playDot').classList.toggle('active', !paused);
    $('homeMute').setAttribute('aria-label', audio.muted ? 'Unmute music' : 'Mute music');
    $('homeMute').setAttribute('aria-pressed', String(audio.muted));
    $('homeListening').textContent = paused ? 'music' : 'now playing';
    showNextPreview();
    $('repeatMusic').textContent =
      repeat === 'one' ? 'Repeat one' : repeat === 'off' ? 'Repeat off' : 'Repeat all';
    $('repeatMusic').setAttribute('aria-pressed', String(repeat !== 'off'));
    $('profileRepeat').textContent =
      repeat === 'one' ? 'repeat one' : repeat === 'off' ? 'repeat off' : 'repeat all';
    $('favoriteMusic').setAttribute('aria-pressed', String(favorites.has(t.id)));
    $('favoriteMusic').textContent = favorites.has(t.id) ? 'Saved' : 'Save';
    $('homeFavorite').setAttribute('aria-pressed', String(favorites.has(t.id)));
    $('homeFavorite').textContent = favorites.has(t.id) ? 'saved' : 'save song';
    $('muteMusic').textContent = audio.muted ? 'Unmute' : 'Mute';
    $('muteMusic').setAttribute('aria-pressed', String(audio.muted));
    syncVolume();
    $('musicRate').value = String(audio.playbackRate);
    document.querySelector('.sound-bars')?.classList.toggle('playing', !paused);
    try {
      if ('mediaSession' in navigator) {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: p[0],
          artist: p[1],
          album: 'NGP Music'
        });
        navigator.mediaSession.playbackState = paused ? 'paused' : 'playing';
      }
    } catch {}
    for (const row of $('musicQueue').children) {
      const i = Number(row.dataset.track);
      if (!Number.isInteger(i) || !tracks[i]) continue;
      row.classList.toggle('current', i === index);
      const playing = i === index && !paused;
      const number = row.querySelector('.track-number');
      const select = row.querySelector('.track-select');
      if (number.dataset.playing !== String(playing)) {
        number.dataset.playing = String(playing);
        if (playing) number.replaceChildren(pauseIcon());
        else number.textContent = String(i + 1).padStart(2, '0');
      }
      const action = (playing ? 'Pause ' : 'Play ') + parts(tracks[i])[0];
      number.setAttribute('aria-label', action);
      select.setAttribute('aria-label', action);
      select.setAttribute('aria-current', String(i === index));
      const f = row.querySelector('.track-save');
      const saved = favorites.has(tracks[i].id);
      f.setAttribute('aria-pressed', String(saved));
      f.setAttribute('aria-label', (saved ? 'Remove favorite ' : 'Save ') + parts(tracks[i])[0]);
    }
    save();
  }
  function visibleTracks() {
    const normalize = s => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
    const words = normalize($('musicSearch').value).trim().split(/\s+/);
    let list = tracks
      .map((t, i) => ({ t, i }))
      .filter(
        ({ t }) =>
          (filter === 'all' ||
            (filter === 'saved' && favorites.has(t.id)) ||
            (filter === 'recent' && recent.includes(t.id)) ||
            (filter === 'local' && t.local)) &&
          words.every(word => normalize(t.title).includes(word))
      );
    if (sort === 'title') list.sort((a, b) => parts(a.t)[0].localeCompare(parts(b.t)[0]));
    else if (sort === 'artist') list.sort((a, b) => parts(a.t)[1].localeCompare(parts(b.t)[1]));
    else if (filter === 'recent')
      list.sort((a, b) => recent.indexOf(a.t.id) - recent.indexOf(b.t.id));
    return list;
  }
  function drawLibrary() {
    const root = $('musicQueue');
    root.replaceChildren();
    const list = visibleTracks();
    $('musicCount').textContent = list.length + ' / ' + tracks.length;
    for (const { t, i } of list) {
      const r = node('div', 'library-track');
      r.dataset.track = i;
      const p = parts(t);
      const n = button('track-number', String(i + 1).padStart(2, '0'), 'Play ' + p[0], () =>
        i === index && !audio.paused ? pause() : choose(i, true)
      );
      const title = button('track-select', '', 'Play ' + p[0], () =>
        i === index && !audio.paused ? pause() : choose(i, true)
      );
      title.append(node('span', 'track-title', p[0]), node('span', 'track-artist', p[1] || '—'));
      const dur = node(
        'span',
        'track-time',
        Number.isFinite(durations[t.id]) ? fmt(durations[t.id]) : '—'
      );
      const f = iconButton('track-action track-save', 'star', 'Save ' + p[0], () =>
        toggleFavorite(i)
      );
      const add = iconButton('track-action', 'add', 'Queue ' + p[0], () => enqueue(i));
      f.title = 'Favorite';
      add.title = 'Add to queue';
      r.append(n, title, dur, f, add);
      root.append(r);
    }
    if (!list.length) root.append(node('p', 'notice', 'No matching tracks.'));
    updateControls();
  }
  function toggleFavorite(i) {
    const t = tracks[i];
    if (!t) return;
    favorites.has(t.id) ? favorites.delete(t.id) : favorites.add(t.id);
    if (filter === 'saved') drawLibrary();
    else updateControls();
  }
  function setFilter(v) {
    filter = v;
    for (const [id, val] of [
      ['allMusic', 'all'],
      ['savedMusic', 'saved'],
      ['recentMusic', 'recent'],
      ['localFilter', 'local']
    ])
      $(id).setAttribute('aria-pressed', String(v === val));
    drawLibrary();
  }
  const undoQueue = [], redoQueue = [];
  let previousQueue = upcoming.slice();
  function restoreQueue(from, to) {
    if (!from.length) return;
    to.push(upcoming.slice());
    upcoming = from.pop();
    drawNext('restore');
    const focus = from.length ? from : to;
    $(focus === undoQueue ? 'undoQueue' : 'redoQueue').focus({preventScroll:true});
    notify('Queue updated. ' + upcoming.length + ' up next.');
  }
  $('undoQueue').onclick = () => restoreQueue(undoQueue, redoQueue);
  $('redoQueue').onclick = () => restoreQueue(redoQueue, undoQueue);
  function drawNext(action = 'edit') {
    // Once playback advances, restoring an old list would replay consumed tracks.
    if (action === 'advance') {
      undoQueue.length = 0;
      redoQueue.length = 0;
    } else if (action === 'edit' && (upcoming.length !== previousQueue.length ||
         upcoming.some((track, i) => track !== previousQueue[i]))) {
      undoQueue.push(previousQueue);
      if (undoQueue.length > 20) undoQueue.shift();
      redoQueue.length = 0;
    }
    previousQueue = upcoming.slice();
    $('undoQueue').hidden = !undoQueue.length;
    $('redoQueue').hidden = !redoQueue.length;
    $('clearNext').disabled = !upcoming.length;
    $('shuffleQueue').disabled = upcoming.length < 2;
    const root = $('nextList');
    root.replaceChildren();
    $('queueCount').textContent = upcoming.length ? '(' + upcoming.length + ')' : '';
    if (!upcoming.length) root.append(node('p', 'fine', 'No manual queue. Shuffle is on.'));
    upcoming.forEach((i, j) => {
      if (!tracks[i]) return;
      const r = node('div', 'next-entry'),
        c = node('div', 'next-controls');
      r.append(node('span', '', parts(tracks[i])[0]));
      const up = iconButton('text-button', 'up', 'Move up', () => {
        [upcoming[j - 1], upcoming[j]] = [upcoming[j], upcoming[j - 1]];
        drawNext();
      });
      up.disabled = j === 0;
      const down = iconButton('text-button', 'down', 'Move down', () => {
        [upcoming[j + 1], upcoming[j]] = [upcoming[j], upcoming[j + 1]];
        drawNext();
      });
      down.disabled = j === upcoming.length - 1;
      c.append(
        up,
        down,
        iconButton('text-button', 'remove', 'Remove from queue', () => {
          upcoming.splice(j, 1);
          drawNext();
        })
      );
      r.append(c);
      root.append(r);
    });
    showNextPreview();
    save();
  }
  const mixKey = 'ngp-hub-playlists-v1';
  const mixMessage = (note) => { $('mixNote').textContent = note; };
  function playlists() {
    const data = read(mixKey, []);
    return Array.isArray(data) ? data.filter((x) =>
      typeof x?.name === 'string' && Array.isArray(x.ids) && x.ids.length <= 100
    ) : [];
  }
  function writeLists(lists, message) {
    try {
      localStorage.setItem(mixKey, JSON.stringify(lists));
    } catch {
      mixMessage('Storage unavailable. Export the queue to keep a copy.');
      return false;
    }
    drawLists();
    mixMessage(message);
    return true;
  }
  function saveList(indices) {
    const name = $('mixName').value.trim().slice(0, 40);
    if (!name) {
      $('mixName').focus();
      return mixMessage('Name your playlist first.');
    }
    const ids = indices.map(i => tracks[i]).filter(t => t && !t.local).map(t => t.id);
    if (!ids.length) return mixMessage('Pick some library tracks to save.');
    if (ids.length > 100) return mixMessage('Narrow the results to 100 tracks or fewer.');
    const lists = playlists();
    const at = lists.findIndex(x => x.name.toLowerCase() === name.toLowerCase());
    if (at >= 0 && !window.confirm('Replace “' + lists[at].name + '” with these tracks?')) return;
    if (at >= 0) lists.splice(at, 1);
    lists.unshift({ name, ids });
    if (writeLists(lists, 'Saved “' + name + '”.' + (ids.length < indices.length ? ' Local files skipped.' : '')))
      $('mixName').value = '';
  }
  function useList(list, playNow) {
    const indices = list.ids.map(id => tracks.findIndex(t => !t.local && t.id === id)).filter(i => i >= 0);
    if (!indices.length) return mixMessage('These tracks are no longer available.');
    if (playNow) {
      if (upcoming.length && !window.confirm('Replace Up next and play “' + list.name + '”?')) return;
      upcoming = indices.slice(1);
      choose(indices[0]);
    } else {
      if (indices.length + upcoming.length > 100) return mixMessage('Too many tracks to fit. Make room in Up next first.');
      upcoming.push(...indices);
    }
    drawNext();
    mixMessage((playNow ? 'Playing ' : 'Queued ') + list.name + '.' +
      (indices.length < list.ids.length ? ' Unavailable tracks skipped.' : ''));
  }
  function drawLists() {
    const root = $('mixList'), lists = playlists();
    root.replaceChildren();
    $('mixCount').textContent = lists.length ? '(' + lists.length + ')' : '';
    for (const list of lists) {
      const row = node('div', 'mix-entry');
      row.append(node('strong', '', list.name + ' · ' + list.ids.length),
        button('text-button', 'Play', 'Play ' + list.name, () => useList(list, true)),
        button('text-button', 'Queue', 'Queue ' + list.name, () => useList(list, false)),
        button('text-button', 'Delete', 'Delete ' + list.name, () => {
          if (window.confirm('Delete “' + list.name + '” from this browser?'))
            writeLists(playlists().filter(x => x.name !== list.name), 'Playlist removed.');
        }));
      root.append(row);
    }
  }
  $('saveResults').onclick = () => saveList(visibleTracks().map(x => x.i));
  $('saveQueue').onclick = () => saveList(upcoming);
  window.addEventListener('storage', e => { if (e.key === mixKey || e.key === null) drawLists(); });
  drawLists();

  function enqueue(i) {
    if (!tracks[i] || upcoming.length >= 100) {
      notify('Queue full. Remove a track first.');
      return false;
    }
    upcoming.push(i);
    drawNext();
    notify('Added to queue.');
    return true;
  }
  function progress() {
    const d = audio.duration,
      t = audio.currentTime,
      valid = Number.isFinite(d) && d > 0,
      v = valid ? Math.round(Math.max(0, Math.min(1, t / d)) * 1000) : 0;
    for (const [seek, elapsed, duration] of [
      ['musicSeek', 'elapsed', 'duration'],
      ['homeSeek', 'homeElapsed', 'homeDuration']
    ]) {
      const slider = $(seek);
      slider.setAttribute('aria-disabled', String(!valid));
      slider.value = v;
      slider.setAttribute(
        'aria-valuetext',
        valid ? fmt(t) + ' of ' + fmt(d) : 'Track duration unavailable'
      );
      $(elapsed).textContent = fmt(t);
      $(duration).textContent = fmt(d);
    }
    $('dockProgress').style.width = v / 10 + '%';
  }
  function setSource(i, s = 0) {
    switching = true;
    loaded = i;
    source = s;
    failed = false;
    generation++;
    advancing = false;
    audio.pause();
    audio.src = tracks[i].urls[s];
    audio.load();
    audio.playbackRate = [0.75, 1, 1.25, 1.5].includes(Number($('musicRate').value))
      ? Number($('musicRate').value)
      : 1;
    switching = false;
    progress();
  }
  function failSource(g) {
    if (g !== generation || !intent || advancing) return;
    advancing = true;
    if (source + 1 < tracks[index].urls.length) {
      const pos = audio.currentTime;
      if (Number.isFinite(pos) && pos > 0) pendingPosition = pos;
      setSource(index, source + 1);
      play(false);
    } else {
      failed = true;
      intent = false;
      note('This track could not be loaded. Retry or choose another.');
      updateControls();
    }
  }
  async function play(retry = true) {
    if (!$('enterScreen').hidden) return;
    focusAudio.unlock();
    if (document.body.dataset.gameActive === 'true') {
      note('Close the game before playing site music.');
      return;
    }
    if (!tracks[index]) return;
    intent = true;
    if (loaded !== index || (failed && retry)) setSource(index, 0);
    const g = generation,
      req = ++playRequest;
    note('Loading…');
    updateControls();
    try {
      await audio.play();
      if (g === generation && req === playRequest && intent) {
        note('');
        updateControls();
      }
    } catch (e) {
      if (g !== generation || req !== playRequest || !intent) return;
      if (e?.name === 'NotAllowedError') {
        intent = false;
        note('Press play to start audio.');
        updateControls();
        if (!dismissed && document.body.dataset.page === 'home') reveal();
      } else if (e?.name !== 'AbortError') failSource(g);
    }
  }
  function pause(remember = true) {
    intent = false;
    playRequest++;
    audio.pause();
    note('');
    if (remember)
      try {
        sessionStorage.setItem('ngp-sound-mode', 'quiet');
      } catch {}
    updateControls();
  }
  function choose(i, go = true, remember = true) {
    if (!tracks[i]) return;
    if (remember && i !== index) {
      played.push(index);
      played = played.slice(-100);
    }
    intent = false;
    playRequest++;
    pendingPosition = null;
    index = i;
    bag = bag.filter((j) => j !== i);
    setSource(i, 0);
    note('');
    updateControls();
    if (go) play();
  }

  function mix(a) {
    for (let k = a.length - 1; k > 0; k--) {
      const j = Math.floor(Math.random() * (k + 1));
      [a[k], a[j]] = [a[j], a[k]];
    }
    return a;
  }
  function shuffled() {
    bag = mix(tracks.map((_, i) => i).filter((i) => i !== index));
  }
  function nextIndex() {
    if (repeat === 'one') return index;
    if (upcoming.length) return upcoming[0];
    return bag[bag.length - 1] ?? null;
  }
  function showNextPreview() {
    const t = tracks[nextIndex()];
    const text = t
      ? 'next: ' + parts(t)[0]
      : repeat === 'all'
        ? 'next: new shuffle cycle'
        : 'end of playlist';
    $('homeNextNote').textContent = text;
    $('nextPreview').textContent = text;
    $('openingSequence').textContent = 'shuffle';
  }
  function next(auto = false) {
    if (upcoming.length) {
      choose(upcoming.shift());
      drawNext('advance');
      return;
    }
    bag = bag.filter((j) => j !== index && tracks[j]);
    if (!bag.length) {
      if (auto && repeat === 'off') {
        pause();
        return;
      }
      shuffled();
    }
    choose(bag.pop() ?? index);
  }
  function previous() {
    if (audio.currentTime > 3) {
      audio.currentTime = 0;
      return;
    }
    choose(played.length ? played.pop() : index, true, false);
  }
  function seek(value) {
    if (Number.isFinite(audio.duration) && audio.duration > 0)
      audio.currentTime = (audio.duration * Number(value)) / 1000;
  }
  audio.addEventListener('loadedmetadata', () => {
    if (Number.isFinite(audio.duration)) {
      durations[tracks[index].id] = audio.duration;
      if (!tracks[index].local) put('ngp-track-durations', durations);
      const r = $('musicQueue').querySelector('[data-track="' + index + '"] .track-time');
      if (r) r.textContent = fmt(audio.duration);
    }
    if (pendingPosition !== null && Number.isFinite(audio.duration)) {
      try {
        audio.currentTime = Math.min(pendingPosition, audio.duration);
      } catch {}
      pendingPosition = null;
    }
    progress();
  });
  audio.addEventListener('timeupdate', progress);
  audio.addEventListener('durationchange', progress);
  audio.addEventListener('emptied', progress);
  audio.addEventListener('seeked', progress);
  audio.addEventListener('volumechange', () => {
    syncVolume();
    save();
  });
  audio.addEventListener('error', () => {
    if (!switching) failSource(generation);
  });
  audio.addEventListener('playing', () => {
    if (!intent) {
      audio.pause();
      return;
    }
    failed = false;
    note('');
    const t = tracks[index];
    if (t && !t.local) {
      recent = [t.id, ...recent.filter((x) => x !== t.id)].slice(0, 50);
      put('ngp-recent-music', recent);
    }
    try {
      sessionStorage.setItem('ngp-sound-mode', 'sound');
    } catch {}
    dismiss();
    if (filter === 'recent') drawLibrary();
    else updateControls();
  });
  audio.addEventListener('pause', () => {
    if (!switching) updateControls();
  });
  audio.addEventListener('ended', () => {
    if (repeat === 'one') {
      audio.currentTime = 0;
      play();
    } else next(true);
  });
  for (const id of ['playMusic', 'homePlay', 'dockPlay'])
    $(id).onclick = () => (audio.paused && !intent ? play() : pause());
  for (const id of ['prevMusic', 'dockPrev', 'homePrev']) $(id).onclick = previous;
  for (const id of ['nextMusic', 'homeNext', 'dockNext']) $(id).onclick = () => next(false);
  $('replayMusic').onclick = () => {
    if (loaded === index) audio.currentTime = 0;
    play();
  };
  // Seek in seconds, not range ticks; a long song shouldn't take 900 key presses.
  for (const id of ['musicSeek', 'homeSeek']) {
    const slider = $(id);
    slider.oninput = () => {
      if (slider.getAttribute('aria-disabled') === 'true') {
        progress();
        return;
      }
      seek(slider.value);
      progress();
    };
    slider.addEventListener('keydown', (e) => {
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
      progress();
    });
  }
  for (const id of ['musicVolume', 'dockVolume', 'homeVolume'])
    $(id).oninput = () => {
      audio.volume = Number($(id).value) / 100;
      audio.muted = false;
      updateControls();
    };
  $('musicRate').onchange = () => {
    audio.playbackRate = Number($('musicRate').value);
    save();
  };
  $('muteMusic').onclick =
    $('homeMute').onclick =
    $('dockMute').onclick =
      () => {
        audio.muted = !audio.muted;
        updateControls();
      };
  $('shuffleMusic').onclick = $('homeShuffle').onclick = () => {
    shuffled();
    drawNext();
    updateControls();
    notify('Shuffle refreshed.');
  };
  $('repeatMusic').onclick = () => {
    repeat = repeat === 'all' ? 'one' : repeat === 'one' ? 'off' : 'all';
    updateControls();
  };
  $('favoriteMusic').onclick = $('homeFavorite').onclick = () => toggleFavorite(index);
  $('allMusic').onclick = () => setFilter('all');
  $('savedMusic').onclick = () => setFilter('saved');
  $('recentMusic').onclick = () => setFilter('recent');
  $('localFilter').onclick = () => setFilter('local');
  $('playResults').onclick = () => {
    const list = visibleTracks().map((x) => x.i);
    if (!list.length) return notify('No songs to play.');
    const order = shuffle ? mix(list.slice()) : list;
    const first = order.shift();
    upcoming = order.slice(0, 100);
    choose(first);
    drawNext();
  };
  $('queueResults').onclick = () => {
    const list = visibleTracks().map((x) => x.i);
    const count = Math.min(100 - upcoming.length, list.length);
    upcoming.push(...list.slice(0, count));
    drawNext();
    notify('Queued ' + count + ' of ' + list.length + ' results.' + (count < list.length ? ' Queue full.' : ''));
  };
  $('randomTrack').onclick = () => {
    const pool = visibleTracks()
      .map((x) => x.i)
      .filter((i) => i !== index);
    if (pool.length) choose(pool[Math.floor(Math.random() * pool.length)]);
    else notify('No other matching songs.');
  };
  $('jumpTrack').onclick = () => {
    $('musicSearch').value = '';
    setFilter('all');
    const row = [...$('musicQueue').children].find((r) => Number(r.dataset.track) === index);
    row?.scrollIntoView?.({ block: 'center', behavior: 'auto' });
    row?.querySelector('.track-select')?.focus();
  };
  $('clearRecent').onclick = () => {
    recent = [];
    put('ngp-recent-music', recent);
    if (filter === 'recent') drawLibrary();
    notify('Listening history cleared.');
  };
  $('shuffleQueue').onclick = () => {
    mix(upcoming);
    drawNext();
  };
  $('musicSearch').oninput = drawLibrary;
  $('musicSort').onchange = () => {
    sort = $('musicSort').value;
    drawLibrary();
  };
  $('clearNext').onclick = () => {
    upcoming = [];
    drawNext();
  };
  $('queueFavorite').onclick = () => {
    const list = tracks.map((t, i) => (favorites.has(t.id) ? i : -1)).filter((i) => i >= 0);
    if (!list.length) {
      notify('Save some songs first.');
      return;
    }
    const count = Math.min(100 - upcoming.length, list.length);
    if (!count) return notify('Queue full. Remove a track first.');
    upcoming.push(...list.slice(0, count));
    drawNext();
    notify('Queued ' + count + ' of ' + list.length + ' favorites.' + (count < list.length ? ' Queue full.' : ''));
  };
  $('exportPlaylist').onclick = () => {
    const list = {
      format: 'ngp-playlist',
      version: 1,
      favorites: [...favorites].filter((id) => tracks.some((t) => t.id === id && !t.local)),
      queue: upcoming
        .map((i) => tracks[i])
        .filter((t) => t && !t.local)
        .map((t) => t.id)
    };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(list, null, 2)], { type: 'application/json' })
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ngp-playlist.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    $('playlistNote').textContent = 'Playlist exported.';
  };
  $('importPlaylist').onchange = async () => {
    const f = $('importPlaylist').files[0];
    if (!f) return;
    try {
      if (f.size > 100000) throw Error('File too large');
      const data = JSON.parse(await f.text());
      const count = applyPlaylist(data);
      $('playlistNote').textContent = 'Added ' + count + ' entries from playlist.';
    } catch (e) {
      $('playlistNote').textContent = 'Invalid playlist: ' + String(e.message || e).slice(0, 100);
    } finally {
      $('importPlaylist').value = '';
    }
  };
  function applyPlaylist(data) {
    if (
      data?.format !== 'ngp-playlist' ||
      data.version !== 1 ||
      !Array.isArray(data.favorites) ||
      !Array.isArray(data.queue)
    )
      throw Error('Unsupported format');
    const available = new Map(
      tracks.map((t, i) => [t.id, i]).filter(([id, i]) => !tracks[i].local)
    );
    let added = 0;
    for (const id of data.favorites.slice(0, 500))
      if (available.has(id) && !favorites.has(id)) {
        favorites.add(id);
        added++;
      }
    for (const id of data.queue.slice(0, 100))
      if (available.has(id) && upcoming.length < 100) {
        upcoming.push(available.get(id));
        added++;
      }
    drawLibrary();
    drawNext();
    return added;
  }
  let routedTrack = requested;
  window.addEventListener?.('ngp:route', () => {
    const id =
      document.body.dataset.page === 'music'
        ? new URL(location.href).searchParams.get('track')
        : null;
    if (id && id !== routedTrack) {
      const i = tracks.findIndex((t) => t.id === id);
      if (i >= 0 && i !== index) choose(i, !audio.paused || intent);
    }
    routedTrack = id;
  });
  $('shareTrack').onclick = () => {
    if (tracks[index].local) {
      notify('Local audio cannot be shared.');
      return;
    }
    const u = new URL('/music/', location.origin);
    u.searchParams.set('track', tracks[index].id);
    try {
      copy(u.href);
    } catch {}
  };
  $('localMusic').onchange = () => {
    let count = 0;
    for (const f of $('localMusic').files) {
      if (
        tracks.length >= 400 ||
        (!f.type.startsWith('audio/') && !/\.(ogg|m4a|mp3|wav|flac|aac|opus)$/i.test(f.name))
      )
        continue;
      const id = 'local-' + f.name + '-' + f.size + '-' + f.lastModified;
      if (tracks.some((t) => t.id === id)) continue;
      tracks.push({
        id,
        title: f.name.replace(/\.[^.]+$/, ''),
        local: true,
        urls: [URL.createObjectURL(f)]
      });
      bag.splice(Math.floor(Math.random() * (bag.length + 1)), 0, tracks.length - 1);
      count++;
    }
    setFilter('all');
    $('localMusic').value = '';
    notify(count ? count + ' local tracks added.' : 'No new audio files.');
  };
  $('sleepMusic').onchange = () => {
    const n = Number($('sleepMusic').value);
    sleepUntil = n ? Date.now() + n * 60000 : 0;
    updateSleep();
  };
  function updateSleep() {
    if (!sleepUntil) {
      $('sleepNote').textContent = '';
      return;
    }
    const left = Math.max(0, sleepUntil - Date.now());
    if (!left) {
      sleepUntil = 0;
      $('sleepMusic').value = '0';
      pause();
      $('sleepNote').textContent = 'Sleep timer finished.';
      return;
    }
    $('sleepNote').textContent = 'Pauses in ' + fmt(Math.ceil(left / 1000));
  }
  setInterval(updateSleep, 1000);
  document.addEventListener('keydown', (e) => {
    if (
      document.body.dataset.page !== 'music' ||
      !document.querySelector('#enterScreen').hidden ||
      document.querySelector('dialog[open]') ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      e.target.closest('input,textarea,select,button,[contenteditable]')
    )
      return;
    if (e.code === 'Space') {
      e.preventDefault();
      audio.paused && !intent ? play() : pause();
    } else if (e.key === 'ArrowRight') {
      if (Number.isFinite(audio.duration)) {
        e.preventDefault();
        audio.currentTime = Math.min(audio.duration, audio.currentTime + 5);
      }
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      audio.currentTime = Math.max(0, audio.currentTime - 5);
    }
  });
  try {
    if ('mediaSession' in navigator) {
      for (const [action, handler] of Object.entries({
        play: () => play(),
        pause: () => pause(),
        nexttrack: () => next(false),
        previoustrack: previous,
        seekto: (e) => {
          if (Number.isFinite(e.seekTime) && Number.isFinite(audio.duration))
            audio.currentTime = Math.max(0, Math.min(audio.duration, e.seekTime));
        }
      }))
        try {
          navigator.mediaSession.setActionHandler(action, handler);
        } catch {}
    }
  } catch {}
  const gate = $('enterScreen');
  let dismissed = false;
  const background = [
    document.querySelector('header'),
    document.querySelector('main'),
    document.querySelector('footer'),
    $('musicDock')
  ].filter(Boolean);
  function reveal() {
    if (dismissed) return;
    gate.hidden = false;
    for (const n of background) n.inert = true;
    $('enterSound').focus({ preventScroll: true });
  }
  function dismiss() {
    dismissed = true;
    for (const n of background) n.inert = false;
    gate.hidden = true;
  }
  function enter(sound) {
    if (dismissed) return;
    dismiss();
    if (sound && read('ngp-autoplay', true) !== false) {
      try {
        sessionStorage.setItem('ngp-sound-mode', 'sound');
      } catch {}
      play();
    } else {
      pause();
      if (loaded !== index) {
        audio.preload = 'metadata';
        setSource(index, 0);
      }
    }
    document.querySelector('main')?.focus({ preventScroll: true });
  }
  $('enterSound').onclick = () => enter(true);
  $('enterQuiet').onclick = (e) => {
    e.stopPropagation();
    enter(false);
  };
  gate.onclick = (e) => {
    if (!e.target.closest('button')) enter(true);
  };
  document.addEventListener('keydown', (e) => {
    if (gate.hidden) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      enter(false);
    } else if (e.key === 'Tab') {
      e.preventDefault();
      (document.activeElement === $('enterSound') ? $('enterQuiet') : $('enterSound')).focus();
    }
  });
  window.ngpSiteMusic = {
    tracksForSearch: () => tracks.map((track, i) => ({
      title: track.title,
      favorite: favorites.has(track.id),
      queue: () => enqueue(i),
      play: () => i === index ? play() : choose(i)
    })),
    listeningTrack: () =>
      !audio.paused &&
      !audio.ended &&
      !audio.muted &&
      audio.volume > 0 &&
      audio.readyState >= 2 &&
      !tracks[index]?.local
        ? tracks[index]?.id || null
        : null,
    suspendForGame() {
      pause(false);
      note('Site music paused while the game is open.');
    },
    gameClosed() {
      note('');
    }
  };
  $('musicRate').value = String(audio.playbackRate);
  if (shuffle) shuffled();
  drawLibrary();
  drawNext();
  progress();
  // Open the entry screen once. Having to click that shit on every tab switch sucked.
  reveal();
})();
