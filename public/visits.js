(() => {
  'use strict';
  const count = document.getElementById('visitCount');
  if (!count) return;
  const key = 'ngp-visit-window';
  const format = new Intl.NumberFormat();
  const windowMs = 30 * 60 * 1000;
  let session;

  function visitId(now) {
    if (session && session.until > now) return session.id;
    try {
      const old = JSON.parse(localStorage.getItem(key));
      if (old && typeof old.id === 'string' && old.until > now && old.until <= now + windowMs) {
        session = old;
        return old.id;
      }
    } catch {}
    const id = globalThis.crypto?.randomUUID?.();
    if (!id) return null;
    session = { id, until: now + windowMs };
    try {
      localStorage.setItem(key, JSON.stringify(session));
    } catch {}
    return id;
  }

  let busy = false;
  let recorded = false;
  async function refresh() {
    if (busy || document.hidden) return;
    busy = true;
    try {
      const id = recorded ? null : visitId(Date.now());
      const options = id
        ? {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id })
          }
        : { method: 'GET' };
      const res = await fetch('/api/visits', {
        ...options,
        cache: 'no-store',
        signal: AbortSignal.timeout(7000)
      });
      if (!res.ok) throw Error('Unavailable');
      const { total } = await res.json();
      if (!Number.isSafeInteger(total) || total < 0) throw Error('Invalid count');
      count.textContent = format.format(total);
      count.title = 'Total visits to NGP Hub';
      if (id) recorded = true;
    } catch {
      if (count.textContent === '…') count.textContent = '—';
    } finally {
      busy = false;
    }
  }

  refresh();
  setInterval(refresh, 60000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refresh();
  });
})();
