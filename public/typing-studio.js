(function () {
  'use strict';
  // Make text move without shipping a whole damn video.
  const clamp = (x, min, max, fallback) => {
    if (x == null || String(x).trim() === '') return fallback;
    const n = Number(x);
    return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : fallback;
  };
  const xml = (s) =>
    String(s)
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
      .replace(
        /[&<>"']/g,
        (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]
      );
  const color = (s, fallback) =>
    /^(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i.test((s || '').replace(/^#/, ''))
      ? '#' + s.replace(/^#/, '')
      : fallback;
  const flag = (p, k, fallback = false) => (p.has(k) ? /^(true|1|yes)$/i.test(p.get(k)) : fallback);
  const splitGraphemes = (s) =>
    Array.from(
      new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s),
      (v) => v.segment
    );
  const decimals = (n) => n.toFixed(9).replace(/0+$/, '').replace(/\.$/, '');
  function opacity(show, hide, total, loop, permanent) {
    const events = [[0, show === 0 ? 1 : 0]];
    if (show > 0) events.push([show, 1]);
    if (!permanent && hide < total) events.push([hide, 0]);
    events.push([total, permanent || hide >= total ? 1 : 0]);
    return `<animate attributeName="opacity" dur="${total}ms" calcMode="discrete" keyTimes="${events.map(([t]) => decimals(t / total)).join(';')}" values="${events.map(([, v]) => v).join(';')}" ${loop ? 'repeatCount="indefinite"' : 'fill="freeze"'}/>`;
  }
  function renderSVG(p) {
    const sep = (p.get('separator') || ';').slice(0, 20);
    const raw = (p.get('lines') || 'Nicholas Game Productions;Build something cool.').slice(
      0,
      3000
    );
    const lines = raw
      .split(sep)
      .filter((s) => s.trim())
      .slice(0, 16)
      .map((s) => splitGraphemes(s).slice(0, 100));
    if (!lines.length) lines.push(splitGraphemes('NGP Typing SVG'));
    const count = lines.length;
    const widths = (p.get('width') || '500')
      .split(';')
      .slice(0, 16)
      .map((v) => clamp(v, 40, 2400, 500));
    const w = Math.max(...widths),
      h = clamp(p.get('height'), 20, 1200, 64);
    const size = clamp(p.get('size'), 8, 160, 24),
      base = clamp(p.get('duration'), 100, 30000, 3500),
      pause = clamp(p.get('pause'), 0, 30000, 500);
    const delays = (p.get('delay') || '0')
      .split(';')
      .slice(0, 16)
      .map((v) => clamp(v, 0, 30000, 0));
    const font =
      (p.get('font') || 'monospace').slice(0, 100).replace(/[^\p{L}\p{N} ,_-]/gu, '') ||
      'monospace';
    const fg = color(p.get('color'), '#E6EDF3'),
      bg = color(p.get('background'), '#00000000');
    const spacing = (p.get('letterSpacing') || '').trim();
    const letterSpacing = /^-?\d{1,3}(?:\.\d{1,2})?(?:px|em|rem)?$/.test(spacing)
      ? spacing
      : 'normal';
    const center = flag(p, 'center'),
      middle = flag(p, 'vCenter', true),
      loop = flag(p, 'repeat', true),
      multi = flag(p, 'multiline');
    const padding = clamp(p.get('padding'), 0, 100, 8),
      weight = clamp(p.get('weight'), 100, 900, 500);
    const lineHeight = Math.ceil(size * 1.3);
    const g = (p.get('groups') || '').split(',').map(Number);
    const groups =
      g.every((n) => Number.isInteger(n) && n > 0) && g.reduce((a, b) => a + b, 0) === count
        ? g
        : multi
          ? [count]
          : Array(count).fill(1);
    const longest = Math.max(...widths);
    let cursor = 0,
      index = 0;
    const entries = [];
    for (let gi = 0; gi < groups.length; gi++) {
      const group = [];
      for (let row = 0; row < groups[gi]; row++, index++) {
        const chars = lines[index],
          width = widths[index] ?? widths[0];
        const duration = flag(p, 'widthSpeed')
          ? Math.max(100, Math.round((base * width) / longest))
          : base;
        cursor += delays[index] ?? delays[0];
        const start = cursor,
          typing = Math.max(50, Math.round(duration * 0.68));
        cursor += duration + pause;
        group.push({ chars, start, typing, row, rows: groups[gi] });
      }
      for (const e of group)
        entries.push({ ...e, hide: cursor, permanent: !loop && gi === groups.length - 1 });
    }
    const total = Math.max(cursor, 100);
    const content = entries
      .map((e) => {
        const x = center ? w / 2 : padding;
        const y = middle
          ? (h - (e.rows - 1) * lineHeight) / 2 + e.row * lineHeight
          : padding + size * 0.85 + e.row * lineHeight;
        const chars = e.chars
          .map((c, i) => {
            const show = e.start + Math.round((e.typing * i) / e.chars.length);
            return `<tspan opacity="${show === 0 ? 1 : 0}">${xml(c)}${opacity(show, e.hide, total, loop, e.permanent)}</tspan>`;
          })
          .join('');
        return `<text x="${x}" y="${y}" text-anchor="${center ? 'middle' : 'start'}" dominant-baseline="${middle ? 'central' : 'auto'}" xml:space="preserve">${chars}</text>`;
      })
      .join('\n');
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${xml(lines.map((x) => x.join('')).join(' / '))}"><title>${xml(lines.map((x) => x.join('')).join(' / '))}</title><rect width="100%" height="100%" fill="${bg}"/><g fill="${fg}" font-family="${xml(font)}" font-size="${size}" font-weight="${weight}" letter-spacing="${letterSpacing}">${content}</g></svg>`;
  }

  const defaults = {
    text: 'Nicholas Game Productions\nnicholasgp',
    color: '#dcb6c9',
    background: '#190f15',
    transparent: true,
    width: 600,
    height: 64,
    size: 24,
    font: 'monospace',
    time: 3500,
    pause: 500,
    delay: 0,
    padding: 8,
    weight: 500,
    spacing: 0,
    center: true,
    vCenter: true,
    repeat: true,
    multiline: false,
    format: 'svg'
  };
  const presets = {
    profile: {
      text: 'dev & gamer\ncreating NGP Client\nrunning NicholasSMP',
      width: 460,
      height: 42,
      size: 20,
      time: 3200,
      pause: 900
    },
    github: {
      text: 'Nicholas Game Productions\nNGP Client R20\nBuilding for the web',
      width: 850,
      height: 70,
      size: 26
    },
    server: {
      text: 'NicholasSMP | Season 2\nSurvival / OneBlock / KitPvP',
      color: '#a6c9ae',
      width: 740,
      height: 68
    },
    minimal: { text: 'nicholasgp', color: '#eeeeef', width: 420, height: 44, size: 22 },
    discord: { text: 'nicholasgp\nNGP Client R20', format: 'gif', width: 500, height: 64, size: 24 }
  };
  const fields = {
    text: 'svgText',
    color: 'svgColor',
    background: 'svgBackground',
    transparent: 'svgTransparent',
    width: 'svgWidth',
    height: 'svgHeight',
    size: 'svgSize',
    font: 'svgFont',
    time: 'svgTime',
    pause: 'svgPause',
    delay: 'svgDelay',
    padding: 'svgPadding',
    weight: 'svgWeight',
    spacing: 'svgSpacing',
    center: 'svgCenter',
    vCenter: 'svgVCenter',
    repeat: 'svgRepeat',
    multiline: 'svgMultiline',
    format: 'svgFormat'
  };
  const bounds = {
    width: [40, 2400],
    height: [20, 1200],
    size: [8, 160],
    time: [100, 30000],
    pause: [0, 30000],
    delay: [0, 30000],
    padding: [0, 100],
    weight: [100, 900],
    spacing: [-10, 30]
  };
  function clean(raw) {
    const d = { ...defaults };
    for (const key of Object.keys(defaults)) {
      const x = raw?.[key];
      if (bounds[key]) {
        if (x == null || String(x).trim() === '') continue;
        const n = Number(x);
        if (Number.isFinite(n))
          d[key] = Math.max(bounds[key][0], Math.min(bounds[key][1], Math.round(n)));
      } else if (typeof d[key] === 'boolean') {
        if (typeof x === 'boolean') d[key] = x;
      } else if (typeof x === 'string') {
        if (key === 'text') d[key] = x.slice(0, 3000);
        else if (['color', 'background'].includes(key)) {
          if (/^#[0-9a-f]{6}$/i.test(x)) d[key] = x;
        } else if (key === 'font') {
          if (['monospace', 'sans-serif', 'serif', 'system-ui', 'Courier New', 'Arial'].includes(x))
            d[key] = x;
        } else if (key === 'format' && ['svg', 'gif'].includes(x)) d[key] = x;
      }
    }
    return d;
  }
  function parameters(raw) {
    const d = clean(raw),
      lines = d.text
        .split(/\r?\n/)
        .filter((x) => x.trim())
        .slice(0, 16)
        .map((x) => splitGraphemes(x).slice(0, 100).join(''));
    if (!lines.length) lines.push('NGP Typing SVG');
    let sep = '|~|';
    while (lines.some((x) => x.includes(sep))) sep += '~';
    if (sep.length > 20) {
      sep = '\n';
    }
    return {
      d,
      lines,
      values: {
        lines: lines.join(sep),
        separator: sep,
        color: d.color.slice(1),
        background: d.transparent ? '00000000' : d.background.slice(1),
        width: String(d.width),
        height: String(d.height),
        size: String(d.size),
        font: d.font,
        duration: String(d.time),
        pause: String(d.pause),
        delay: String(d.delay),
        padding: String(d.padding),
        weight: String(d.weight),
        letterSpacing: String(d.spacing),
        center: String(d.center),
        vCenter: String(d.vCenter),
        repeat: String(d.repeat),
        multiline: String(d.multiline)
      }
    };
  }
  function gifError(d, n) {
    return d.width > 1200 || d.height > 300 || d.size > 120
      ? 'GIF limit: 1200 × 300, font size 120.'
      : (d.time + d.pause + d.delay) * n > 120000
        ? 'GIF animation must be 120 seconds or less.'
        : '';
  }
  const api = 'https://ngp-typing-svg.nicholasgameproductions.workers.dev';
  const $ = (id) => document.getElementById(id);
  function get() {
    return clean(
      Object.fromEntries(
        Object.entries(fields).map(([k, id]) => [
          k,
          $(id).type === 'checkbox' ? $(id).checked : $(id).value
        ])
      )
    );
  }
  function set(raw) {
    const d = clean(raw);
    for (const [key, id] of Object.entries(fields)) {
      const node = $(id);
      if (node.type === 'checkbox') node.checked = d[key];
      else node.value = d[key];
    }
    render();
  }
  let blobURL = '',
    timer,
    current = null;
  function release() {
    if (blobURL) URL.revokeObjectURL(blobURL);
    blobURL = '';
  }
  function render() {
    clearTimeout(timer);
    const { d, lines, values } = parameters(get());
    const query = new URLSearchParams(values);
    const markup = renderSVG(query);
    const err = d.format === 'gif' ? gifError(d, lines.length) : '';
    const url = api + (d.format === 'gif' ? '/typing.gif?' : '/api?') + query.toString();
    current = { d, markup, url, err };
    release();
    blobURL = URL.createObjectURL(new Blob([markup], { type: 'image/svg+xml' }));
    $('svgPreview').src = blobURL;
    $('svgStage').dataset.surface = $('svgSurface').value;
    $('svgDimensions').textContent = d.width + ' × ' + d.height;
    $('svgCount').textContent = lines.length + ' / 16 phrases · up to 100 characters per phrase';
    $('svgNote').textContent =
      d.multiline && d.height < Math.ceil(d.size * 1.3) * lines.length
        ? 'Increase canvas height to fit stacked lines.'
        : 'Local SVG preview ready.';
    $('svgFormatNote').textContent =
      err ||
      (d.format === 'gif'
        ? 'GIF uses a pixel font and sampled animation. Preview above is SVG.'
        : 'Scalable animated SVG with your selected font.');
    $('svgPublicURL').value = err ? '' : url;
    for (const id of ['copySVG', 'copyMarkdown', 'svgCopyHTML', 'svgDownload'])
      $(id).disabled = !!err;
    if (err) $('openSVG').removeAttribute('href');
    else $('openSVG').href = url;
    $('svgBackground').disabled = d.transparent;
    return current;
  }
  for (const id of Object.values(fields))
    $(id).addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(render, 140);
    });
  $('svgSurface').onchange = () => {
    $('svgStage').dataset.surface = $('svgSurface').value;
  };
  $('svgReplay').onclick = render;
  for (const b of document.querySelectorAll('[data-svg-preset]'))
    b.onclick = () => set({ ...defaults, ...presets[b.dataset.svgPreset] });
  $('svgReset').onclick = () => set(defaults);
  $('svgSave').onclick = () => {
    try {
      localStorage.setItem('ngp-svg-preset-v1', JSON.stringify(get()));
      toast('SVG preset saved on this device.');
    } catch {
      toast('Unable to save preset.');
    }
  };
  $('svgLoad').onclick = () => {
    try {
      const s = localStorage.getItem('ngp-svg-preset-v1');
      if (!s) return toast('No saved preset.');
      set(JSON.parse(s));
      toast('Preset loaded.');
    } catch {
      toast('Invalid saved preset.');
    }
  };
  const use = (fn) => () => {
    const r = render();
    if (!r.err) fn(r);
  };
  $('copySVG').onclick = use((r) => copy(r.url));
  $('copyMarkdown').onclick = use((r) => copy('![NGP Typing SVG](' + r.url + ')'));
  $('svgCopyHTML').onclick = use((r) =>
    copy(
      '<img src="' +
        r.url.replace(/&/g, '&amp;') +
        '" alt="NGP Typing SVG" width="' +
        r.d.width +
        '" height="' +
        r.d.height +
        '">'
    )
  );
  function download(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  }
  $('svgDownload').onclick = async () => {
    const r = render();
    if (r.err) return;
    if (r.d.format === 'svg') {
      download(new Blob([r.markup], { type: 'image/svg+xml' }), 'ngp-typing.svg');
      return;
    }
    const b = $('svgDownload');
    b.disabled = true;
    try {
      const response = await fetch(r.url, { signal: AbortSignal.timeout(20000) });
      if (!response.ok || !response.headers.get('content-type')?.includes('image/gif'))
        throw Error('GIF service unavailable');
      download(await response.blob(), 'ngp-typing.gif');
      toast('GIF ready.');
    } catch {
      toast('GIF download failed. Try opening the image URL.');
    } finally {
      b.disabled = !!current?.err;
    }
  };
  $('svgShareEditor').onclick = () => {
    const url = new URL('/tools/', location.origin);
    url.searchParams.set('tool', 'typing');
    url.searchParams.set('svg', JSON.stringify(get()));
    copy(url.href);
  };
  let lastLink = '';
  function loadLink() {
    const q = new URLSearchParams(location.search);
    if (document.body.dataset.page !== 'tools' || q.get('tool') !== 'typing') {
      lastLink = '';
      return;
    }
    if (lastLink === location.search) return;
    lastLink = location.search;
    document.querySelector('[data-tool="typing"]').click();
    const raw = q.get('svg');
    if (raw && raw.length <= 8000)
      try {
        set(JSON.parse(raw));
      } catch {
        toast('Invalid SVG settings link.');
      }
  }
  render();
  loadLink();
  window.addEventListener('ngp:route', loadLink);
  window.addEventListener('pagehide', (e) => {
    if (!e.persisted) release();
  });
})();
