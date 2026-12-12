(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  let token = '',
    data = null;
  const expanded = new Set();
  const pending = new Set();
  let refreshSeq = 0, badgeRevision = 0;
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
  function badgeChip(badge) {
    const chip = el('span', badge.name);
    chip.className = 'profile-badge';
    if (badge.color) chip.style.setProperty('--badge-color', badge.color);
    return chip;
  }
  function render() {
    if (!data) return;
    const q = $('adminSearch').value.trim().toLowerCase();
    const catalog = data.badgeCatalog || ['Owner', 'Developer', 'Verified', 'Early supporter', 'Contributor'].map(name => ({name, group: 'Badges'}));
    const groups = [...new Set(catalog.map(badge => badge.group))];
    const rows = $('adminRows');
    rows.replaceChildren();
    for (const a of data.accounts.filter(x => x.slug.includes(q))) {
      const row = el('article', '');
      row.className = 'admin-account';
      const header = el('div', '');
      header.className = 'admin-account-head';
      const title = el('a', '@' + a.slug);
      title.href = '/' + encodeURIComponent(a.slug);
      header.append(title, el('small', (a.updated ? 'Published' : 'Unpublished') + ' · ' + a.reports + ' reports'));
      const assigned = new Set(data.badges.filter(x => x.slug === a.slug).map(x => x.badge));
      const current = el('div', '');
      current.className = 'admin-account-badges';
      for (const badge of catalog.filter(x => assigned.has(x.name))) current.append(badgeChip(badge));
      if (!assigned.size) current.append(el('small', 'No badges assigned'));
      const details = el('details', '');
      details.className = 'admin-badge-picker';
      details.open = expanded.has(a.slug);
      details.ontoggle = () => {
        if (details.open) expanded.add(a.slug);
        else expanded.delete(a.slug);
      };
      details.append(el('summary', 'Manage badges · ' + assigned.size));
      for (const group of groups) {
        const field = el('fieldset', '');
        field.append(el('legend', group));
        for (const badge of catalog.filter(x => x.group === group)) {
          const label = el('label', ''), box = document.createElement('input');
          const key = a.slug + ':' + badge.name;
          box.type = 'checkbox';
          box.checked = assigned.has(badge.name);
          box.disabled = pending.has(key);
          box.onchange = async () => {
            const currentToken = token, enabled = box.checked;
            pending.add(key);
            box.disabled = true;
            try {
              await api('badge', { slug: a.slug, badge: badge.name, enabled });
              if (token !== currentToken || !data) return;
              // It's one checkbox. Reloading the whole damn dashboard would be ridiculous.
              badgeRevision++;
              data.badges = data.badges.filter(x => x.slug !== a.slug || x.badge !== badge.name);
              if (enabled) data.badges.push({slug: a.slug, badge: badge.name});
              $('adminStatus').textContent = (enabled ? 'Added ' : 'Removed ') + badge.name + ' · @' + a.slug;
            } catch (e) {
              if (token === currentToken) $('adminStatus').textContent = e.message;
            } finally {
              pending.delete(key);
              if (token === currentToken && data) render();
            }
          };
          label.append(box, badgeChip(badge));
          field.append(label);
        }
        details.append(field);
      }
      row.append(header, current, details);
      rows.append(row);
    }
    for (const report of data.reports.filter(x => !data.accounts.some(a => a.slug === x.slug)))
      rows.append(el('p', report.slug + ' · ' + report.count + ' reports (legacy profile)'));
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
  const services = [
    ['hub','NGP.lol','https://nicholasgp.lol/','ngp-hub'],
    ['connect','NGP Connect','https://chat.nicholasgp.lol/admin/','ngp-connect'],
    ['games','NGP Math','https://math.nicholasgp.lol/','ngpmath'],
    ['client','NGP Client','https://nicholasgp.lol/client/','ngpclientfr'],
    ['typing','Typing SVG','https://ngp-typing-svg.nicholasgameproductions.workers.dev/','ngp-typing-svg']
  ];
  let serviceSeq=0;
  async function serviceOverview(){
    if(!data||!token)return;
    const seq=++serviceSeq,current=token,rows=$('serviceRows');
    $('serviceNote').textContent='Checking services…';
    const selected=new URLSearchParams(location.search).get('service');
    let states=[];
    try{
      const response=await fetch('/api/services',{cache:'no-store',signal:AbortSignal.timeout(12000)});
      if(!response.ok)throw Error('Service checks unavailable');
      states=(await response.json()).services||[];
    }catch{}
    if(seq!==serviceSeq||token!==current||!data)return;
    rows.replaceChildren();
    for(const [id,name,url,repo] of services){
      const row=el('article','');row.className='admin-account';row.id='service-'+id;
      const heading=el('strong',name),status=states.find(s=>s.id===id);
      row.append(heading,el('p',status?.state==='reachable'?'Reachable':status?.state==='unavailable'?'Unavailable':'Unknown'));
      const links=el('nav','');links.className='admin-toolbar';
      for(const [label,href] of [[id==='connect'?'Connect admin':'Open site',url],['Source','https://github.com/nicholasgameproductions-rgb/'+repo],['Builds','https://github.com/nicholasgameproductions-rgb/'+repo+'/actions']]){
        const link=el('a',label);link.href=href;links.append(link);
      }
      row.append(links);rows.append(row);
    }
    $('serviceNote').textContent=states.length?'Service checks loaded.':'Service checks unavailable.';
    if(services.some(s=>s[0]===selected))$('service-'+selected).scrollIntoView({block:'nearest'});
  }
  $('serviceRefresh').onclick=serviceOverview;
  $('refreshCommentReports').onclick = commentReports;
  async function refresh() {
    try {
      const current = token, seq = ++refreshSeq, revision = badgeRevision;
      const result = await api('list');
      if (!current || token !== current || seq !== refreshSeq) return;
      // An older list response must not undo a badge we just saved.
      if (revision !== badgeRevision && data) result.badges = data.badges;
      data = result;
      $('adminData').hidden = false;
      $('adminLogin').hidden = true;
      $('adminStatus').textContent = data.accounts.length + ' accounts';
      render();
      void commentReports();
      void serviceOverview();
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
    expanded.clear();
    refreshSeq++;
    serviceSeq++;
    $('serviceRows').replaceChildren();
    $('serviceNote').textContent='';
    $('adminRows').replaceChildren();
    $('adminDiscord').replaceChildren();
    $('adminCommentReports').replaceChildren();
    $('adminDiscordStatus').textContent = '';
    $('adminData').hidden = true;
    $('adminLogin').hidden = false;
    $('adminStatus').textContent = 'Locked';
  };
})();
