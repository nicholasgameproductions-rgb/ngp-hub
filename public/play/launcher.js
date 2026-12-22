(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  function supportsWasm() {
    try {
      return (
        typeof WebAssembly !== 'undefined' &&
        WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 3, 1, 95, 0]))
      );
    } catch {
      return false;
    }
  }
  const wasm = supportsWasm();
  $('support').textContent = wasm ? 'WASM GC available' : 'WASM GC not detected';
  $('recommended').hidden = !wasm;
  if (!wasm) {
    $('launchWasm').classList.remove('primary');
    $('launchJs').classList.add('primary');
  }
  const links = ['launchWasm', 'tabWasm', 'launchJs', 'tabJs'].map($);
  try {
    $('javaBridge').checked = localStorage.getItem('ngp-launch-java') === 'on';
  } catch {}
  const quickJoin = document.getElementById('joinSmp');
  const repeat = document.getElementById('repeatLaunch');
  const editions = {wasm:document.getElementById('launchWasm'),js:document.getElementById('launchJs')};
  let lastEdition;
  try {
    const saved = localStorage.getItem('ngp.launch.join');
    if (saved !== null) quickJoin.checked = saved === '1';
    lastEdition = localStorage.getItem('ngp.launch.edition');
  } catch {}
  quickJoin.addEventListener('change', () => {
    try { localStorage.setItem('ngp.launch.join', quickJoin.checked ? '1' : '0'); } catch {}
  });
  function updateLastLaunch() {
    if (lastEdition !== 'wasm' && lastEdition !== 'js') return;
    if (lastEdition === 'wasm' && !wasm) return;
    repeat.href = editions[lastEdition].href;
    repeat.textContent = 'Launch again · ' + (lastEdition === 'wasm' ? 'WASM' : 'JavaScript') +
      (quickJoin.checked ? ' · NicholasSMP' : '');
    repeat.parentElement.hidden = false;
  }
  for (const link of links) {
    function remember(event) {
      if (event.button > 1 || event.defaultPrevented) return;
      lastEdition = link.id.toLowerCase().includes('wasm') ? 'wasm' : 'js';
      try { localStorage.setItem('ngp.launch.edition', lastEdition); } catch {}
      updateLastLaunch();
    }
    link.addEventListener('click', remember);
    link.addEventListener('auxclick', remember);
  }
  function updateLinks() {
    const enabled = $('javaBridge').checked;
    for (const link of links) {
      const url = new URL(link.href);
      if (enabled) url.searchParams.set('java', '1');
      else url.searchParams.delete('java');
      if ($('joinSmp').checked) url.searchParams.set('join', 'smp');
      else url.searchParams.delete('join');
      link.href = url.href;
    }
    updateLastLaunch();
    try {
      localStorage.setItem('ngp-launch-java', enabled ? 'on' : 'off');
    } catch {}
  }
  $('javaBridge').addEventListener('change', updateLinks);
  $('joinSmp').parentElement.hidden = false;
  $('joinSmp').addEventListener('change', updateLinks);
  window.addEventListener('pageshow', updateLinks);
  updateLinks();
  const refresh = $('refreshSmp'), status = $('liveStatus');
  async function serverStatus() {
    if (refresh.disabled) return;
    refresh.disabled = true;
    status.textContent = 'Checking server…';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7500);
    try {
      const res = await fetch('/api/status', { signal: controller.signal, cache: 'no-store' });
      if (!res.ok) throw Error();
      const { success, server, stale } = await res.json();
      if (!success || typeof server?.online !== 'boolean') throw Error();
      const count = server.players?.online, max = server.players?.max;
      const details = [server.online ? 'Online' : 'Offline'];
      if (server.online && Number.isFinite(count))
        details.push(count + (Number.isFinite(max) ? ' / ' + max : '') + ' players');
      if (server.online && server.version) details.push(server.version);
      status.textContent = (stale ? 'Last known · ' : '') + details.join(' · ');
    } catch {
      status.textContent = 'Status unavailable. You can still launch the game.';
    } finally {
      clearTimeout(timer);
      refresh.disabled = false;
    }
  }
  refresh.hidden = false;
  refresh.addEventListener('click', serverStatus);
  serverStatus();
  $('copyIp').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText($('serverIp').value);
      $('copyStatus').textContent = 'Copied.';
    } catch {
      $('serverIp').focus();
      $('serverIp').select();
      $('copyStatus').textContent = 'Address selected. Press Ctrl+C to copy.';
    }
  });
})();
