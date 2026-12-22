'use strict';
const $ = (id) => document.getElementById(id),
  owner = 'nicholasgameproductions-rgb',
  gh = 'https://github.com/' + owner + '/',
  typing = 'https://nicholasgp.lol/typingsvg';
// Keep the actual project links in HTML; filtering shouldn't nuke the damn directory.
const projects = Array.from(document.querySelectorAll('#projectList > [data-project-category]'), card => ({
  card,
  name: card.querySelector('h3').textContent,
  tag: card.dataset.projectCategory,
  desc: card.querySelector('p').textContent,
  links: Array.from(card.querySelectorAll('.actions a'), a => [a.textContent, a.getAttribute('href')])
}));
function read(key, def) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? def;
  } catch {
    return def;
  }
}
function store(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {}
}
const savedProjects = read('ngp-favorites', []);
let favorites = new Set(Array.isArray(savedProjects) ? savedProjects : []),
  filter = 'All';
// Only appearance crosses subdomains. Never put account tokens in this cookie.
function sharedTheme() {
  if (location.hostname !== 'nicholasgp.lol' && !location.hostname.endsWith('.nicholasgp.lol')) return '';
  return document.cookie.match(/(?:^|;\s*)ngp_appearance=(light|dark)(?:;|$)/)?.[1] || '';
}
let theme = sharedTheme() || read('ngp-theme', 'dark');
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  const shared = sharedTheme();
  if (!shared || shared === theme) return;
  theme = shared;
  document.documentElement.dataset.theme = theme;
  store('ngp-theme', theme);
});
document.documentElement.dataset.theme = theme === 'light' ? 'light' : 'dark';
$('theme').onclick = () => {
  theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = theme;
  store('ngp-theme', theme);
  if (location.protocol === 'https:' && (location.hostname === 'nicholasgp.lol' || location.hostname.endsWith('.nicholasgp.lol')))
    document.cookie = 'ngp_appearance=' + theme + '; Domain=nicholasgp.lol; Path=/; Max-Age=31536000; Secure; SameSite=Lax';
};
let toastTimer;
function toast(t) {
  $('toast').textContent = t;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($('toast').hidden = true), 2200);
}
async function copy(t) {
  if (!t) {
    toast('Nothing to copy yet.');
    return;
  }
  try {
    await navigator.clipboard.writeText(t);
    toast('Copied.');
  } catch {
    const el = document.createElement('textarea');
    el.value = t;
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.append(el);
    el.select();
    try {
      if (!document.execCommand('copy')) throw Error();
      toast('Copied.');
    } catch {
      toast('Copy unavailable — select the text manually.');
    } finally {
      el.remove();
    }
  }
}
function el(tag, cls, txt) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt !== undefined) e.textContent = txt;
  return e;
}
function link(label, url, cls = 'btn') {
  const a = el('a', cls, label);
  a.href =
    url.startsWith('#') &&
    ['home', 'play', 'projects', 'server', 'music', 'tools', 'workspace', 'updates'].includes(
      url.slice(1)
    )
      ? url === '#home'
        ? '/'
        : '/' + url.slice(1) + '/'
      : url;
  if (url.startsWith('https://')) {
    a.target = '_blank';
    a.rel = 'noopener';
  }
  return a;
}
function lineIcon(pathData, size = 14) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', size);
  svg.setAttribute('height', size);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', pathData);
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '1.8');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');
  svg.append(path);
  return svg;
}
function projectMatches(project, category, query, saved) {
  return (category === 'All' || (category === 'Saved' && saved.has(project.name)) || category === project.tag)
    && [project.name, project.desc, project.tag, project.commit].join(' ').toLowerCase().includes(query);
}
function renderProjects() {
  const q = $('search').value.trim().toLowerCase();
  let count = 0;
  for (const p of projects) {
    p.card.hidden = !projectMatches(p, filter, q, favorites);
    const saved = favorites.has(p.name);
    p.star.setAttribute('aria-pressed', String(saved));
    p.star.setAttribute('aria-label', (saved ? 'Remove saved ' : 'Save ') + p.name);
    if (!p.card.hidden) count++;
  }
  $('projectCount').textContent = count + ' / ' + projects.length + ' projects';
  $('noProjects').hidden = count > 0;
}
for (const p of projects) {
  const top = el('div', 'projecttop');
  const star = el('button', 'star');
  star.type = 'button';
  star.append(lineIcon('m12 3 2.8 5.7 6.3.9-4.5 4.4 1.1 6.2-5.7-3-5.7 3 1.1-6.2L3 9.6l6.2-.9L12 3Z', 17));
  p.star = star;
  star.onclick = () => {
    favorites.has(p.name) ? favorites.delete(p.name) : favorites.add(p.name);
    store('ngp-favorites', [...favorites]);
    renderProjects();
    if (p.card.hidden) $('search').focus();
  };
  top.append(star);
  p.card.prepend(top);
  for (const anchor of p.card.querySelectorAll('.actions a'))
    if (anchor.getAttribute('href').startsWith('https://'))
      anchor.append(lineIcon('M7 17 17 7M7 7h10v10'));
}
for (const f of ['All', 'Gaming', 'Tools', 'Web', 'Saved']) {
  const b = el('button', 'tab', f);
  b.setAttribute('aria-pressed', String(f === filter));
  b.onclick = () => {
    filter = f;
    for (const t of $('filters').children) t.setAttribute('aria-pressed', String(t === b));
    renderProjects();
  };
  $('filters').append(b);
}
$('search').oninput = renderProjects;
renderProjects();
$('copyAddress').onclick = () => copy($('serverAddress').textContent);
document
  .querySelectorAll('[data-copy]')
  .forEach((b) => (b.onclick = () => copy($(b.dataset.copy).value)));
async function getJSON(url, timeout = 8000) {
  const controller = new AbortController(),
    timer = setTimeout(() => controller.abort(), timeout);
  try {
    const r = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' }
    });
    if (!r.ok) throw Error('HTTP ' + r.status);
    return await r.json();
  } finally {
    clearTimeout(timer);
  }
}
const local = location.protocol === 'file:';
async function api(path, external) {
  if (!local) {
    try {
      return await getJSON(path);
    } catch {}
  }
  return getJSON(external);
}
function setStatusText(id, value) {
  const node = $(id);
  if (node.textContent === value) return;
  node.textContent = value;
  node.classList.remove('status-pop');
  void node.offsetWidth;
  node.classList.add('status-pop');
}
function setState(text, cls = '') {
  const s = $('serverState');
  s.className = 'status ' + cls;
  s.lastElementChild.textContent = text;
  setStatusText('heroState', text);
  $('heroDot').className = 'dot ' + cls;
  if (text !== 'Online' && text !== 'Checking…') setStatusText('heroCount', '');
}
function parseMOTD(packet, latency, now = Date.now()) {
  const d = packet?.data;
  const number = (x) =>
    typeof x === 'number' && Number.isFinite(x) && x >= 0
      ? x
      : typeof x === 'string' && /^\d+$/.test(x)
        ? Number(x)
        : null;
  if (!d || typeof d !== 'object') throw Error('Not a MOTD response');
  const count = number(d.online ?? d.players?.online),
    max = number(d.max ?? d.players?.max);
  if (count === null || max === null || max <= 0) throw Error('Missing player count');
  return {
    success: true,
    direct: true,
    source: 'Direct Eaglercraft MOTD',
    timestamp: new Date(now).toISOString(),
    server: {
      online: true,
      players: { online: count, max },
      ping: { time: Math.max(0, Math.round(latency)) },
      version:
        typeof d.version === 'string' && /^\d+\.\d+(?:\.\d+)?$/.test(d.version) ? d.version : null
    }
  };
}
function directStatus() {
  return new Promise((resolve, reject) => {
    let ws,
      done = false,
      sent = 0;
    const timer = setTimeout(() => finish(null, Error('Direct query timed out')), 4000);
    function finish(data, err) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try {
        ws?.close();
      } catch {}
      if (err) reject(err);
      else resolve(data);
    }
    try {
      ws = new WebSocket('wss://play.nicholasgp.lol/');
      ws.onopen = () => {
        sent = performance.now();
        try {
          ws.send('Accept: MOTD');
        } catch (e) {
          finish(null, e);
        }
      };
      ws.onmessage = (e) => {
        if (typeof e.data !== 'string') return;
        try {
          finish(parseMOTD(JSON.parse(e.data), performance.now() - sent));
        } catch {}
      };
      ws.onerror = () => finish(null, Error('Direct query unavailable'));
      ws.onclose = () => finish(null, Error('Direct query closed'));
    } catch (e) {
      finish(null, e);
    }
  });
}

function normalizeBrowserStatus(d) {
  const s = d?.server;
  if (d?.success === false || !s || typeof s.online !== 'boolean') throw Error('Invalid status');
  const num = (x) =>
    x === null || x === undefined || x === ''
      ? null
      : Number.isFinite(Number(x))
        ? Number(x)
        : null;
  const stamp = s.lastChecked ?? d.timestamp;
  const time = new Date(stamp ?? '').getTime();
  return {
    ...d,
    success: true,
    timestamp: stamp,
    stale: d.stale === true || (Number.isFinite(time) && Date.now() - time > 180000),
    source: d.source || 'TopEaglerServers',
    server: {
      ...s,
      players: { online: num(s.players?.online), max: num(s.players?.max) },
      ping: { time: num(typeof s.ping === 'object' ? s.ping?.time : s.ping) }
    }
  };
}
const STATUS_INTERVAL = 60000;
let nextStatusAt = 0;
async function fetchServerStatus() {
  const old = read('ngp-last-good-status', null);
  const stamp = new Date(old?.timestamp ?? '').getTime();
  if (
    old?.server &&
    Number.isFinite(stamp) &&
    Date.now() - stamp < STATUS_INTERVAL &&
    Date.now() >= stamp
  )
    return old;
  const direct = await directStatus().catch(() => null);
  if (direct) return direct;
  // One Worker cache beats 50 browser tabs beating the shit out of the status API.
  if (
    location.protocol !== 'file:' &&
    Date.now() >= Number(read('ngp-status-worker-retry', 0) || 0)
  ) {
    try {
      const result = await getJSON('/api/status', 15000);
      const seconds = Number(result.retryAfterSeconds);
      const delay = Number.isFinite(seconds) && seconds > 0 ? Math.max(60, seconds) * 1000 : 120000;
      store('ngp-status-worker-retry', Date.now() + delay);
      if (result.success && result.server) {
        const data = normalizeBrowserStatus(result);
        if (!data.stale) return data;
        // Prefer the latest cached result.
        const remoteTime = new Date(data.timestamp ?? '').getTime();
        if (!old?.server || !Number.isFinite(stamp) || remoteTime >= stamp) return data;
      }
    } catch {
      store('ngp-status-worker-retry', Date.now() + 120000);
    }
  }
  if (old?.server && typeof old.server.online === 'boolean') return { ...old, stale: true };
  throw Error('No valid public status response');
}
let statusBusy = false;
async function loadStatus() {
  if (statusBusy || Date.now() < nextStatusAt) return;
  nextStatusAt = Date.now() + STATUS_INTERVAL;
  statusBusy = true;
  $('refreshStatus').disabled = true;
  if (!$('heroDot').classList.contains('online') && !$('heroDot').classList.contains('offline'))
    setState('Checking…');
  $('stripUpdated').textContent = 'Refreshing…';
  try {
    const data = await fetchServerStatus();
    const s = data.server;
    setState(s.online ? 'Online' : 'Offline', s.online ? 'online' : 'offline');
    $('players').textContent =
      Number.isFinite(s.players?.online) && Number.isFinite(s.players?.max)
        ? s.players.online + '/' + s.players.max
        : '—';
    $('ping').textContent = Number.isFinite(s.ping?.time) ? s.ping.time + ' ms' : '—';
    $('version').textContent = typeof s.version === 'string' ? s.version : '—';
    const date = new Date(data.timestamp || s.lastChecked || '');
    $('stripUpdated').textContent = data.stale
      ? 'Last known result'
      : isNaN(date.getTime())
        ? 'Checked just now'
        : 'Updated ' + date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    if (!data.stale) {
      recordStatus(s, date);
      store('ngp-last-good-status', data);
    } else {
      document.querySelector('.capacity').hidden = true;
      setState('Last known: ' + (s.online ? 'Online' : 'Offline'));
      setStatusText('heroCount', '');
    }
    $('statusNote').textContent =
      (data.stale
        ? 'Last known data — live check failed'
        : data.direct
          ? 'Direct server query · browser RTT'
          : 'Source: TopEaglerServers') +
      ' · ' +
      (isNaN(date.getTime()) ? 'Timestamp unavailable' : date.toLocaleString()) +
      (data.source ? ' · ' + data.source : '');
  } catch {
    $('players').textContent = $('ping').textContent = $('version').textContent = '—';
    setState('Unavailable');
    $('stripUpdated').textContent = 'Check failed';
    document.querySelector('.capacity').hidden = true;
    $('statusNote').textContent =
      'Status temporarily unavailable. Automatic checks will retry. You can still connect using the address above.';
  } finally {
    statusBusy = false;
    $('refreshStatus').disabled = false;
  }
}
$('refreshStatus').onclick = () => {
  if (Date.now() < nextStatusAt) {
    toast('Next check in ' + Math.ceil((nextStatusAt - Date.now()) / 1000) + 's.');
    return;
  }
  loadStatus();
};
setInterval(() => {
  if (!document.hidden) loadStatus();
}, STATUS_INTERVAL);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) loadStatus();
});
let projectRefreshAt = 0;
async function loadProjectCommits() {
  if (Date.now() < projectRefreshAt) return;
  projectRefreshAt = Date.now() + 180000;
  const rows = projects.map(project => {
    const source = project.links.find(([, href]) => href.startsWith(gh));
    const repo = source ? source[1].slice(gh.length).split('/')[0] : project.card.dataset.repository;
    if (!repo) return null;
    if (!project.commitNode) {
      project.commitNode = el('p', 'project-commit');
      project.card.querySelector('.actions').before(project.commitNode);
    }
    const node = project.commitNode;
    if (!project.commit) node.textContent = 'Loading latest commit…';
    return { project, repo, node };
  }).filter(Boolean);
  let data;
  try { data = await getJSON('/api/repos'); } catch {}
  await Promise.all(rows.map(async ({ project, repo, node }) => {
    const entry = Array.isArray(data) && data.find(r => r.name === repo && !r.private);
    let subject = entry?.latest_commit;
    let sha = entry?.commit_sha;
    if (!subject || !sha) {
      try {
        const [head] = await getJSON('https://api.github.com/repos/' + owner + '/' +
          encodeURIComponent(repo) + '/commits?per_page=1');
        subject = head.commit.message.trim().split(/\r?\n/, 1)[0];
        sha = head.sha;
      } catch {}
    }
    if (!subject || !/^[a-f0-9]{40}$/i.test(sha)) {
      if (!project.commit) node.hidden = true;
      else node.title = 'Last known commit · refresh failed';
      return;
    }
    project.commit = subject;
    const anchor = link(subject, gh + repo + '/commit/' + sha, '');
    anchor.title = repo + ' · ' + sha.slice(0, 7);
    anchor.style.overflowWrap = 'anywhere';
    node.removeAttribute('title');
    node.hidden = false;
    node.replaceChildren('Latest commit · ', anchor);
  }));
  if ($('search').value) renderProjects();
}
let updateBusy = false,
  updatesAt = 0;
async function loadUpdates(force = false) {
  if (updateBusy) return;
  updateBusy = true;
  $('refreshUpdates').disabled = true;
  $('updateList').replaceChildren(el('p', 'notice', 'Loading public repositories…'));
  try {
    const data = await api(
      '/api/repos' + (force ? '?refresh=1' : ''),
      'https://api.github.com/users/' + owner + '/repos?sort=pushed&direction=desc&per_page=30' +
        (force ? '&refresh=1' : '')
    );
    if (!Array.isArray(data)) throw Error('Invalid response');
    const allowed = new Set([
      'ngpmath',
      'ngp-connect',
      'ngpclientfr',
      'nicholasSMPstatus',
      'ngp-typing-svg',
      'ngp-ai',
      'eaglerhtml',
      'eaglerubg',
      'ngp-hub'
    ]);
    updatesAt = Date.now();
    const items = data.filter((r) => allowed.has(r.name) && !r.private && r.pushed_at).slice(0, 6);
    await Promise.all(
      items.map(async (r) => {
        const cacheKey = 'ngp-latest-commit:' + r.name + ':' + r.pushed_at;
        if (r.latest_commit) {
          store(cacheKey, r.latest_commit);
          return;
        }
        const cached = read(cacheKey, '');
        if (typeof cached === 'string' && cached) {
          r.latest_commit = cached;
          return;
        }
        try {
          const commits = await getJSON(
            'https://api.github.com/repos/' + owner + '/' +
              encodeURIComponent(r.name) + '/commits?per_page=1'
          );
          const message = Array.isArray(commits) ? commits[0]?.commit?.message : '';
          if (typeof message === 'string' && message.trim()) {
            r.latest_commit = message.split(/\r?\n/, 1)[0].trim().slice(0, 200);
            store(cacheKey, r.latest_commit);
          }
        } catch {}
      })
    );
    $('updateList').replaceChildren();
    if (!items.length)
      $('updateList').append(el('p', 'notice', 'No matching public project activity.'));
    for (const r of items) {
      const row = el('div', 'update'),
        l = el('div'),
        a = link(r.name, gh + encodeURIComponent(r.name), 'link');
      l.append(a, el('small', '', r.description || 'Repository updated'));
      if (r.latest_commit)
        l.append(el('small', 'update-commit', 'Latest commit: ' + r.latest_commit));
      const t = el(
        'time',
        '',
        new Date(r.pushed_at).toLocaleDateString(undefined, {
          month: 'short',
          day: 'numeric',
          year: 'numeric'
        })
      );
      row.append(l, t);
      $('updateList').append(row);
    }
  } catch {
    $('updateList').replaceChildren(
      el(
        'p',
        'notice',
        'GitHub activity is unavailable right now. Try again or open the repositories directly.'
      )
    );
  } finally {
    updateBusy = false;
    $('refreshUpdates').disabled = false;
  }
}
$('refreshUpdates').onclick = () => loadUpdates(true);
const toolTabs = Array.from(document.querySelectorAll('[data-tool]'));
function syncToolTabs(selected) {
  const visible = toolTabs.filter(tab => !tab.hidden);
  const focusable = visible.includes(selected) ? selected : visible[0];
  for (const tab of toolTabs) tab.tabIndex = tab === focusable ? 0 : -1;
}
function activateTool(button) {
  for (const tab of toolTabs) tab.setAttribute('aria-selected', String(tab === button));
  for (const panel of document.querySelectorAll('[data-pane]'))
    panel.hidden = panel.dataset.pane !== button.dataset.tool;
  syncToolTabs(button);
}
for (const button of toolTabs) {
  button.addEventListener('click', () => {
    activateTool(button);
    if (document.body.dataset.page !== 'tools') return;
    const url = new URL(location.href);
    if (url.searchParams.get('tool') === button.dataset.tool) return;
    url.searchParams.set('tool', button.dataset.tool);
    if (button.dataset.tool !== 'typing') url.searchParams.delete('svg');
    window.history.replaceState(window.history.state, '', url);
  });
  button.addEventListener('keydown', event => {
    const visible = toolTabs.filter(tab => !tab.hidden);
    const index = visible.indexOf(button);
    if (index < 0) return;
    let next;
    if (event.key === 'Home') next = visible[0];
    else if (event.key === 'End') next = visible.at(-1);
    else if (['ArrowDown','ArrowRight'].includes(event.key)) next = visible[(index + 1) % visible.length];
    else if (['ArrowUp','ArrowLeft'].includes(event.key)) next = visible[(index - 1 + visible.length) % visible.length];
    if (!next) return;
    event.preventDefault();
    next.focus();
    next.click();
  });
}
window.addEventListener('ngp:tool-filter', () => syncToolTabs(toolTabs.find(tab => tab.getAttribute('aria-selected') === 'true')));
function json(min, validate) {
  try {
    const obj = JSON.parse($('jsonInput').value);
    $('jsonOutput').value = JSON.stringify(obj, null, min ? 0 : 2);
    $('jsonNote').textContent = validate ? 'Valid JSON.' : 'Done.';
  } catch (e) {
    $('jsonOutput').value = '';
    $('jsonNote').textContent = 'Invalid JSON: ' + e.message;
  }
}
$('formatJSON').onclick = () => json(false, false);
$('minifyJSON').onclick = () => json(true, false);
$('validateJSON').onclick = () => json(false, true);
$('convert').onclick = () => {
  try {
    const s = $('encodeInput').value,
      encode = $('encodeMode').value === 'encode';
    let out;
    if ($('encodeType').value === 'url')
      out = encode ? encodeURIComponent(s) : decodeURIComponent(s);
    else if (encode) {
      let binary = '';
      for (const b of new TextEncoder().encode(s)) binary += String.fromCharCode(b);
      out = btoa(binary);
    } else
      out = new TextDecoder('utf-8', { fatal: true }).decode(
        Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
      );
    $('encodeOutput').value = out;
    $('encodeNote').textContent = 'Done.';
  } catch (e) {
    $('encodeOutput').value = '';
    $('encodeNote').textContent = 'Conversion failed: ' + e.message;
  }
};
$('hashBtn').onclick = async () => {
  try {
    if (!globalThis.crypto?.subtle) throw Error('Requires HTTPS or localhost.');
    const f = $('hashFile').files[0];
    if (f && f.size > 50 * 1024 * 1024) throw Error('File exceeds 50 MB.');
    const buf = f ? await f.arrayBuffer() : new TextEncoder().encode($('hashInput').value);
    const h = await crypto.subtle.digest('SHA-256', buf);
    $('hashOutput').value = Array.from(new Uint8Array(h), (b) =>
      b.toString(16).padStart(2, '0')
    ).join('');
    $('hashNote').textContent = f ? 'Hashed ' + f.name : 'Done.';
  } catch (e) {
    $('hashOutput').value = '';
    $('hashNote').textContent = e.message;
  }
};

/* Status history and navigation */
let history = read('ngp-status-history', []);
if (!Array.isArray(history)) history = [];
function drawHistory() {
  window.dispatchEvent(new Event('ngp:status-history'));
  const root = $('statusHistory');
  root.replaceChildren();
  if (!history.length) {
    root.append(el('p', 'fine', 'No recorded checks yet.'));
    return;
  }
  for (const item of history.slice(0, 6)) {
    if (!item || !Number.isFinite(item.time)) continue;
    const row = el('div', 'history-row');
    row.append(
      el(
        'time',
        '',
        new Date(item.time).toLocaleString(undefined, {
          month: 'short',
          day: 'numeric',
          hour: 'numeric',
          minute: '2-digit'
        })
      ),
      el('span', item.online ? 'online' : 'offline', item.online ? 'Online' : 'Offline'),
      el('span', '', Number.isFinite(item.players) ? item.players + ' players' : '—')
    );
    root.append(row);
  }
}
function recordStatus(s, date) {
  const n = s.players?.online,
    max = s.players?.max;
  const bar = document.querySelector('.capacity');
  const valid = s.online && Number.isFinite(n) && Number.isFinite(max) && max > 0 && n >= 0;
  bar.hidden = !valid;
  if (!valid) setStatusText('heroCount', '');
  if (valid) {
    const pct = Math.max(0, Math.min(100, Math.round((n / max) * 100)));
    $('capacityBar').style.width = pct + '%';
    bar.setAttribute('aria-valuenow', pct);
    bar.setAttribute('aria-valuetext', n + ' of ' + max + ' players');
    setStatusText('heroCount', n + '/' + max);
  }
  if (Number.isFinite(date.getTime()) && !history.some((x) => x?.time === date.getTime())) {
    history.unshift({
      time: date.getTime(),
      online: s.online,
      players: Number.isFinite(n) ? n : null
    });
    history = history.slice(0, 30);
    store('ngp-status-history', history);
    drawHistory();
  }
}
$('clearHistory').onclick = () => {
  history = [];
  store('ngp-status-history', history);
  drawHistory();
};
drawHistory();
loadStatus();
const scratch = $('scratchpad');
scratch.value = String(read('ngp-notes', '') || '').slice(0, 100000);
function noteCount() {
  $('noteCount').textContent =
    scratch.value.length.toLocaleString() + ' characters · stored locally, not synced.';
}
noteCount();
scratch.addEventListener('input', () => {
  try {
    localStorage.setItem('ngp-notes', JSON.stringify(scratch.value));
    $('noteState').textContent = 'Saved locally';
  } catch {
    $('noteState').textContent = 'Storage unavailable — download a copy';
  }
  noteCount();
});
$('copyNotes').onclick = () => copy(scratch.value);
$('clearNotes').onclick = () => {
  if (scratch.value && !confirm('Clear your saved notes?')) return;
  scratch.value = '';
  scratch.dispatchEvent(new Event('input'));
};
$('downloadNotes').onclick = () => {
  const url = URL.createObjectURL(new Blob([scratch.value], { type: 'text/plain;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'ngp-notes.txt';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
function convertTimestamp() {
  const raw = $('timestamp').value.trim(),
    n = Number(raw),
    ms = $('timestampUnit').value === 's' ? n * 1000 : n;
  const d = new Date(ms);
  $('timeOutput').value =
    raw && Number.isFinite(n) && !isNaN(d.getTime())
      ? 'UTC: ' +
        d.toISOString() +
        '\nLocal: ' +
        d.toLocaleString() +
        '\nUnix seconds: ' +
        Math.floor(ms / 1000) +
        '\nMilliseconds: ' +
        ms
      : 'Enter a valid timestamp.';
}
$('convertTime').onclick = convertTimestamp;
$('nowTime').onclick = () => {
  $('timestamp').value = String(
    $('timestampUnit').value === 's' ? Math.floor(Date.now() / 1000) : Date.now()
  );
  convertTimestamp();
};
$('generateUUID').onclick = () => {
  try {
    const count = Math.min(100, Math.max(1, Math.trunc(Number($('uuidCount').value) || 1)));
    $('uuidCount').value = count;
    $('uuidOutput').value = Array.from({ length: count }, () => crypto.randomUUID()).join('\n');
  } catch {
    $('uuidOutput').value = 'UUID generation requires a secure browser context.';
  }
};
function luminance(hex) {
  const rgb = hex
    .slice(1)
    .match(/../g)
    .map((x) => parseInt(x, 16) / 255)
    .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
}
function contrast() {
  const a = $('textColor').value,
    b = $('bgColor').value,
    L = luminance(a),
    M = luminance(b),
    r = (Math.max(L, M) + 0.05) / (Math.min(L, M) + 0.05);
  $('contrastSample').style.color = a;
  $('contrastSample').style.background = b;
  $('contrastResult').textContent =
    r.toFixed(2) +
    ':1 · AA normal: ' +
    (r >= 4.5 ? 'Pass' : 'Fail') +
    ' · AA large: ' +
    (r >= 3 ? 'Pass' : 'Fail') +
    ' · AAA normal: ' +
    (r >= 7 ? 'Pass' : 'Fail');
}
$('textColor').oninput = contrast;
$('bgColor').oninput = contrast;
$('swapColors').onclick = () => {
  const a = $('textColor').value;
  $('textColor').value = $('bgColor').value;
  $('bgColor').value = a;
  contrast();
};
contrast();
const command = $('commandMenu'),
  input = $('commandInput');
const items = [
  ['Home', 'Page', '#home'],
  ['Profiles', 'Create or find a profile', '/profiles/'],
  ['Play NGP Client', 'Launcher', '#play'],
  ['Projects', 'Page', '#projects'],
  ['NicholasSMP', 'Live status', '#server'],
  ['Music', 'Music player', '#music'],
  ['Developer tools', 'Page', '#tools'],
  ['Workspace', 'Local notes', '#workspace'],
  ['Repository updates', 'Page', '#updates'],
  ...Array.from(document.querySelectorAll('[data-tool]'), (b) => [
    b.textContent,
    'Utility',
    '#tools',
    b.dataset.tool
  ]),
  ...projects.flatMap((p) => p.links.map(([name, url]) => [p.name + ' · ' + name, 'Project', url]))
];
const commandTabs = [...command.querySelectorAll('[data-scope]')];
let commandScope = 'all';
function normalizeCommand(text) {
  return text.normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}
function commandMatches(query) {
  const q = normalizeCommand(query), words = q.split(' ').filter(Boolean);
  const rows = items.map(([title, detail, href, tool]) => ({
    title: title.trim(), detail, href, tool, scope: tool ? 'tools' : 'pages'
  }));
  if (q || commandScope === 'songs') {
    for (const song of window.ngpSiteMusic?.tracksForSearch?.() || []) {
      rows.push({ ...song, scope: 'songs', detail: song.favorite ? 'Saved song' : 'Song' });
    }
  }
  const matches = [];
  for (const row of rows) {
    if (commandScope !== 'all' && row.scope !== commandScope) continue;
    const name = normalizeCommand(row.title);
    const extra = normalizeCommand([row.detail, row.tool, row.scope].join(' '));
    if (!words.every(w => name.includes(w) || extra.includes(w))) continue;
    const score = !q ? 0 : name === q ? 5 : name.startsWith(q) ? 4 :
      name.includes(q) ? 3 : words.every(word => name.includes(word)) ? 2 : 1;
    matches.push({row, score});
  }
  return matches.sort((a,b) => b.score - a.score).map(m => m.row);
}
function addCommandSong(row) {
  $('commandFeedback').textContent = row.queue()
    ? 'Queued ' + row.title
    : 'The queue is full. Remove a track in Music to make room.';
}
function renderCommands() {
  const root = $('commandResults'), rows = commandMatches(input.value);
  root.replaceChildren();
  $('commandFeedback').textContent = '';
  for (const tab of commandTabs) tab.setAttribute('aria-pressed', String(tab.dataset.scope === commandScope));
  for (const row of rows) {
    const b = el('button', 'command-item');
    b.type = 'button';
    b.append(el('span', '', row.title), el('small', '', row.detail));
    b.onclick = event => {
      if (row.play && event.shiftKey) return addCommandSong(row);
      command.close();
      if (row.play) return row.play();
      if (row.tool) return window.ngpNavigateHref('/tools/?tool=' + encodeURIComponent(row.tool));
      if (row.href.startsWith('#')) window.ngpNavigate(row.href.slice(1));
      else if (row.href.startsWith('/')) {
        if (!window.ngpNavigateHref(row.href)) location.assign(row.href);
      } else window.open(row.href, '_blank', 'noopener');
    };
    if (!row.play) { root.append(b); continue; }
    const wrap = el('div','command-song'), add = el('button','command-queue','Queue');
    b.setAttribute('aria-label','Play '+row.title);
    add.type='button';
    add.setAttribute('aria-label','Queue '+row.title);
    add.title='Add to Up next (Shift + Enter)';
    add.onclick=()=>addCommandSong(row);
    wrap.append(b,add);root.append(wrap);
  }
  if (!rows.length) root.append(el('p', 'notice', 'No matches here. Try a different category or search term.'));
  root.scrollTop = 0;
}
for (const tab of commandTabs) tab.onclick = () => {
  commandScope = tab.dataset.scope;
  renderCommands();input.focus();
};
function openCommand() {
  if (command.open || document.querySelector('dialog[open]') || !$('enterScreen').hidden) return;
  commandScope = 'all';
  input.value = '';
  renderCommands();
  command.showModal();
  input.focus();
}
$('quickSearch').onclick = openCommand;
$('closeCommand').onclick = () => command.close();
input.oninput = renderCommands;
command.addEventListener('keydown', e => {
  if (e.isComposing || e.target.closest('.command-filters, #closeCommand')) return;
  const rows = [...$('commandResults').querySelectorAll('.command-item')];
  const selected = e.target.closest('.command-song')?.querySelector('.command-item') || e.target;
  const i = rows.indexOf(selected);
  if (e.key === 'Enter' && (e.target === input || (e.shiftKey && e.target === selected))) {
    e.preventDefault();
    const active = rows[Math.max(0,i)];
    const queue = active?.closest('.command-song')?.querySelector('.command-queue');
    if (e.shiftKey && queue) queue.click();
    else active?.click();
  } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    const next = i < 0 && e.key === 'ArrowUp' ? rows.length - 1 : i + (e.key === 'ArrowDown' ? 1 : -1);
    (rows[next] || input).focus();
  }
});
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    command.open ? command.close() : openCommand();
  }
});

document.querySelector('.personal-projects')?.append(
  ...projects
    .filter((p) => p.name === 'NGP Math' || p.name === 'NGP Connect')
    .map((p) => {
      const row = el('div', 'personal-row'),
        a = link('', p.links[0][1], '');
      a.append(el('strong', '', p.name), el('small', '', p.desc));
      row.append(a, link('open', p.links[0][1], 'personal-action'));
      return row;
    })
);
const routeNames = ['home', 'play', 'projects', 'server', 'music', 'tools', 'workspace', 'updates'];
const routeTitles = {
  home: 'nicholasgp',
  play: 'Play',
  projects: 'Projects',
  server: 'NicholasSMP',
  music: 'Music',
  tools: 'Developer tools',
  workspace: 'Workspace',
  updates: 'Updates'
};
function routeFor(url) {
  const u = new URL(url, location.href);
  if (u.origin !== location.origin) return null;
  const p = u.pathname
    .replace(/^\/+|\/+$/g, '')
    .replace(/(?:^|\/)index\.html$/, '')
    .replace(/\/$/, '');
  return p === '' ? 'home' : routeNames.includes(p) ? p : null;
}
function pathFor(p) {
  return p === 'home' ? '/' : '/' + p + '/';
}
function showRoute(p, push = true, search = '') {
  // Minecraft doesn't need the whole damn music player running next to it.
  if (p === 'play') {
    location.assign('/play/' + search);
    return;
  }
  if (!routeNames.includes(p)) p = 'home';
  const previous = document.body.dataset.page;
  document.body.dataset.page = p;
  for (const section of document.querySelectorAll('main > [data-route]'))
    section.hidden = section.dataset.route !== p;
  document.title = routeTitles[p] + ' / NGP';
  // The active page owns the top-level heading, even after a soft navigation.
  for (const heading of document.querySelectorAll('[data-route-heading]')) {
    const tag = heading.closest('[data-route]').dataset.route === p ? 'H1' : 'H2';
    if (heading.tagName === tag) continue;
    const replacement = document.createElement(tag.toLowerCase());
    for (const attribute of heading.attributes) replacement.setAttribute(attribute.name, attribute.value);
    replacement.textContent = heading.textContent;
    heading.replaceWith(replacement);
  }
  const section = document.querySelector?.('main > [data-route="' + p + '"]');
  const canonical = 'https://nicholasgp.lol' + pathFor(p);
  const meta = (selector, attr, value) => {
    if (value) document.querySelector?.(selector)?.setAttribute(attr, value);
  };
  meta('link[rel="canonical"]', 'href', canonical);
  meta('meta[property="og:url"]', 'content', canonical);
  meta('meta[property="og:title"]', 'content', document.title);
  meta('meta[name="twitter:title"]', 'content', document.title);
  meta('meta[name="twitter:description"]', 'content', section?.dataset.pageDescription);
  meta('meta[name="description"]', 'content', section?.dataset.pageDescription);
  meta('meta[property="og:description"]', 'content', section?.dataset.pageDescription);
  for (const a of document.querySelectorAll('[data-nav]')) {
    if (a.dataset.nav === p) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  const destination = pathFor(p) + search;
  if (push && location.pathname + (location.search || '') !== destination)
    window.history.pushState({ page: p }, '', destination);
  if (previous !== p) window.scrollTo({ top: 0, behavior: 'auto' });
  if (p === 'server' && typeof loadStatus === 'function') loadStatus();
  if (p === 'projects') loadProjectCommits();
  if (p === 'updates' && typeof loadUpdates === 'function' && Date.now() - updatesAt > 60000)
    loadUpdates();
  if (push && previous !== p) document.querySelector?.('main')?.focus({ preventScroll: true });
  window.dispatchEvent(new CustomEvent('ngp:route', { detail: p }));
}
window.ngpNavigate = showRoute;
function navigateHref(href) {
  const u = new URL(href, location.href);
  const p = routeFor(u.href);
  if (!p) return false;
  showRoute(p, true, u.search);
  return true;
}
window.ngpNavigateHref = navigateHref;
// restore the selected utility on shared links and browser back/forward
function selectTool() {
  if (document.body.dataset.page !== 'tools') return;
  const name = new URLSearchParams(location.search).get('tool');
  const target = toolTabs.find(tab => tab.dataset.tool === name) || toolTabs[0];
  if (!target) return;
  if (target.hidden) {
    $('toolFilter').value = '';
    $('toolFilter').dispatchEvent(new Event('input'));
  }
  activateTool(target);
}
window.addEventListener('ngp:route', selectTool);
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href]');
  if (
    !a ||
    e.defaultPrevented ||
    e.button !== 0 ||
    e.metaKey ||
    e.ctrlKey ||
    e.shiftKey ||
    e.altKey ||
    a.target === '_blank' ||
    a.hasAttribute('download')
  )
    return;
  const raw = a.getAttribute('href');
  if (a.classList.contains('skip-link')) {
    e.preventDefault();
    document.querySelector('main').focus();
    return;
  }
  if (raw.startsWith('#')) {
    if (!routeNames.includes(raw.slice(1))) return;
    e.preventDefault();
    showRoute(raw.slice(1));
    return;
  }
  if (navigateHref(a.href)) e.preventDefault();
});
window.addEventListener('popstate', () =>
  showRoute(routeFor(location.href) || 'home', false, location.search)
);
const oldHash = location.hash.slice(1);
if (routeNames.includes(oldHash) && oldHash !== 'home') {
  window.history.replaceState({}, '', pathFor(oldHash) + location.search);
  showRoute(oldHash, false, location.search);
} else showRoute(routeFor(location.href) || document.body.dataset.page, false, location.search);

$('backTop').onclick = () => window.scrollTo({ top: 0, behavior: 'auto' });

// Some controls only exist on certain pages.
$('homeSearch')?.addEventListener('click', openCommand);
$('homeCopyServer')?.addEventListener('click', () => copy($('serverAddress').textContent.trim()));
for (const button of document.querySelectorAll('[data-command-copy]')) {
  button.addEventListener('click', () => copy(button.dataset.commandCopy));
}
