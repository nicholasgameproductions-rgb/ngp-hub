(() => {
  'use strict';
  const id = globalThis.crypto?.randomUUID?.();
  const fields = ['liveVisitors', 'headerVisitors'].map((id) => document.getElementById(id));
  let pending = false;
  async function update() {
    if (pending || document.hidden) return;
    pending = true;
    try {
      const options = id
        ? {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id })
          }
        : {};
      const response = await fetch('/api/presence', {
        ...options,
        cache: 'no-store',
        signal: AbortSignal.timeout(6000)
      });
      if (!response.ok) throw Error('Unavailable');
      const { online } = await response.json();
      if (!Number.isSafeInteger(online) || online < 0) throw Error('Invalid count');
      for (const field of fields) field.textContent = online.toLocaleString() + ' browsing';
    } catch {
      for (const field of fields) field.textContent = 'visitors unavailable';
    } finally {
      pending = false;
    }
  }
  update();
  setInterval(update, 25000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) update();
  });
  window.addEventListener('pageshow', update);
  window.addEventListener('pagehide', () => {
    if (id)
      navigator.sendBeacon?.(
        '/api/presence',
        new Blob([JSON.stringify({ id, leave: true })], { type: 'application/json' })
      );
  });
})();
