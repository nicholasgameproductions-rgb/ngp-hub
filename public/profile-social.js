(() => {
  'use strict';
  const $ = (id) => document.getElementById(id),
    dialog = $('featureDialog'),
    content = $('featureContent'),
    status = $('featureStatus');
  let me = '',
    slug = '',
    profile = null,
    active = 'settings',
    presence = false,
    heartbeatBusy = false,
    discoverSeq = 0,
    showSeq = 0,
    profileSeq = 0;
  const req = async (op, data) => {
    const r = await fetch('/api/account/features/' + op, {
      method: data === undefined ? 'GET' : 'POST',
      headers: data === undefined ? {} : { 'Content-Type': 'application/json' },
      body: data === undefined ? undefined : JSON.stringify(data),
      cache: 'no-store'
    });
    const d = await r.json();
    if (!r.ok) throw Error(d.error || 'Unavailable');
    return d;
  };
  const node = (tag, text, cls) => {
    const el = document.createElement(tag);
    el.textContent = text || '';
    if (cls) el.className = cls;
    return el;
  };
  function button(label, fn) {
    const b = node('button', label);
    b.type = 'button';
    b.onclick = async () => {
      b.disabled = true;
      try {
        await fn();
      } catch (e) {
        status.textContent = e.message;
      } finally {
        b.disabled = false;
      }
    };
    return b;
  }
  function row(label, detail) {
    const el = node('div', '', 'feature-row');
    el.append(node('strong', label), node('small', detail || ''));
    return el;
  }
  function check(label, value) {
    const l = node('label', '', 'feature-check'),
      i = document.createElement('input');
    i.type = 'checkbox';
    i.checked = value;
    l.append(i, document.createTextNode(label));
    return [l, i];
  }
  async function show(tab) {
    const seq = ++showSeq,
      account = me;
    window.ngpCommunity.clearThread();
    active = tab;
    status.textContent = 'Loading…';
    content.replaceChildren();
    for (const b of document.querySelectorAll('[data-feature]'))
      b.setAttribute('aria-pressed', String(b.dataset.feature === tab));
    try {
      const d = await req(tab);
      if (active !== tab || seq !== showSeq || account !== me) return;
      status.textContent = '';
      if (['widgets', 'inbox', 'comment-settings', 'blocks'].includes(tab)) {
        await window.ngpCommunity.show(tab, content, status, d, show);
        return;
      }
      if (tab === 'discord/status') {
        window.ngpDiscordLink.render(
          content,
          status,
          (op) => req('discord/' + op),
          (op, data) => req('discord/' + op, data),
          d
        );
      }
      if (tab === 'settings') {
        const [l, p] = check('Show online and listening status', d.presence),
          [l2, f] = check('Allow friend requests', d.requests);
        content.append(
          l,
          l2,
          button('Save settings', async () => {
            await req('settings', { presence: p.checked, requests: f.checked });
            presence = p.checked;
            status.textContent = 'Saved.';
            void beat();
          })
        );
      }
      if (tab === 'security') {
        content.append(node('p', d.sessions.length + ' active session(s).'));
        for (const s of d.sessions)
          content.append(
            row(
              s.current ? 'This device' : 'Other session',
              'Expires ' + new Date(s.expires).toLocaleString()
            )
          );
        content.append(
          button('Sign out other devices', async () => {
            if (confirm('Sign out all other sessions?')) {
              await req('security/revoke', {});
              await show(tab);
            }
          }),
          button('Change password', () => {
            dialog.close();
            $('accountOpen').click();
          })
        );
      }
      if (tab === 'analytics') {
        let stats = null;
        try {
          const r = await fetch('/api/profile-views/' + encodeURIComponent(me) + '?stats=1', {
            cache: 'no-store'
          });
          if (r.ok) stats = await r.json();
        } catch {}
        if (active !== tab || seq !== showSeq || account !== me) return;
        content.append(
          row('Profile views', stats ? String(stats.total) : 'Unavailable'),
          node('h3', 'Daily views (last 30 days)')
        );
        if (stats) {
          const max = Math.max(1, ...stats.daily.map((x) => x.count));
          for (const x of stats.daily) {
            const line = row(
              new Date(x.day * 86400000).toISOString().slice(0, 10),
              String(x.count)
            );
            const bar = node('div', '', 'mini-bar');
            bar.style.width = (100 * x.count) / max + '%';
            line.append(bar);
            content.append(line);
          }
          if (!stats.daily.length)
            content.append(node('p', 'Daily tracking starts with this update.'));
        }
        content.append(node('h3', 'Link clicks (last 90 days)'));
        for (const x of d.clicks) content.append(row(x.url, String(x.count)));
        if (!d.clicks.length) content.append(node('p', 'No clicks recorded yet.'));
        content.append(node('h3', 'Daily link clicks'));
        for (const x of d.daily)
          content.append(
            row(new Date(x.day * 86400000).toISOString().slice(0, 10), String(x.count))
          );
      }
      if (tab === 'friends') {
        const input = document.createElement('input');
        input.placeholder = 'Username';
        input.maxLength = 24;
        content.append(
          input,
          button('Send request', async () => {
            await req('friends', {
              username: input.value.trim().toLowerCase().replace(/^@/, ''),
              action: 'request'
            });
            await show(tab);
          })
        );
        for (const x of d.friends) {
          const line = row(
            '@' + x.username,
            x.state === 'accepted'
              ? x.online
                ? x.track
                  ? 'Listening to ' + x.track
                  : 'Online'
                : 'Offline'
              : x.incoming
                ? 'Incoming request'
                : 'Request sent'
          );
          const a = node('a', 'Open profile');
          a.href = '/' + encodeURIComponent(x.username);
          line.append(a);
          if (x.state === 'accepted')
            line.append(
              button('Message', () =>
                window.ngpCommunity.openThread(x.username, content, status, () => show('friends'))
              )
            );
          if (x.state === 'pending' && x.incoming)
            line.append(
              button('Accept', async () => {
                await req('friends', { username: x.username, action: 'accept' });
                await show(tab);
              })
            );
          line.append(
            button(x.state === 'accepted' ? 'Remove' : 'Cancel', async () => {
              await req('friends', { username: x.username, action: 'remove' });
              await show(tab);
            })
          );
          content.append(line);
        }
      }
    } catch (e) {
      if (active === tab && seq === showSeq && account === me) status.textContent = e.message;
    }
  }
  async function discover() {
    const seq = ++discoverSeq,
      query = $('discoverQuery').value.trim().replace(/^@/, '');
    $('discoverStatus').textContent = 'Loading…';
    $('discoverResults').replaceChildren();
    try {
      const d = await req('discover?q=' + encodeURIComponent(query));
      if (seq !== discoverSeq) return;
      $('discoverStatus').textContent = d.profiles.length ? '' : 'No matching profiles.';
      for (const p of d.profiles) {
        const a = node('a', '', 'discover-card');
        a.href = '/' + encodeURIComponent(p.slug);
        const avatar = node(
          'span',
          (p.name || p.slug).slice(0, 1).toUpperCase(),
          'discover-avatar'
        );
        if (p.avatar) {
          const img = document.createElement('img');
          img.src = '/api/profiles/' + encodeURIComponent(p.slug) + '/avatar';
          img.alt = '';
          img.loading = 'lazy';
          img.onerror = () => img.remove();
          avatar.append(img);
        }
        const details = node('span', '', 'discover-details');
        details.append(node('strong', p.name), node('small', '@' + p.slug), node('span', p.bio));
        a.append(avatar, details);
        $('discoverResults').append(a);
      }
    } catch (e) {
      if (seq === discoverSeq) $('discoverStatus').textContent = e.message;
    }
  }
  function openDiscover() {
    if (!$('discoverDialog').open) $('discoverDialog').showModal();
    void discover();
  }
  $('discoverWelcome').onclick = openDiscover;
  $('discoverOpen').onclick = openDiscover;
  $('discoverClose').onclick = () => $('discoverDialog').close();
  $('discoverForm').onsubmit = (e) => {
    e.preventDefault();
    void discover();
  };
  $('socialSettings').onclick = () => {
    dialog.showModal();
    void show('settings');
  };
  $('editorDiscord').onclick = () => {
    if (!me) return;
    if (!dialog.open) dialog.showModal();
    void show('discord/status');
  };
  async function discordShortcut() {
    const account = me;
    try {
      const d = await req('discord/status');
      if (account !== me || !me) return;
      $('editorDiscordLabel').textContent = d.linked
        ? d.handle
          ? '@' + d.handle
          : d.username || 'Connected'
        : 'Connect your account';
    } catch {
      if (account === me) $('editorDiscordLabel').textContent = 'Manage connection';
    }
  }
  document.addEventListener('ngp-discord-changed', () => void discordShortcut());
  $('closeFeatures').onclick = () => dialog.close();
  for (const b of document.querySelectorAll('[data-feature]'))
    b.onclick = () => show(b.dataset.feature);
  async function beat() {
    if (!me || !presence || heartbeatBusy || document.hidden) return;
    heartbeatBusy = true;
    try {
      await req('heartbeat', {
        track:
          $('profileAudio').paused || $('profileAudio').muted || !$('profileAudio').volume
            ? ''
            : $('trackTitle').textContent.slice(0, 100)
      });
    } catch {
    } finally {
      heartbeatBusy = false;
    }
  }
  async function updateProfile() {
    if (!slug) return;
    const target = slug, seq = ++profileSeq;
    try {
      const r = await fetch('/api/profiles/' + encodeURIComponent(target) + '/social', {
        cache: 'no-store'
      });
      if (!r.ok) return;
      const result = await r.json();
      if (target !== slug || seq !== profileSeq) return;
      profile = result;
      $('userBadges').replaceChildren(
        ...(profile.badgeDetails || profile.badges.map(name => ({name}))).map(badge => {
          const chip = node('span', badge.name, 'profile-badge');
          if (badge.color) chip.style.setProperty('--badge-color', badge.color);
          return chip;
        })
      );
      $('userBadges').hidden = !profile.badges.length;
      $('userPresence').hidden = !profile.online;
      $('userPresence').textContent = profile.online
        ? profile.track
          ? 'Listening to ' + profile.track
          : 'Online'
        : '';
      const b = $('friendProfile');
      b.hidden = !me || me === slug || (!profile.canRequest && !profile.relationship);
      const rel = profile.relationship;
      $('messageProfile').hidden = !me || me === slug || rel?.state !== 'accepted';
      b.textContent =
        rel?.state === 'accepted'
          ? 'Friends'
          : rel?.state === 'pending'
            ? rel.sender === me
              ? 'Request sent'
              : 'Accept request'
            : 'Add friend';
    } catch {}
  }
  $('messageProfile').onclick = () => {
    if (!slug || !me) return;
    dialog.showModal();
    active = 'inbox';
    status.textContent = '';
    for (const b of document.querySelectorAll('[data-feature]'))
      b.setAttribute('aria-pressed', String(b.dataset.feature === 'inbox'));
    void window.ngpCommunity.openThread(slug, content, status, () => show('inbox'));
  };
  $('friendProfile').onclick = async () => {
    try {
      const rel = profile?.relationship;
      if (rel?.state === 'accepted' || (rel?.state === 'pending' && rel.sender === me)) return;
      await req('friends', { username: slug, action: rel ? 'accept' : 'request' });
      await updateProfile();
    } catch (e) {
      $('publicStatus').textContent = e.message;
    }
  };
  document.addEventListener('ngp-account', async (e) => {
    me = e.detail.username || '';
    $('editorDiscord').hidden = !me;
    if (me) void discordShortcut();
    presence = false;
    $('messageProfile').hidden = true;
    if (!me && dialog.open) dialog.close();
    const current = me;
    if (me) {
      try {
        const cfg = await req('settings');
        if (me === current) presence = cfg.presence;
      } catch {}
      void beat();
    }
    void updateProfile();
  });
  document.addEventListener('ngp-profile-ready', (e) => {
    slug = e.detail.slug;
    void updateProfile();
  });
  setInterval(() => {
    void beat();
    if (!document.hidden) void updateProfile();
  }, 30000);
  for (const type of ['play', 'pause', 'ended'])
    $('profileAudio').addEventListener(type, () => void beat());
})();
