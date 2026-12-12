(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  let token = '',
    data = null;
  const badges = ['Owner', 'Developer', 'Verified', 'Early supporter', 'Contributor'];
  async function api(op, body) {
    const r = await fetch('/api/account/features/admin/' + op, {
      method: body ? 'POST' : 'GET',
      headers: {
        Authorization: 'Bearer ' + token,
        ...(body ? { 'Content-Type': 'application/json' } : {})
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store'
    });
    const d = await r.json();
    if (!r.ok) throw Error(d.error || 'Unavailable');
    return d;
  }
  function el(tag, text) {
    const e = document.createElement(tag);
    e.textContent = text;
    return e;
  }
  function render() {
    const q = $('adminSearch').value.toLowerCase();
    $('adminRows').replaceChildren();
    for (const a of data.accounts.filter((x) => x.slug.includes(q))) {
      const row = el('article', '');
      row.className = 'feature-row';
      const title = el('a', '@' + a.slug);
      title.href = '/' + encodeURIComponent(a.slug);
      row.append(
        title,
        el('small', (a.updated ? 'Published' : 'Unpublished') + ' · ' + a.reports + ' reports')
      );
      for (const badge of badges) {
        const label = el('label', ' ' + badge),
          box = document.createElement('input');
        box.type = 'checkbox';
        box.checked = data.badges.some((x) => x.slug === a.slug && x.badge === badge);
        box.onchange = async () => {
          box.disabled = true;
          try {
            await api('badge', { slug: a.slug, badge, enabled: box.checked });
            await refresh();
          } catch (e) {
            box.checked = !box.checked;
            $('adminStatus').textContent = e.message;
          } finally {
            box.disabled = false;
          }
        };
        label.prepend(box);
        row.append(label);
      }
      $('adminRows').append(row);
    }
    for (const report of data.reports.filter((x) => !data.accounts.some((a) => a.slug === x.slug)))
      $('adminRows').append(
        el('p', report.slug + ' · ' + report.count + ' reports (legacy profile)')
      );
  }
  async function commentReports() {
    const current = token;
    const out = $('adminCommentReports');
    try {
      const d = await api('comment-reports');
      if (current !== token || !token) return;
      out.replaceChildren();
      if (!d.reports.length) out.append(el('p', 'No reported comments.'));
      for (const c of d.reports) {
        const row = el('article', '');
        row.className = 'admin-comment';
        row.append(
          el('strong', '@' + c.author + ' on @' + c.profile + ' · ' + c.reports + ' reports'),
          el('p', c.body)
        );
        for (const [label, action] of [
          ['Dismiss reports', 'dismiss'],
          ['Delete comment', 'remove']
        ]) {
          const b = el('button', label);
          b.type = 'button';
          b.onclick = async () => {
            if (current !== token || !token) return;
            if (action === 'remove' && !confirm('Delete this comment?')) return;
            b.disabled = true;
            try {
              await api('comment-reports', { id: c.id, action });
              await commentReports();
            } catch (e) {
              $('adminStatus').textContent = e.message;
            } finally {
              b.disabled = false;
            }
          };
          row.append(b);
        }
        out.append(row);
      }
    } catch (e) {
      if (current === token && token) out.textContent = e.message;
    }
  }
  $('refreshCommentReports').onclick = commentReports;
  async function refresh() {
    try {
      data = await api('list');
      $('adminData').hidden = false;
      $('adminLogin').hidden = true;
      $('adminStatus').textContent = data.accounts.length + ' accounts';
      render();
      void commentReports();
      if (!$('adminDiscord').children.length) {
        try {
          const d = await api('discord/status');
          window.ngpDiscordLink.render(
            $('adminDiscord'),
            $('adminDiscordStatus'),
            (op) => api('discord/' + op),
            (op, x) => api('discord/' + op, x),
            d
          );
        } catch (e) {
          $('adminDiscordStatus').textContent = e.message;
        }
      }
    } catch (e) {
      $('adminStatus').textContent = e.message;
    }
  }
  $('adminLogin').onsubmit = (e) => {
    e.preventDefault();
    token = $('adminToken').value;
    $('adminToken').value = '';
    void refresh();
  };
  $('adminRefresh').onclick = refresh;
  $('adminSearch').oninput = () => {
    if (data) render();
  };
  $('adminLock').onclick = () => {
    token = '';
    data = null;
    $('adminRows').replaceChildren();
    $('adminDiscord').replaceChildren();
    $('adminCommentReports').replaceChildren();
    $('adminDiscordStatus').textContent = '';
    $('adminData').hidden = true;
    $('adminLogin').hidden = false;
    $('adminStatus').textContent = 'Locked';
  };
})();
