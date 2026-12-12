(function () {
  'use strict';
  const $ = (id) => document.getElementById(id),
    v = (id) => $(id).value;
  const read = (k, d) => {
    try {
      return JSON.parse(localStorage.getItem(k)) ?? d;
    } catch {
      return d;
    }
  };
  const write = (k, x) => {
    try {
      localStorage.setItem(k, JSON.stringify(x));
      return true;
    } catch {
      return false;
    }
  };
  const fmt = (n) => Number(n.toFixed(6)).toLocaleString('en-US', { maximumFractionDigits: 6 });
  const finite = (x) => {
    if (String(x).trim() === '' || !Number.isFinite(Number(x)))
      throw Error('Enter a valid number.');
    return Number(x);
  };
  function stackCalc(n, s) {
    if (!Number.isSafeInteger(n) || n < 0 || n > 1e9 || ![1, 16, 64].includes(s))
      throw Error('Enter a whole item count.');
    return (
      'Full stacks: ' +
      Math.floor(n / s) +
      '\nRemainder: ' +
      (n % s) +
      '\nSlots needed: ' +
      Math.ceil(n / s) +
      '\n27-slot containers: ' +
      Math.ceil(n / (27 * s))
    );
  }
  function distanceCalc(a, b) {
    const parse = (s) => {
      const x = s.trim().split(/\s+/).map(finite);
      if (x.length !== 3 || x.some((n) => Math.abs(n) > 30000000))
        throw Error('Use X Y Z within ±30,000,000.');
      return x;
    };
    const x = parse(a),
      y = parse(b),
      d = y.map((n, i) => n - x[i]);
    return (
      '3D distance: ' +
      fmt(Math.hypot(...d)) +
      ' blocks\nHorizontal distance: ' +
      fmt(Math.hypot(d[0], d[2])) +
      ' blocks\nDelta: ' +
      d.map(fmt).join(', ')
    );
  }
  function byteCalc(n, u) {
    const units = { B: 1, KB: 1e3, MB: 1e6, GB: 1e9, KiB: 1024, MiB: 1048576, GiB: 1073741824 };
    if (n < 0 || !units[u] || !Number.isFinite(n * units[u])) throw Error('Invalid size.');
    const b = n * units[u];
    return Object.entries(units)
      .map(([k, z]) => fmt(b / z) + ' ' + k)
      .join('\n');
  }
  function rgbCalc(s) {
    s = s.trim().replace(/^#/, '');
    if (/^[0-9a-f]{3}$/i.test(s)) s = [...s].map((c) => c + c).join('');
    if (!/^[0-9a-f]{6}$/i.test(s)) throw Error('Use a 3- or 6-digit HEX color.');
    const [r, g, b] = s.match(/../g).map((x) => parseInt(x, 16)),
      rgb = [r, g, b].map((n) => n / 255),
      max = Math.max(...rgb),
      min = Math.min(...rgb),
      d = max - min,
      l = (max + min) / 2;
    let hue = 0;
    if (d)
      hue =
        (max === rgb[0]
          ? (rgb[1] - rgb[2]) / d + (rgb[1] < rgb[2] ? 6 : 0)
          : max === rgb[1]
            ? (rgb[2] - rgb[0]) / d + 2
            : (rgb[0] - rgb[1]) / d + 4) * 60;
    const sat = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
    return {
      hex: '#' + s.toLowerCase(),
      text:
        '#' +
        s.toLowerCase() +
        '\nrgb(' +
        [r, g, b].join(', ') +
        ')\nhsl(' +
        Math.round(hue) +
        ', ' +
        Math.round(sat * 100) +
        '%, ' +
        Math.round(l * 100) +
        '%)'
    };
  }
  function durationCalc(a, b, op) {
    const parse = (s) => {
      const m = /^(\d{1,7}):([0-5]\d):([0-5]\d)$/.exec(s.trim());
      if (!m) throw Error('Use HH:MM:SS.');
      return +m[1] * 3600 + +m[2] * 60 + +m[3];
    };
    const n = parse(a) + (op === 'Subtract' ? -1 : 1) * parse(b),
      s = Math.abs(n);
    return (
      (n < 0 ? '-' : '') +
      [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60]
        .map((n) => String(n).padStart(2, '0'))
        .join(':') +
      '\n' +
      n +
      ' seconds'
    );
  }
  function jsonDiff(a, b) {
    const changes = [];
    let count = 0;
    function walk(x, y, p, depth) {
      if (++count > 10000 || depth > 100) throw Error('JSON too complex.');
      if (changes.length >= 100 || Object.is(x, y)) return;
      const both =
        x !== null &&
        y !== null &&
        typeof x === 'object' &&
        typeof y === 'object' &&
        Array.isArray(x) === Array.isArray(y);
      if (both) {
        for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) {
          const next = p + '/' + k.replace(/~/g, '~0').replace(/\//g, '~1');
          if (!Object.hasOwn(x, k)) changes.push('+ ' + next);
          else if (!Object.hasOwn(y, k)) changes.push('- ' + next);
          else walk(x[k], y[k], next, depth + 1);
          if (changes.length >= 100) break;
        }
      } else
        changes.push(
          '~ ' +
            (p || '/') +
            ': ' +
            JSON.stringify(x).slice(0, 100) +
            ' → ' +
            JSON.stringify(y).slice(0, 100)
        );
    }
    walk(JSON.parse(a), JSON.parse(b), '', 0);
    return changes.length
      ? changes.join('\n') + (changes.length >= 100 ? '\n(first 100 differences)' : '')
      : 'No differences.';
  }
  function setup(id, fn) {
    $(id + 'Run').onclick = async () => {
      const button = $(id + 'Run');
      button.disabled = true;
      try {
        $(id + 'Result').textContent = await fn();
      } catch (e) {
        $(id + 'Result').textContent = e.message;
      } finally {
        button.disabled = false;
      }
    };
    $(id + 'Copy').onclick = () => copy($(id + 'Result').textContent);
  }
  setup('stacks', () => stackCalc(finite(v('stackCount')), Number(v('stackSize'))));
  setup('distance', () => distanceCalc(v('distFrom'), v('distTo')));
  setup('bytes', () => byteCalc(finite(v('byteValue')), v('byteUnit')));
  setup('rgb', () => {
    const c = rgbCalc(v('rgbHex'));
    $('rgbSample').style.background = c.hex;
    $('rgbPicker').value = c.hex;
    return c.text;
  });
  $('rgbPicker').oninput = () => {
    $('rgbHex').value = v('rgbPicker');
    $('rgbRun').click();
  };
  setup('url', () => {
    const u = new URL(v('urlValue'));
    if (!['http:', 'https:'].includes(u.protocol)) throw Error('Use HTTP or HTTPS.');
    return [
      'Protocol: ' + u.protocol,
      'Host: ' + u.host,
      'Path: ' + u.pathname,
      'Fragment: ' + u.hash,
      'Parameters:',
      ...[...u.searchParams].map(([k, x]) => k + ' = ' + x)
    ].join('\n');
  });
  setup('duration', () => durationCalc(v('durationA'), v('durationB'), v('durationOp')));
  setup('jsondiff', () => jsonDiff(v('diffA'), v('diffB')));
  let pool = [],
    drawn = [];
  function resetPick() {
    pool = [
      ...new Set(
        v('pickEntries')
          .split(/\r?\n/)
          .map((s) => s.trim())
          .filter(Boolean)
      )
    ];
    drawn = [];
    $('pickerResult').textContent = pool.length + ' entries ready.';
  }
  $('pickEntries').oninput = $('pickReset').onclick = resetPick;
  setup('picker', () => {
    if (!pool.length) return 'No entries remaining. Reset to start again.';
    drawn.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    return 'Picked: ' + drawn.at(-1) + '\nRemaining: ' + pool.length + '\n\n' + drawn.join('\n');
  });
  setup('filehash', async () => {
    const f = $('checksumInput').files[0];
    if (!f || f.size > 64 * 1024 * 1024) throw Error('Select a file up to 64 MB.');
    const data = await crypto.subtle.digest(v('hashAlgorithm'), await f.arrayBuffer());
    return Array.from(new Uint8Array(data), (x) => x.toString(16).padStart(2, '0')).join('');
  });
  $('toolFilter').oninput = () => {
    const q = v('toolFilter').trim().toLowerCase();
    let n = 0;
    for (const b of document.querySelectorAll('[data-tool]')) {
      b.hidden = !b.textContent.toLowerCase().includes(q);
      if (!b.hidden) n++;
    }
    $('toolFilterNote').textContent = q ? n + ' matches' : '';
    window.dispatchEvent(new Event('ngp:tool-filter'));
  };
  let snippets = read('ngp-snippets', []);
  if (!Array.isArray(snippets)) snippets = [];
  snippets = snippets
    .filter((x) => x && typeof x.name === 'string' && typeof x.text === 'string')
    .slice(0, 100);
  let editing = -1;
  function persist() {
    const ok = write('ngp-snippets', snippets);
    $('snippetNote').textContent = ok ? 'Saved locally.' : 'Storage full. Export a backup.';
    return ok;
  }
  function resetEditor() {
    editing = -1;
    $('snippetName').value = $('snippetText').value = '';
    $('saveSnippet').textContent = 'Save snippet';
  }
  function render() {
    const out = $('snippetList'),
      q = v('snippetSearch').toLowerCase();
    out.replaceChildren();
    snippets.forEach((s, i) => {
      if (!(s.name + ' ' + s.text).toLowerCase().includes(q)) return;
      const row = document.createElement('div');
      row.className = 'snippet-row';
      const label = document.createElement('span');
      label.textContent = s.name;
      row.append(label);
      for (const [name, fn] of [
        ['Copy', () => copy(s.text)],
        [
          'Edit',
          () => {
            editing = i;
            $('snippetName').value = s.name;
            $('snippetText').value = s.text;
            $('saveSnippet').textContent = 'Update snippet';
          }
        ],
        [
          'Delete',
          () => {
            if (!confirm('Delete this snippet?')) return;
            snippets.splice(i, 1);
            resetEditor();
            persist();
            render();
          }
        ]
      ]) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn ghost';
        b.textContent = name;
        b.onclick = fn;
        row.append(b);
      }
      out.append(row);
    });
  }
  $('saveSnippet').onclick = () => {
    const name = v('snippetName').trim(),
      text = v('snippetText');
    if (!name || !text.trim()) {
      $('snippetNote').textContent = 'Enter a name and content.';
      return;
    }
    if (editing < 0 && snippets.length >= 100) {
      $('snippetNote').textContent = '100 snippet limit.';
      return;
    }
    const item = { name: name.slice(0, 80), text: text.slice(0, 20000) };
    if (editing >= 0) snippets[editing] = item;
    else snippets.push(item);
    persist();
    resetEditor();
    render();
  };
  $('cancelSnippet').onclick = resetEditor;
  $('snippetSearch').oninput = render;
  render();
  $('exportSnippets').onclick = () => {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify({ format: 'ngp-snippets', items: snippets }, null, 2)], {
        type: 'application/json'
      })
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ngp-snippets.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  $('importSnippets').onchange = async () => {
    const f = $('importSnippets').files[0];
    if (!f) return;
    try {
      if (f.size > 2100000) throw Error('File too large.');
      const d = JSON.parse(await f.text());
      if (d.format !== 'ngp-snippets' || !Array.isArray(d.items)) throw Error('Invalid backup.');
      let n = 0;
      for (const s of d.items.slice(0, 100)) {
        if (snippets.length >= 100) break;
        if (!s || typeof s.name !== 'string' || typeof s.text !== 'string') continue;
        const x = { name: s.name.slice(0, 80), text: s.text.slice(0, 20000) };
        if (!snippets.some((t) => t.name === x.name && t.text === x.text)) {
          snippets.push(x);
          n++;
        }
      }
      if (persist()) $('snippetNote').textContent = 'Imported ' + n + ' snippets.';
      resetEditor();
      render();
    } catch (e) {
      $('snippetNote').textContent = e.message;
    } finally {
      $('importSnippets').value = '';
    }
  };
  let start = null,
    elapsed = 0,
    laps = [];
  const current = () => elapsed + (start === null ? 0 : performance.now() - start);
  function watchFmt(ms) {
    const t = Math.floor(ms / 100);
    return (
      String(Math.floor(t / 600)).padStart(2, '0') +
      ':' +
      String(Math.floor(t / 10) % 60).padStart(2, '0') +
      '.' +
      (t % 10)
    );
  }
  function drawWatch() {
    $('watchTime').textContent = watchFmt(current());
    $('watchLaps').textContent = laps
      .map(
        (x, i) =>
          'Lap ' + (i + 1) + '  ' + watchFmt(x) + '  (+' + watchFmt(x - (laps[i - 1] || 0)) + ')'
      )
      .join('\n');
    $('watchToggle').textContent = start === null ? 'Start' : 'Pause';
  }
  $('watchToggle').onclick = () => {
    if (start !== null) {
      elapsed = current();
      start = null;
    } else start = performance.now();
    drawWatch();
  };
  $('watchLap').onclick = () => {
    if (start !== null && laps.length < 100) {
      laps.push(current());
      drawWatch();
    }
  };
  $('watchReset').onclick = () => {
    start = null;
    elapsed = 0;
    laps = [];
    drawWatch();
  };
  $('watchCopy').onclick = () => copy($('watchLaps').textContent);
  setInterval(() => {
    if (start !== null) $('watchTime').textContent = watchFmt(current());
  }, 100);
  drawWatch();
})();
