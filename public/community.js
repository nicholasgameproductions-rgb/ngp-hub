(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const book = $('guestbookDialog');
  const admin = $('guestbookAdmin');
  const form = $('guestbookForm');
  const list = $('guestbookEntries');
  const message = $('guestbookMessage');
  const note = $('guestbookNote');

  function node(tag, text, cls) {
    const el = document.createElement(tag);
    if (text != null) el.textContent = text;
    if (cls) el.className = cls;
    return el;
  }

  async function api(path, data, token) {
    const headers = { Accept: 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    if (data !== undefined) headers['Content-Type'] = 'application/json';
    const res = await fetch(path, {
      method: data === undefined ? 'GET' : 'POST',
      headers,
      body: data === undefined ? undefined : JSON.stringify(data),
      cache: 'no-store',
      signal: AbortSignal.timeout(8000)
    });
    const result = await res.json();
    if (!res.ok) throw Error(result.error || 'Request failed.');
    return result;
  }

  function entryCard(entry) {
    const row = node('article', null, 'guest-entry');
    const head = node('div', null, 'guest-entry-head');
    const time = node('time', new Date(entry.time).toLocaleDateString());
    time.dateTime = new Date(entry.time).toISOString();
    head.append(node('strong', entry.name), time);
    row.append(head, node('p', entry.message));
    return row;
  }

  async function loadBook() {
    list.replaceChildren(node('p', 'Loading…', 'fine'));
    try {
      const { entries } = await api('/api/guestbook');
      list.replaceChildren(...entries.map(entryCard));
      if (!entries.length) list.append(node('p', 'No messages yet. Say hi!', 'fine'));
    } catch (e) {
      list.replaceChildren(node('p', e.message || 'Guestbook unavailable.', 'fine'));
    }
  }

  $('openGuestbook').addEventListener('click', () => {
    book.showModal();
    loadBook();
  });
  $('closeGuestbook').addEventListener('click', () => book.close());
  $('refreshGuestbook').addEventListener('click', loadBook);
  message.addEventListener('input', () => {
    $('guestbookCount').textContent = message.value.length + '/280';
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const button = $('guestbookSend');
    button.disabled = true;
    note.textContent = 'Sending…';
    try {
      await api('/api/guestbook', {
        name: $('guestbookName').value,
        message: message.value,
        website: $('guestbookWebsite').value
      });
      message.value = '';
      message.dispatchEvent(new Event('input'));
      note.textContent = 'Thanks! Your message will appear after approval.';
    } catch (err) {
      note.textContent = err.message || 'Could not send.';
    } finally {
      button.disabled = false;
    }
  });

  const adminList = $('guestbookAdminEntries');
  const adminNote = $('guestbookAdminNote');
  const token = $('guestbookAdminToken');

  async function moderate() {
    adminList.replaceChildren();
    adminNote.textContent = 'Loading…';
    try {
      const { entries } = await api('/api/guestbook/admin', undefined, token.value);
      adminNote.textContent = entries.length ? entries.length + ' messages' : 'No messages.';
      for (const entry of entries.sort((a, b) => Number(a.approved) - Number(b.approved))) {
        const row = entryCard(entry);
        const controls = node('div', null, 'actions');
        controls.append(node('small', entry.approved ? 'Published' : 'Pending', 'fine'));
        for (const action of entry.approved ? ['delete'] : ['approve', 'delete']) {
          const button = node('button', action === 'approve' ? 'Approve' : 'Delete', 'btn ghost');
          button.type = 'button';
          button.addEventListener('click', async () => {
            if (action === 'delete' && !confirm('Delete this message?')) return;
            button.disabled = true;
            try {
              await api('/api/guestbook/admin', { id: entry.id, action }, token.value);
              await moderate();
              await loadBook();
            } catch (e) {
              adminNote.textContent = e.message;
              button.disabled = false;
            }
          });
          controls.append(button);
        }
        row.append(controls);
        adminList.append(row);
      }
    } catch (e) {
      adminNote.textContent = e.message || 'Could not load messages.';
    }
  }

  $('guestbookAdminForm').addEventListener('submit', (e) => {
    e.preventDefault();
    moderate();
  });
  admin.addEventListener('toggle', () => {
    if (!admin.open) {
      token.value = '';
      adminList.replaceChildren();
      adminNote.textContent = '';
    }
  });
  book.addEventListener('close', () => {
    admin.open = false;
    token.value = '';
    adminList.replaceChildren();
    adminNote.textContent = '';
  });

  let discordChecked = 0;
  let discordLoading = false;
  async function loadDiscord() {
    if (
      document.body.dataset.page !== 'home' ||
      document.hidden ||
      discordLoading ||
      Date.now() - discordChecked < 300000
    )
      return;
    discordLoading = true;
    discordChecked = Date.now();
    try {
      const data = await api('/api/discord');
      if (
        typeof data.invite === 'string' &&
        /^https:\/\/discord\.gg\/[a-zA-Z0-9_-]+$/.test(data.invite)
      ) {
        $('communityDiscord').href = data.invite;
      }
      const counts = [];
      if (data.available && Number.isSafeInteger(data.online))
        counts.push('~' + data.online + ' online');
      if (data.available && Number.isSafeInteger(data.members))
        counts.push('~' + data.members + ' members');
      $('discordCounts').textContent = counts.length ? counts.join(' · ') : 'join the server';
      if (data.available && typeof data.name === 'string') $('communityDiscord').title = data.name;
    } catch {
      $('discordCounts').textContent = 'join the server';
    } finally {
      discordLoading = false;
    }
  }

  window.addEventListener('ngp:route', loadDiscord);
  document.addEventListener('visibilitychange', loadDiscord);
  setInterval(loadDiscord, 300000);
  loadDiscord();

  // Easter eggs stay local. No reason for a hamster to fuck with someone's playlist.
  let clicks = 0,
    lastClick = 0,
    effectTimer;
  function egg(name, text) {
    let found = [];
    try {
      found = JSON.parse(localStorage.getItem('ngp-eggs') || '[]');
      if (!Array.isArray(found)) found = [];
      if (!found.includes(name)) found.push(name);
      localStorage.setItem('ngp-eggs', JSON.stringify(found));
    } catch {}
    toast(text);
  }

  // Seven taps wake the hamster. A real button means keyboard users can annoy him too.
  $('avatarButton').addEventListener('click', () => {
    const now = Date.now();
    clicks = now - lastClick > 1800 ? 1 : clicks + 1;
    lastClick = now;
    if (clicks >= 7) {
      clicks = 0;
      egg('hamster', 'the hamster is still running.');
      $('profileEgg').classList.add('egg-spin');
      setTimeout(() => $('profileEgg').classList.remove('egg-spin'), 900);
    }
  });

  const konami = [
    'ArrowUp',
    'ArrowUp',
    'ArrowDown',
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight',
    'ArrowLeft',
    'ArrowRight',
    'b',
    'a'
  ];
  let progress = 0;
  document.addEventListener('keydown', (e) => {
    if (
      e.repeat ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      e.defaultPrevented ||
      document.body.dataset.page !== 'home' ||
      !$('enterScreen').hidden ||
      document.querySelector('dialog[open]') ||
      e.target.closest?.('input, textarea, select, button, [contenteditable]')
    )
      return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    progress = key === konami[progress] ? progress + 1 : key === konami[0] ? 1 : 0;
    if (progress === konami.length) {
      progress = 0;
      egg('konami', 'cheat code accepted.');
      document.documentElement.classList.add('egg-retro');
      clearTimeout(effectTimer);
      effectTimer = setTimeout(() => document.documentElement.classList.remove('egg-retro'), 12000);
    }
  });
})();
