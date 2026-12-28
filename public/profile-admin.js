(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  let token = '',
    data = null;
  const expanded = new Set();
  const pending = new Set();
  let refreshSeq = 0, badgeRevision = 0, authEpoch = 0;
  let view='overview',guestEntries=[],guestSeq=0,detailSeq=0;
  const initialView = new URLSearchParams(location.search).get('service');
  const views={overview:['Control Center','Manage your services, communities and deployments in one place.'],connect:['Connect','Chat service availability and Founder administration.'],ai:['NGP AI','Model service readiness and private workspace administration.'],accounts:['Accounts & badges','Search profiles and manage cosmetic badges.'],reports:['Reports','Review profile and comment reports.'],guestbook:['Guestbook','Approve or remove public guestbook entries.'],discord:['Discord','Manage the homepage presence connection.'],games:['Games','Catalog and deployment diagnostics.'],client:['Minecraft client','JS and WASM launcher diagnostics.'],typing:['Typing SVG','Image generator diagnostics.']};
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
    if (!r.ok) throw Object.assign(Error(d.error || 'Unavailable'), {status:r.status});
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
    const filter=$('accountFilter').value;
    const matches=data.accounts.filter(x=>x.slug.includes(q)&&(filter==='all'||(filter==='published'&&x.updated)||(filter==='unpublished'&&!x.updated)||(filter==='reported'&&x.reports>0)));
    $('accountCount').textContent=matches.length+' of '+data.accounts.length+' loaded';
    for (const a of matches) {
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
    if (!matches.length) rows.append(el('p','No matching accounts.'));
    renderMetrics();
  }
  async function commentReports() {
    const current = token, epoch=authEpoch;
    const out = $('adminCommentReports');
    try {
      const d = await api('comment-reports');
      if (current !== token || epoch!==authEpoch || !token) return;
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
            if (current !== token || epoch!==authEpoch || !token) return;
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
    ['connect','NGP Connect','https://chat.nicholasgp.lol/','ngp-connect'],
    ['ai','NGP AI','https://ai.nicholasgp.lol/','ngp-ai'],
    ['games','NGP Math','https://math.nicholasgp.lol/','ngpmath'],
    ['client','NGP Client','https://nicholasgp.lol/client/','ngpclientfr'],
    ['typing','Typing SVG','https://nicholasgp.lol/typingsvg/','ngp-typing-svg']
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
      const row=el('article','');row.className='admin-account control-service';row.id='service-'+id;
      const heading=el('strong',name),status=states.find(s=>s.id===id);
      const health=el('span',status?.state==='reachable'?'Reachable'+(Number.isFinite(status.ms)?' · '+status.ms+' ms':''):status?.state==='unavailable'?'Unavailable':'Unknown');health.className='service-state';health.dataset.state=status?.state||'unknown';if(status?.reason)health.title=status.reason;
      const line=el('div','');line.className='service-line';line.append(heading,health);row.append(line);
      const links=el('nav','');links.className='admin-toolbar';
      const admin=el('button',id==='hub'?'Manage accounts':'Service controls');admin.type='button';admin.onclick=()=>selectView(id==='hub'?'accounts':id);links.append(admin);
      for(const [label,href] of [['Open site',url],['Source','https://github.com/nicholasgameproductions-rgb/'+repo],['Builds','https://github.com/nicholasgameproductions-rgb/'+repo+'/actions']]){
        const link=el('a',label);link.href=href;links.append(link);
      }
      row.append(links);rows.append(row);
    }
    $('serviceNote').textContent=states.length?'Service checks loaded. Unknown means the check failed, not that the site is down.':'Status API could not be reached; site availability has not been determined.';
    // The service query selects a real section on sign-in, rather than scrolling a long page.
  }
  function metric(label,value){const card=el('div','');card.className='admin-metric';card.append(el('span',label),el('strong',String(value)));return card}
  function renderMetrics(){
    if(!data)return;
    $('adminMetrics').replaceChildren(metric('Accounts loaded',data.accounts.length),metric('Published profiles',data.accounts.filter(x=>x.updated).length),metric('Assigned badges',data.badges.length),metric('Reported profiles',data.reports.length));
    const list=$('profileReports');list.replaceChildren();
    for(const report of data.reports){const row=el('div','');row.className='service-line';const link=el('a','@'+report.slug);link.href='/'+encodeURIComponent(report.slug);row.append(link,el('span',report.count+' reports'));list.append(row)}
    if(!list.children.length)list.append(el('p','No profile reports.'));
  }
  async function guestAPI(body){
    const response=await fetch('/api/guestbook/admin',{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,cache:'no-store'});
    const result=await response.json();if(!response.ok)throw Error(result.error||'Guestbook unavailable');return result;
  }
  function renderGuest(){
    const rows=$('guestRows'),filter=$('guestFilter').value;
    rows.replaceChildren();
    for(const entry of guestEntries.filter(e=>filter==='all'||(filter==='approved'?e.approved:!e.approved))){
      const row=el('article','');row.className='admin-comment';
      row.append(el('strong',entry.name),el('small',' · '+(entry.approved?'Approved':'Pending')+' · '+new Date(entry.time).toLocaleString()),el('p',entry.message));
      for(const [label,action] of (entry.approved?[['Delete','delete']]:[['Approve','approve'],['Delete','delete']])){
        const b=el('button',label);if(action==='delete')b.className='danger';
        b.onclick=async()=>{if(!token||!data)return;if(action==='delete'&&!confirm('Delete this guestbook entry?'))return;const epoch=authEpoch;b.disabled=true;try{await guestAPI({id:entry.id,action});if(epoch===authEpoch)await loadGuest()}catch(e){if(epoch===authEpoch)$('guestStatus').textContent=e.message}finally{b.disabled=false}};
        row.append(b);
      }rows.append(row);
    }if(!rows.children.length)rows.append(el('p','No matching entries.'));
  }
  async function loadGuest(){
    if(!token||!data)return;
    const seq=++guestSeq,epoch=authEpoch;$('guestStatus').textContent='Loading…';
    try{const d=await guestAPI();if(seq!==guestSeq||epoch!==authEpoch)return;guestEntries=d.entries||[];$('guestStatus').textContent=guestEntries.filter(x=>!x.approved).length+' pending';renderGuest()}catch(e){if(seq===guestSeq&&epoch===authEpoch)$('guestStatus').textContent=e.message}
  }
  const maintenance={
    connect:[['Open Founder dashboard','https://chat.nicholasgp.lol/?admin=1'],['Open chat','https://chat.nicholasgp.lol/']],
    ai:[['Open AI admin','https://ai.nicholasgp.lol/?admin=1'],['Open AI workspace','https://ai.nicholasgp.lol/']],
    games:[['Open game library','https://math.nicholasgp.lol/'],['Public catalog','https://math.nicholasgp.lol/catalog.json']],
    client:[['Launch WASM','/client/wasm/'],['Launch JS','/client/js/'],['Client CDN','https://nicholasgameproductions-rgb.github.io/ngpclientfr/']],
    typing:[['Open editor','https://nicholasgp.lol/typingsvg/'],['SVG sample','https://nicholasgp.lol/typingsvg/api?lines=NGP'],['GIF sample','https://nicholasgp.lol/typingsvg/typing.gif?lines=NGP']]
  };
  async function detail(){
    if(!token||!data||!maintenance[view])return;
    const service=view,seq=++detailSeq,epoch=authEpoch;
    const entry=services.find(x=>x[0]===service);
    $('serviceTitle').textContent=entry[1];$('detailStatus').textContent='Checking…';
    $('detailMetrics').replaceChildren();$('detailChecks').replaceChildren();$('detailLinks').replaceChildren();
    for(const [label,href] of [...maintenance[service],['Source','https://github.com/nicholasgameproductions-rgb/'+entry[3]],['Builds','https://github.com/nicholasgameproductions-rgb/'+entry[3]+'/actions']]){const link=el('a',label);link.href=href;$('detailLinks').append(link)}
    try{
      const response=await fetch('/api/services/detail?service='+service,{cache:'no-store'});
      if(!response.ok)throw Error('Diagnostics unavailable');
      const result=await response.json();
      if(seq!==detailSeq||epoch!==authEpoch||view!==service)return;
      for(const x of result.metrics||[])$('detailMetrics').append(metric(x.label,x.value));
      for(const check of result.checks||[]){const row=el('div','');row.className='service-line';const status=el('span',check.state+(Number.isFinite(check.ms)?' · '+check.ms+' ms':''));status.className='service-state';status.dataset.state=check.state;if(check.reason)status.title=check.reason;row.append(el('strong',check.label),status);$('detailChecks').append(row)}
      $('detailStatus').textContent='Checked '+new Date(result.checkedAt).toLocaleString()+' · public endpoint checks';
      if(service==='connect'||service==='ai')$('detailChecks').append(el('p',service==='connect'?'Founder management opens in Connect and requires your Founder account.':'Private budget and provider diagnostics open in NGP AI and require its workspace access key.'));
    }catch(e){if(seq===detailSeq&&epoch===authEpoch&&view===service)$('detailStatus').textContent=e.message}
  }
  function selectView(next){
    if(!data||!token||!Object.hasOwn(views,next))return;
    view=next;detailSeq++;$('adminTitle').textContent=views[next][0];$('adminCrumb').textContent=views[next][0];$('adminDescription').textContent=views[next][1];
    for(const b of document.querySelectorAll('[data-view]')){if(b.dataset.view===next)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')}
    for(const p of document.querySelectorAll('[data-panel]'))p.hidden=p.dataset.panel!==(maintenance[next]?'service':next);
    if(next==='guestbook')void loadGuest();
    if(next==='reports')void commentReports();
    if(maintenance[next])void detail();
  }
  for(const b of document.querySelectorAll('[data-view]'))b.onclick=()=>selectView(b.dataset.view);
  $('guestRefresh').onclick=loadGuest;$('guestFilter').onchange=renderGuest;$('detailRefresh').onclick=detail;$('accountFilter').onchange=render;
  $('serviceRefresh').onclick=serviceOverview;
  $('refreshCommentReports').onclick = commentReports;
  async function refresh() {
    try {
      const current = token, seq = ++refreshSeq, revision = badgeRevision;
      const result = await api('list');
      if (!current || token !== current || seq !== refreshSeq) return;
      // An older list response must not undo a badge we just saved.
      if (revision !== badgeRevision && data) result.badges = data.badges;
      const first=!data;
      data = result;
      $('adminData').hidden = false;
      $('loginView').hidden = true;
      if(first)selectView(Object.hasOwn(views,initialView)?initialView:'overview');
      $('adminStatus').textContent = data.accounts.length + ' accounts';
      render();
      void commentReports();
      void serviceOverview();
      if (!$('adminDiscord').children.length) {
        try {
          const d = await api('discord/status');
          if(current!==token||seq!==refreshSeq||!data)return;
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
    authEpoch++;
    token = $('adminToken').value;
    $('adminToken').value = '';
    void refresh();
  };
  $('adminRefresh').onclick = ()=>{if(view==='guestbook')void loadGuest();else if(maintenance[view])void detail();else void refresh()};
  $('adminSearch').oninput = () => {
    if (data) render();
  };
  function lock() {
    authEpoch++;guestSeq++;detailSeq++;guestEntries=[];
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
    for(const id of ['guestRows','detailMetrics','detailChecks','detailLinks','adminMetrics','profileReports'])$(id).replaceChildren();
    for(const id of ['guestStatus','detailStatus','accountCount'])$(id).textContent='';
    $('adminSearch').value='';$('adminToken').value='';
    $('adminData').hidden = true;
    $('loginView').hidden = false;
    $('adminStatus').textContent = 'Locked';
  }
  $('adminLock').onclick=lock;
  window.addEventListener('pagehide',lock);
  const notice=$('adminStatus');new MutationObserver(()=>{notice.hidden=!notice.textContent}).observe(notice,{childList:true,characterData:true,subtree:true});
})();
