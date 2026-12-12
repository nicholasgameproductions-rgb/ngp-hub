(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const read = (k, d) => {
    try {
      return JSON.parse(localStorage.getItem(k)) ?? d;
    } catch {
      return d;
    }
  };
  const write = (k, v) => {
    try {
      localStorage.setItem(k, JSON.stringify(v));
      return true;
    } catch {
      return false;
    }
  };
  function live() {
    const a = $('heroState').textContent,
      b = $('heroCount').textContent;
    $('homeLiveDot').className = $('heroDot').className;
    $('homeLiveText').textContent = a + (b ? ' · ' + b + ' players' : '');
  }
  live();
  const obs = new MutationObserver(live);
  for (const id of ['heroDot', 'heroState', 'heroCount'])
    obs.observe($(id), { attributes: true, childList: true, subtree: true, characterData: true });
  $('homeVote').onclick = () =>
    window.open('https://topeaglerservers.com/vote/2fd704c0', '_blank', 'noopener');
  $('copyServerReport').onclick = () =>
    copy(
      [
        'NicholasSMP',
        'Address: ' + $('serverAddress').textContent,
        'Status: ' + $('heroState').textContent,
        'Players: ' + $('players').textContent,
        'Ping: ' + $('ping').textContent,
        'Version: ' + $('version').textContent,
        $('statusNote').textContent
      ].join('\n')
    );
  function coords(x, z, dim) {
    if (
      !Number.isFinite(x) ||
      !Number.isFinite(z) ||
      Math.abs(x) > 30000000 ||
      Math.abs(z) > 30000000
    )
      throw Error('Enter coordinates within ±30,000,000.');
    const factor = dim === 'nether' ? 8 : 1 / 8;
    const chunkX = Math.floor(x / 16),
      chunkZ = Math.floor(z / 16);
    const fmt = (n) => String(Number(n.toFixed(3)));
    return (
      'Destination: X ' +
      fmt(x * factor) +
      ' / Z ' +
      fmt(z * factor) +
      '\nSource chunk: ' +
      chunkX +
      ', ' +
      chunkZ +
      '\nBlock in chunk: ' +
      (Math.floor(x) - chunkX * 16) +
      ', ' +
      (Math.floor(z) - chunkZ * 16) +
      '\nChunk starts: ' +
      chunkX * 16 +
      ', ' +
      chunkZ * 16
    );
  }
  function drawCoords() {
    try {
      const x = $('coordX').value,
        z = $('coordZ').value;
      if (!x.trim() || !z.trim()) throw Error('Enter X and Z.');
      $('coordResult').textContent = coords(Number(x), Number(z), $('coordDim').value);
    } catch (e) {
      $('coordResult').textContent = e.message;
    }
  }
  for (const id of ['coordX', 'coordZ', 'coordDim']) $(id).oninput = drawCoords;
  drawCoords();
  $('coordCopy').onclick = () => copy($('coordResult').textContent);
  const definitions = {
    give: ['Item ID, amount, data', 'minecraft:diamond 1 0'],
    tp: ['X Y Z (absolute or relative)', '0 64 0'],
    effect: ['Effect ID, seconds, amplifier', 'minecraft:speed 60 1'],
    gamemode: ['Mode (survival, creative, adventure, spectator)', 'survival']
  };
  function command(kind, target, args) {
    if (!/^(?:@[apre](?:\[[a-zA-Z0-9_=,!.-]+\])?|[a-zA-Z0-9_]{1,16})$/.test(target))
      throw Error('Invalid 1.12.2 player or selector.');
    const a = args.trim().split(/\s+/);
    const id = /^(?:[a-z0-9_]+:)?[a-z0-9_]+$/;
    const int = (v, min, max) => /^\d+$/.test(v || '') && Number(v) >= min && Number(v) <= max;
    if (
      kind === 'give' &&
      a.length === 3 &&
      id.test(a[0]) &&
      int(a[1], 1, 64) &&
      int(a[2], 0, 32767)
    )
      return '/give ' + target + ' ' + a.join(' ');
    if (
      kind === 'tp' &&
      a.length === 3 &&
      a.every((x) => /^(?:~-?(?:\d+(?:\.\d+)?|\.\d+)?|-?(?:\d+(?:\.\d+)?|\.\d+))$/.test(x))
    )
      return '/tp ' + target + ' ' + a.join(' ');
    if (
      kind === 'effect' &&
      a.length === 3 &&
      id.test(a[0]) &&
      int(a[1], 0, 1000000) &&
      int(a[2], 0, 255)
    )
      return '/effect ' + target + ' ' + a.join(' ');
    if (
      kind === 'gamemode' &&
      a.length === 1 &&
      ['survival', 'creative', 'adventure', 'spectator', '0', '1', '2', '3'].includes(a[0])
    )
      return '/gamemode ' + a[0] + ' ' + target;
    throw Error('Check the arguments for this command.');
  }
  function drawCommand() {
    try {
      $('cmdOutput').value = command(
        $('cmdKind').value,
        $('cmdTarget').value.trim(),
        $('cmdArgs').value
      );
      $('cmdNote').textContent = '';
    } catch (e) {
      $('cmdOutput').value = '';
      $('cmdNote').textContent = e.message;
    }
  }
  $('cmdKind').onchange = () => {
    const d = definitions[$('cmdKind').value];
    $('cmdArgsLabel').textContent = d[0];
    $('cmdArgs').value = d[1];
    drawCommand();
  };
  $('cmdTarget').oninput = $('cmdArgs').oninput = drawCommand;
  drawCommand();
  const colors = [
    '#000000',
    '#0000aa',
    '#00aa00',
    '#00aaaa',
    '#aa0000',
    '#aa00aa',
    '#ffaa00',
    '#aaaaaa',
    '#555555',
    '#5555ff',
    '#55ff55',
    '#55ffff',
    '#ff5555',
    '#ff55ff',
    '#ffff55',
    '#ffffff'
  ];
  function motdText() {
    return [$('motdOne').value, $('motdTwo').value].join('\n').replace(/&([0-9a-fk-or])/gi, '§$1');
  }
  function properties(s) {
    return (
      'motd=' +
      Array.from(s)
        .map((ch) => {
          if (ch === '\n') return '\\n';
          if (ch === '\\') return '\\\\';
          if (ch === ' ' || ch === '=' || ch === ':' || ch === '#' || ch === '!') return '\\' + ch;
          if (ch.charCodeAt(0) > 127)
            return ch
              .split('')
              .map((c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'))
              .join('');
          return ch;
        })
        .join('')
    );
  }
  function motd() {
    const raw = motdText(),
      out = $('motdPreview');
    out.replaceChildren();
    let color = '#aaa',
      bold = false,
      italic = false,
      under = false,
      strike = false;
    for (const p of raw.split(/(§[0-9a-fk-or])/gi)) {
      if (/^§[0-9a-fk-or]$/i.test(p)) {
        const c = p[1].toLowerCase(),
          i = '0123456789abcdef'.indexOf(c);
        if (i >= 0 || c === 'r') {
          color = i >= 0 ? colors[i] : '#aaa';
          bold = italic = under = strike = false;
        } else if (c === 'l') bold = true;
        else if (c === 'o') italic = true;
        else if (c === 'n') under = true;
        else if (c === 'm') strike = true;
        continue;
      }
      const n = document.createElement('span');
      n.textContent = p;
      n.style.color = color;
      n.style.fontWeight = bold ? 'bold' : 'normal';
      n.style.fontStyle = italic ? 'italic' : 'normal';
      n.style.textDecoration =
        [under ? 'underline' : '', strike ? 'line-through' : ''].filter(Boolean).join(' ') ||
        'none';
      out.append(n);
    }
    $('motdOutput').value = properties(raw);
  }
  $('motdOne').oninput = $('motdTwo').oninput = motd;
  motd();
  $('motdRaw').onclick = () => copy(motdText());
  let activeWorker = null,
    timeout = 0;
  $('regexRun').onclick = () => {
    if (activeWorker) {
      activeWorker.terminate();
      clearTimeout(timeout);
    }
    const out = $('regexOutput');
    out.textContent = 'Testing…';
    const code =
      "onmessage=e=>{try{const {p,f,s}=e.data,r=new RegExp(p,f.includes('g')?f:f+'g'),matches=[];for(const m of s.matchAll(r)){matches.push(m.index+': '+JSON.stringify(m[0]));if(matches.length>=100)break}postMessage({text:matches.length?matches.join('\\n')+(matches.length===100?'\\n(limit 100)':''):'No matches.'})}catch(e){postMessage({text:e.message})}}";
    let url;
    try {
      url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
      const w = new Worker(url);
      activeWorker = w;
      const finish = (s) => {
        if (activeWorker !== w) return;
        clearTimeout(timeout);
        w.terminate();
        activeWorker = null;
        out.textContent = s;
      };
      w.onmessage = (e) => finish(String(e.data.text));
      w.onerror = () => finish('Regex worker failed.');
      timeout = setTimeout(() => finish('Pattern timed out. Try a simpler regex.'), 700);
      w.postMessage({
        p: $('regexPattern').value.slice(0, 250),
        f: $('regexFlags').value.slice(0, 7),
        s: $('regexText').value.slice(0, 10000)
      });
    } catch {
      out.textContent = 'Regex worker unavailable.';
    } finally {
      if (url) URL.revokeObjectURL(url);
    }
  };
})();
