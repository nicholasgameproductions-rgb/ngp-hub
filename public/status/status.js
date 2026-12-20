const button = document.getElementById('refresh');
const note = document.getElementById('lastCheck');
document.documentElement.dataset.theme = document.cookie.match(/(?:^|;\s*)ngp_appearance=(light|dark)(?:;|$)/)?.[1] || 'dark';
async function refresh() {
  button.disabled = true;
  note.textContent = 'Checking services…';
  try {
    const response = await fetch('/api/services', {cache:'no-store', signal:AbortSignal.timeout(10000)});
    if (!response.ok) throw Error('Check failed');
    const data = await response.json();
    for (const row of document.querySelectorAll('[data-service]')) {
      const service = data.services.find(s => s.id === row.dataset.service);
      const state = service?.state || 'unknown';
      row.dataset.state = state;
      row.querySelector('span').title = service?.reason || '';
      row.querySelector('span').textContent = (state === 'reachable' ? 'Reachable' : state === 'unavailable' ? 'Unavailable' : 'Unknown') + (Number.isFinite(service?.ms) ? ' · '+service.ms+' ms' : '');
      if (service?.reason) row.querySelector('span').append(' · ' + service.reason);
    }
    const rows = [...document.querySelectorAll('[data-service]')];
    const count = rows.filter(row => row.dataset.state === 'reachable').length;
    note.textContent = count + ' of ' + rows.length + ' reachable · Checked ' + new Date(data.checkedAt).toLocaleTimeString();
  } catch {
    note.textContent = 'Status check unavailable. Try again.';
    for (const row of document.querySelectorAll('[data-service]')) {
      row.dataset.state = 'unknown';
      row.querySelector('span').title = 'Status API could not be reached';
      row.querySelector('span').textContent = 'Unknown';
    }
  } finally {button.disabled = false}
}
button.onclick = refresh;
refresh();
