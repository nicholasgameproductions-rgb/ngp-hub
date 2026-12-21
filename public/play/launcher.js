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
