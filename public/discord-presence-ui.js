(() => {
  'use strict';
  const el = (tag, text, cls) => {
    const x = document.createElement(tag);
    if (text) x.textContent = text;
    if (cls) x.className = cls;
    return x;
  };
  function button(text, fn) {
    const b = el('button', text);
    b.type = 'button';
    b.onclick = async () => {
      b.disabled = true;
      try {
        await fn();
      } finally {
        b.disabled = false;
      }
    };
    return b;
  }
  window.ngpDiscordLink = {
    render(container, status, get, post, initial) {
      let state = initial,
        version = 0;
      const marker = document.createComment('discord-link');
      container.append(marker);
      async function refresh() {
        const seq = ++version;
        const d = await get('status');
        if (seq === version && marker.parentNode === container) {
          state = d;
          draw();
          document.dispatchEvent(new Event('ngp-discord-changed'));
          void update();
        }
      }
      async function run(fn) {
        status.textContent = '';
        try {
          await fn();
        } catch (e) {
          status.textContent = e.message || "Couldn't connect.";
        }
      }
      function draw() {
        if (marker.parentNode !== container) return;
        container.replaceChildren(marker);
        container.append(
          el(
            'p',
            state.linked
              ? state.live
                ? 'Connected'
                : 'Connected · no live activity'
              : 'Add Discord to your profile.'
          )
        );
        if (state.linked) {
          if (state.username)
            container.append(
              el('strong', state.username + (state.handle ? ' · @' + state.handle : ''))
            );
          const label = el('label', '', 'feature-check'),
            toggle = document.createElement('input');
          toggle.type = 'checkbox';
          toggle.checked = state.showPresence !== false;
          label.append(toggle, document.createTextNode('Show activity'));
          toggle.onchange = () =>
            run(async () => {
              const value = toggle.checked;
              try {
                await post('display', { showPresence: value });
                await refresh();
              } catch (e) {
                toggle.checked = !value;
                throw e;
              }
            });
          container.append(
            label,
            el('p', 'Your Discord stays on your profile with activity turned off.', 'muted')
          );
          container.append(
            button('Refresh status', () =>
              run(async () => {
                await refresh();
              })
            ),
            button('Disconnect', () =>
              run(async () => {
                await post('unlink', {});
                await refresh();
                status.textContent = 'Disconnected.';
              })
            )
          );
          return;
        }
        if (!state.enabled) {
          container.append(el('p', 'Discord linking is unavailable.', 'muted'));
          return;
        }
        container.append(
          button('Connect Discord', () =>
            run(async () => {
              const popup = window.open('about:blank', '_blank', 'popup,width=520,height=680');
              if (!popup) throw Error('Allow pop-ups to connect Discord.');
              try {
                popup.opener = null;
                const data = await post('start', {});
                const dest = new URL(data.url);
                if (dest.origin !== 'https://discord.com' || dest.pathname !== '/oauth2/authorize')
                  throw Error('Invalid authorization URL');
                popup.location.replace(dest.href);
                status.textContent = 'Authorize in Discord';
                const started = Date.now();
                const poll = setInterval(async () => {
                  if (marker.parentNode !== container || Date.now() - started > 600000) {
                    clearInterval(poll);
                    return;
                  }
                  try {
                    const next = await get('status');
                    if (next.linked) {
                      clearInterval(poll);
                      await refresh();
                      status.textContent = 'Connected.';
                      try {
                        popup.close();
                      } catch {}
                    } else if (popup.closed) {
                      status.textContent = 'Done authorizing? Refresh below.';
                    }
                  } catch {}
                }, 2500);
              } catch (e) {
                popup.close();
                throw e;
              }
            })
          ),
          button('Refresh connection', () =>
            run(async () => {
              await refresh();
              status.textContent = state.linked ? 'Connected.' : 'Not connected yet.';
            })
          )
        );
        container.append(el('p', 'Join NGP Mc for live status and activity.', 'muted'));
        const link = el('a', 'Join NGP Discord');
        link.href = 'https://discord.gg/hNwd7EcJH';
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        container.append(link);
      }
      draw();
    }
  };
  const labels = { online: 'Online', idle: 'Idle', dnd: 'DND', offline: 'Offline' };
  let slug = '',
    busy = false;
  const panels = [...document.querySelectorAll('[data-discord-presence]')];
  async function update() {
    if (busy || document.hidden || !panels.length) return;
    busy = true;
    try {
      for (const panel of panels) {
        const target = panel.dataset.discordPresence === 'home' ? 'home' : slug;
        if (!target || (target === 'home' && document.body.dataset.page !== 'home')) continue;
        try {
          const r = await fetch(
            '/api/account/features/discord-public?profile=' + encodeURIComponent(target),
            { cache: 'no-store', signal: AbortSignal.timeout(7000) }
          );
          if (!r.ok) throw Error();
          const d = await r.json();
          if (panel.dataset.discordPresence === 'profile' && target !== slug) continue;
          panel.hidden = !d.linked;
          if (!d.linked) continue;
          const p = d.presence;
          panel.dataset.status = p?.status || 'unavailable';
          panel.querySelector('[data-discord-state]').textContent =
            d.showPresence === false
              ? 'Connected'
              : p
                ? labels[p.status] || 'Connected'
                : 'Connected';
          const avatar = panel.querySelector('[data-discord-avatar]'),
            handle = panel.querySelector('[data-discord-handle]'),
            profileLink = panel.querySelector('[data-discord-profile]');
          if (avatar) {
            const safe =
              typeof d.avatar === 'string' &&
              /^https:\/\/cdn\.discordapp\.com\/avatars\/\d{17,20}\/(?:a_)?[a-f0-9]{32}\.png\?size=128$/.test(
                d.avatar
              );
            avatar.hidden = !safe;
            if (safe) avatar.src = d.avatar;
            else avatar.removeAttribute('src');
          }
          if (handle) handle.textContent = d.handle ? '@' + d.handle : '';
          if (profileLink) {
            const safe =
              typeof d.profileUrl === 'string' &&
              /^https:\/\/discord\.com\/users\/\d{17,20}$/.test(d.profileUrl);
            profileLink.hidden = !safe;
            if (safe) profileLink.href = d.profileUrl;
            else profileLink.removeAttribute('href');
          }
          panel.querySelector('[data-discord-name]').textContent =
            p?.username || d.username || 'Discord';
          panel.querySelector('[data-discord-activity]').textContent = p?.activity
            ? (p.activity.type === 'listening' ? 'Listening to ' : 'Playing ') + p.activity.name
            : '';
          panel.querySelector('[data-discord-detail]').textContent = p?.activity?.detail || '';
        } catch {
          if (!panel.hidden) {
            panel.dataset.status = 'unavailable';
            panel.querySelector('[data-discord-state]').textContent = 'Unavailable';
            panel.querySelector('[data-discord-activity]').textContent = '';
            panel.querySelector('[data-discord-detail]').textContent = '';
          }
        }
      }
    } finally {
      busy = false;
    }
  }
  document.addEventListener('ngp-profile-ready', (e) => {
    slug = e.detail.slug || '';
    void update();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void update();
  });
  if (panels.length) {
    void update();
    setInterval(() => void update(), 30000);
  }
})();
