(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const base = '/api/account/features/';
  let me = '',
    slug = '',
    publicSeq = 0,
    thread = null;
  const el = (tag, text = '', cls = '') => {
    const node = document.createElement(tag);
    node.textContent = text;
    if (cls) node.className = cls;
    return node;
  };
  async function request(url, body) {
    const r = await fetch(url, {
      method: body === undefined ? 'GET' : 'POST',
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
      signal: AbortSignal.timeout(10000)
    });
    const d = await r.json();
    if (!r.ok) throw Error(d.error || 'Request failed');
    return d;
  }
  const api = (op, data) => request(base + op, data);
  const profile = (id, op, data) =>
    request('/api/profiles/' + encodeURIComponent(id) + '/' + op, data);
  function button(text, fn, error) {
    const b = el('button', text);
    b.type = 'button';
    b.onclick = async () => {
      b.disabled = true;
      try {
        await fn();
      } catch (e) {
        error.textContent = e.message;
      } finally {
        b.disabled = false;
      }
    };
    return b;
  }
  function field(label, input) {
    const l = el('label', label);
    l.append(input);
    return l;
  }
  function input(type, value = '', max = 100) {
    const i = el('input');
    i.type = type;
    i.value = value;
    i.maxLength = max;
    return i;
  }

  let visibleWidgets = [];
  function tickWidgets() {
    for (const { widget, value } of visibleWidgets) {
      if (widget.type === 'clock') {
        value.textContent = new Intl.DateTimeFormat(undefined, {
          timeZone: widget.zone,
          hour: 'numeric',
          minute: '2-digit',
          second: '2-digit'
        }).format(new Date());
      } else if (widget.type === 'countdown') {
        const seconds = Math.max(0, Math.ceil((widget.at - Date.now()) / 1000));
        const days = Math.floor(seconds / 86400);
        const hours = Math.floor(seconds / 3600) % 24;
        const mins = Math.floor(seconds / 60) % 60;
        value.textContent = seconds
          ? (days ? days + 'd ' : '') + hours + 'h ' + mins + 'm ' + (seconds % 60) + 's'
          : 'Now';
      } else value.textContent = widget.value;
    }
  }
  function renderWidgets(widgets) {
    const box = $('profileWidgets');
    box.replaceChildren();
    visibleWidgets = widgets.map((widget) => {
      const item = el('div', '', 'profile-widget');
      const value = el('strong');
      item.append(el('small', widget.label), value);
      if (widget.type === 'clock') item.append(el('span', widget.zone));
      box.append(item);
      return { widget, value };
    });
    box.hidden = !visibleWidgets.length;
    tickWidgets();
  }
  function renderComments(data, target) {
    $('profileComments').hidden = !data.enabled;
    $('commentCount').textContent = data.comments.length ? '· ' + data.comments.length : '';
    $('commentForm').hidden = !data.canPost;
    const list = $('commentRows'),
      status = $('commentStatus');
    list.replaceChildren();
    if (!data.comments.length) list.append(el('p', 'No comments yet.', 'muted'));
    for (const comment of data.comments) {
      const row = el('article', '', 'comment-row');
      const head = el('div', '', 'comment-head');
      const author = el('a', '@' + comment.author);
      author.href = '/' + encodeURIComponent(comment.author);
      head.append(author, el('time', new Date(comment.created).toLocaleDateString()));
      row.append(head, el('p', comment.body, 'community-text'));
      const actions = el('div', '', 'comment-actions');
      if (comment.canDelete)
        actions.append(
          button(
            'Delete',
            async () => {
              if (!confirm('Delete this comment?')) return;
              await profile(target, 'comments', { action: 'delete', id: comment.id });
              await refreshPublic();
            },
            status
          )
        );
      if (comment.canReport)
        actions.append(
          button(
            'Report',
            async () => {
              await profile(target, 'comments', { action: 'report', id: comment.id });
              status.textContent = 'Reported.';
            },
            status
          )
        );
      if (me && me === target && comment.author !== me)
        actions.append(
          button(
            'Block',
            async () => {
              if (!confirm('Block @' + comment.author + '?')) return;
              await api('blocks', { action: 'add', username: comment.author });
              await refreshPublic();
            },
            status
          )
        );
      row.append(actions);
      list.append(row);
    }
    if (!me) status.textContent = 'Sign in to leave a comment.';
    else if (!data.canPost) status.textContent = 'Comments unavailable.';
    else if (
      status.textContent === 'Sign in to leave a comment.' ||
      status.textContent === 'Comments unavailable.'
    )
      status.textContent = '';
  }
  async function refreshPublic() {
    if (!slug) return;
    const target = slug,
      user = me,
      seq = ++publicSeq;
    try {
      const [w, c] = await Promise.all([profile(target, 'widgets'), profile(target, 'comments')]);
      if (seq !== publicSeq || target !== slug || user !== me) return;
      renderWidgets(w.widgets);
      renderComments(c, target);
    } catch {}
  }
  $('commentForm').onsubmit = async (e) => {
    e.preventDefault();
    const target = slug,
      body = $('commentBody'),
      status = $('commentStatus'),
      submit = e.currentTarget.querySelector('button');
    if (!target || !me) return;
    submit.disabled = true;
    try {
      await profile(target, 'comments', { action: 'post', body: body.value });
      body.value = '';
      status.textContent = 'Posted.';
      await refreshPublic();
    } catch (e) {
      status.textContent = e.message;
    } finally {
      submit.disabled = false;
    }
  };

  function widgetEditor(content, status, data) {
    const fields = [
      ['clock', 'Clock', 'zone', 'America/Chicago', 'IANA time zone'],
      ['countdown', 'Countdown', 'at', '', 'Date and time'],
      ['favorite', 'Favorite', 'value', '', 'Song or text']
    ].map(([type, name, key, fallback, description]) => {
      const existing = data.widgets.find((w) => w.type === type);
      const box = el('section', '', 'widget-editor');
      const enabled = input('checkbox');
      enabled.checked = Boolean(existing);
      const toggle = el('label', '', 'feature-check');
      toggle.append(enabled, document.createTextNode(name));
      const label = input('text', existing?.label || name, 40);
      let value = existing?.[key] ?? fallback;
      if (type === 'countdown' && value) {
        const date = new Date(value);
        value = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
          .toISOString()
          .slice(0, 16);
      }
      const setting = input(
        type === 'countdown' ? 'datetime-local' : 'text',
        value,
        type === 'clock' ? 64 : 100
      );
      box.append(toggle, field('Label', label), field(description, setting));
      content.append(box);
      const sync = () => {
        label.disabled = setting.disabled = !enabled.checked;
      };
      enabled.onchange = sync;
      sync();
      return { type, key, enabled, label, setting };
    });
    content.append(
      button(
        'Save widgets',
        async () => {
          const widgets = fields
            .filter((f) => f.enabled.checked)
            .map((f) => ({
              type: f.type,
              label: f.label.value.trim(),
              [f.key]:
                f.type === 'countdown'
                  ? new Date(f.setting.value).getTime()
                  : f.setting.value.trim()
            }));
          await api('widgets', { widgets });
          status.textContent = 'Saved.';
          await refreshPublic();
        },
        status
      )
    );
  }
  function inbox(content, status, data, open) {
    if (!data.friends.length)
      content.append(el('p', 'Add friends to start a conversation.', 'muted'));
    for (const friend of data.friends) {
      const row = el('div', '', 'inbox-row');
      const text = el('span', '@' + friend.username);
      row.append(
        text,
        button(
          friend.unread ? friend.unread + ' unread' : 'Message',
          () => open(friend.username),
          status
        )
      );
      content.append(row);
    }
    content.append(
      el('p', 'Messages are stored for up to 30 days. They are not end-to-end encrypted.', 'muted')
    );
  }
  async function openThread(other, content, status, back) {
    const state = { other, content, status, user: me, busy: false, last: 0 };
    thread = state;
    content.replaceChildren();
    const header = el('div', '', 'dm-header');
    header.append(
      button(
        'Back',
        () => {
          thread = null;
          return back();
        },
        status
      ),
      el('strong', '@' + other),
      button(
        'Block',
        async () => {
          if (!confirm('Block @' + other + '?')) return;
          await api('blocks', { action: 'add', username: other });
          thread = null;
          await back();
        },
        status
      )
    );
    const list = el('div', '', 'dm-list');
    list.setAttribute('role', 'log');
    list.setAttribute('aria-live', 'polite');
    const form = el('form', '', 'dm-compose'),
      body = el('textarea');
    body.maxLength = 1000;
    body.required = true;
    body.placeholder = 'Message @' + other;
    body.setAttribute('aria-label', 'Message');
    const send = el('button', 'Send');
    send.type = 'submit';
    form.append(body, send);
    const older = button(
      'Load earlier messages',
      async () => {
        if (!state.first) return;
        const d = await api(
          'messages?with=' + encodeURIComponent(other) + '&before=' + state.first
        );
        if (thread !== state) return;
        if (!d.messages.length) {
          older.hidden = true;
          return;
        }
        const top = list.scrollHeight;
        const fragment = document.createDocumentFragment();
        for (const m of d.messages) fragment.append(messageRow(m, state.user));
        list.prepend(fragment);
        list.scrollTop += list.scrollHeight - top;
        state.first = d.messages[0].id;
        older.hidden = d.messages.length < 50;
      },
      status
    );
    older.hidden = true;
    content.append(header, older, list, form);
    Object.assign(state, { list, older });
    form.onsubmit = async (e) => {
      e.preventDefault();
      send.disabled = true;
      try {
        await api('messages', { username: other, action: 'send', body: body.value });
        if (thread === state) {
          body.value = '';
          await refreshThread(state);
        }
      } catch (e) {
        status.textContent = e.message;
      } finally {
        send.disabled = false;
      }
    };
    await refreshThread(state);
  }
  function messageRow(message, user) {
    const row = el('div', '', 'dm-message' + (message.sender === user ? ' mine' : ''));
    row.append(
      el('small', message.sender === user ? 'You' : '@' + message.sender),
      el('p', message.body, 'community-text'),
      el('time', new Date(message.created).toLocaleString())
    );
    row.dataset.messageId = String(message.id);
    return row;
  }
  async function refreshThread(state) {
    if (
      !state ||
      thread !== state ||
      state.busy ||
      !state.content.isConnected ||
      !state.list.isConnected ||
      state.user !== me ||
      !$('featureDialog').open ||
      document.hidden
    )
      return;
    state.busy = true;
    try {
      const d = await api('messages?with=' + encodeURIComponent(state.other));
      if (thread !== state || !state.list.isConnected || state.user !== me) return;
      const nearBottom =
        state.list.scrollHeight - state.list.scrollTop - state.list.clientHeight < 70;
      if (!state.first && d.messages.length) {
        state.first = d.messages[0].id;
        state.older.hidden = d.messages.length < 50;
      }
      for (const m of d.messages)
        if (m.id > state.last) {
          state.list.append(messageRow(m, state.user));
          state.last = m.id;
        }
      if (nearBottom || !state.loaded) state.list.scrollTop = state.list.scrollHeight;
      state.loaded = true;
      if (state.last && d.messages.some((m) => m.sender !== me && !m.seen))
        await api('messages', { username: state.other, action: 'read', through: state.last });
    } catch (e) {
      if (thread === state) state.status.textContent = e.message;
    } finally {
      state.busy = false;
    }
  }
  window.ngpCommunity = {
    async show(tab, content, status, data, show) {
      thread = null;
      if (tab === 'widgets') widgetEditor(content, status, data);
      if (tab === 'inbox')
        inbox(content, status, data, (other) =>
          openThread(other, content, status, () => show('inbox'))
        );
      if (tab === 'comment-settings') {
        const checkbox = input('checkbox');
        checkbox.checked = data.enabled;
        const label = el('label', '', 'feature-check');
        label.append(checkbox, document.createTextNode('Allow instant profile comments'));
        content.append(
          label,
          el(
            'p',
            'Comments appear immediately. You can delete, report or block users afterward.',
            'muted'
          ),
          button(
            'Save',
            async () => {
              await api('comment-settings', { enabled: checkbox.checked });
              status.textContent = 'Saved.';
              await refreshPublic();
            },
            status
          )
        );
      }
      if (tab === 'blocks') {
        const username = input('text', '', 24);
        username.placeholder = 'Username';
        content.append(
          username,
          button(
            'Block user',
            async () => {
              await api('blocks', {
                action: 'add',
                username: username.value.trim().toLowerCase().replace(/^@/, '')
              });
              await show('blocks');
              await refreshPublic();
            },
            status
          )
        );
        for (const user of data.blocked) {
          const row = el('div', '', 'inbox-row');
          row.append(
            el('span', '@' + user),
            button(
              'Unblock',
              async () => {
                await api('blocks', { action: 'remove', username: user });
                await show('blocks');
                await refreshPublic();
              },
              status
            )
          );
          content.append(row);
        }
      }
    },
    openThread,
    clearThread() {
      thread = null;
    }
  };
  document.addEventListener('ngp-account', (e) => {
    me = e.detail.username || '';
    thread = null;
    publicSeq++;
    $('commentBody').value = '';
    $('commentForm').hidden = true;
    void refreshPublic();
  });
  document.addEventListener('ngp-profile-ready', (e) => {
    slug = e.detail.slug || '';
    void refreshPublic();
  });
  $('featureDialog').addEventListener('close', () => {
    thread = null;
  });
  setInterval(tickWidgets, 1000);
  setInterval(() => {
    if (!document.hidden) {
      void refreshPublic();
    }
  }, 30000);
  setInterval(() => void refreshThread(thread), 12000);
})();
