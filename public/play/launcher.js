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
      link.href = url.href;
    }
    try {
      localStorage.setItem('ngp-launch-java', enabled ? 'on' : 'off');
    } catch {}
  }
  $('javaBridge').addEventListener('change', updateLinks);
  updateLinks();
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
