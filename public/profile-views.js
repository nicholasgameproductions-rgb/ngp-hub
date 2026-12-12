(() => {
  'use strict';
  const wrap = document.getElementById('profileViews'),
    count = document.getElementById('profileViewCount');
  if (!wrap || !count) return;
  let slug = '',
    id = null,
    recorded = false,
    busy = false,
    allowRecord = false;
  const format = new Intl.NumberFormat(),
    editorCount = document.getElementById('editorViewCount');
  function visitor() {
    const key = 'ngp-profile-visit:' + slug,
      now = Date.now();
    try {
      const old = JSON.parse(localStorage.getItem(key));
      if (old && old.until > now && old.until <= now + 1800000 && typeof old.id === 'string')
        return old.id;
    } catch {}
    const value = crypto.randomUUID?.();
    if (!value) return null;
    try {
      localStorage.setItem(key, JSON.stringify({ id: value, until: now + 1800000 }));
    } catch {}
    return value;
  }
  async function refresh() {
    if (!slug || busy || document.hidden) return;
    busy = true;
    const activeSlug = slug;
    try {
      const post = allowRecord && !recorded && id;
      const res = await fetch('/api/profile-views/' + encodeURIComponent(slug), {
        method: post ? 'POST' : 'GET',
        headers: post ? { 'Content-Type': 'application/json' } : {},
        body: post ? JSON.stringify({ id }) : undefined,
        cache: 'no-store',
        signal: AbortSignal.timeout(8000)
      });
      if (!res.ok) throw Error('Unavailable');
      const { total } = await res.json();
      if (!Number.isSafeInteger(total) || total < 0) throw Error('Invalid total');
      if (activeSlug !== slug) return;
      count.textContent = format.format(total);
      if (editorCount) editorCount.textContent = format.format(total) + ' views';
      wrap.hidden = false;
      if (post) recorded = true;
    } catch {
    } finally {
      busy = false;
      if (activeSlug !== slug) void refresh();
    }
  }
  document.addEventListener('ngp-profile-ready', (e) => {
    const next = e.detail?.slug;
    if (typeof next !== 'string' || !/^[a-z0-9][a-z0-9_-]{2,23}$/.test(next)) return;
    if (slug !== next) {
      slug = next;
      id = visitor();
      recorded = false;
      count.textContent = '—';
      if (editorCount) editorCount.textContent = 'Views —';
    }
    allowRecord = Boolean(e.detail.countVisit);
    wrap.hidden = false;
    void refresh();
  });
  setInterval(refresh, 60000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void refresh();
  });
})();
