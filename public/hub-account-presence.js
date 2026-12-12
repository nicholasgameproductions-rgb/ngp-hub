(() => {
  'use strict';
  let enabled = false,
    busy = false;
  const audio = document.getElementById('musicAudio');
  async function init() {
    try {
      const r = await fetch('/api/account/features/settings', { cache: 'no-store' });
      if (r.ok) enabled = Boolean((await r.json()).presence);
    } catch {}
    if (enabled) void beat();
  }
  async function beat() {
    if (!enabled || busy || document.hidden) return;
    busy = true;
    try {
      const track =
        audio && !audio.paused && !audio.muted && audio.volume > 0
          ? document.getElementById('trackTitle')?.textContent || ''
          : '';
      const r = await fetch('/api/account/features/heartbeat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ track: track.slice(0, 100) }),
        cache: 'no-store'
      });
      if (r.status === 401) enabled = false;
    } catch {
    } finally {
      busy = false;
    }
  }
  void init();
  setInterval(() => {
    void init();
  }, 60000);
  setInterval(() => void beat(), 30000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void init();
  });
  if (audio)
    for (const event of ['play', 'pause', 'ended', 'volumechange'])
      audio.addEventListener(event, () => void beat());
})();
