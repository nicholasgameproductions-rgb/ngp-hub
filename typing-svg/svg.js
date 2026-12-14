// NGP Typing SVG — independent SVG animation renderer.
const clamp = (x, min, max, fallback) => {
  if (x == null || String(x).trim() === '') return fallback;
  const n = Number(x); return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : fallback;
};
const xml = s => String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const color = (s, fallback) => /^(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i.test((s || '').replace(/^#/, '')) ? '#' + s.replace(/^#/, '') : fallback;
const flag = (p, k, fallback = false) => p.has(k) ? /^(true|1|yes)$/i.test(p.get(k)) : fallback;
const splitGraphemes = s => Array.from(new Intl.Segmenter(undefined, {granularity:'grapheme'}).segment(s), v=>v.segment);
const decimals = n => n.toFixed(9).replace(/0+$/, '').replace(/\.$/, '');
function opacity(show, hide, total, loop, permanent) {
  const events = [[0, show === 0 ? 1 : 0]];
  if(show > 0) events.push([show,1]);
  if(!permanent && hide < total) events.push([hide,0]);
  events.push([total, permanent || hide >= total ? 1 : 0]);
  return `<animate attributeName="opacity" dur="${total}ms" calcMode="discrete" keyTimes="${events.map(([t])=>decimals(t/total)).join(';')}" values="${events.map(([,v])=>v).join(';')}" ${loop?'repeatCount="indefinite"':'fill="freeze"'}/>`;
}
export function renderSVG(p) {
  const sep = (p.get('separator') || ';').slice(0,20);
  const raw = (p.get('lines') || 'Nicholas Game Productions;Build something cool.').slice(0,3000);
  const lines = raw.split(sep).filter(s=>s.trim()).slice(0,16).map(s=>splitGraphemes(s).slice(0,100));
  if(!lines.length) lines.push(splitGraphemes('NGP Typing SVG'));
  const count = lines.length;
  const widths = (p.get('width') || '500').split(';').slice(0,16).map(v=>clamp(v,40,2400,500));
  const w = Math.max(...widths), h = clamp(p.get('height'),20,1200,64);
  const size = clamp(p.get('size'),8,160,24), base = clamp(p.get('duration'),100,30000,3500), pause = clamp(p.get('pause'),0,30000,500);
  const delays = (p.get('delay') || '0').split(';').slice(0,16).map(v=>clamp(v,0,30000,0));
  const font = (p.get('font') || 'monospace').slice(0,100).replace(/[^\p{L}\p{N} ,_-]/gu,'') || 'monospace';
  const fg = color(p.get('color'),'#E6EDF3'), bg = color(p.get('background'),'#00000000');
  const spacing = (p.get('letterSpacing') || '').trim();
  const letterSpacing = /^-?\d{1,3}(?:\.\d{1,2})?(?:px|em|rem)?$/.test(spacing) ? spacing : 'normal';
  const center = flag(p,'center'), middle = flag(p,'vCenter',true), loop = flag(p,'repeat',true), multi = flag(p,'multiline');
  const padding = clamp(p.get('padding'),0,100,8), weight = clamp(p.get('weight'),100,900,500);
  const lineHeight = Math.ceil(size*1.3);
  const g = (p.get('groups') || '').split(',').map(Number);
  const groups = g.every(n=>Number.isInteger(n)&&n>0) && g.reduce((a,b)=>a+b,0)===count ? g : multi ? [count] : Array(count).fill(1);
  const longest = Math.max(...widths);
  let cursor=0, index=0; const entries=[];
  for (let gi=0; gi<groups.length; gi++) {
    const group=[];
    for (let row=0; row<groups[gi];row++,index++) {
      const chars=lines[index], width=widths[index]??widths[0];
      const duration=flag(p,'widthSpeed')?Math.max(100,Math.round(base*width/longest)):base;
      cursor += delays[index]??delays[0];
      const start=cursor, typing=Math.max(50,Math.round(duration*.68));
      cursor += duration+pause;
      group.push({chars,start,typing,row,rows:groups[gi]});
    }
    for(const e of group) entries.push({...e,hide:cursor,permanent:!loop && gi===groups.length-1});
  }
  const total=Math.max(cursor,100);
  const content=entries.map(e=>{
    const x=center?w/2:padding;
    const y=middle?(h-(e.rows-1)*lineHeight)/2+e.row*lineHeight:padding+size*.85+e.row*lineHeight;
    const chars=e.chars.map((c,i)=>{
      const show=e.start+Math.round(e.typing*i/e.chars.length);
      return `<tspan opacity="${show===0?1:0}">${xml(c)}${opacity(show,e.hide,total,loop,e.permanent)}</tspan>`;
    }).join('');
    return `<text x="${x}" y="${y}" text-anchor="${center?'middle':'start'}" dominant-baseline="${middle?'central':'auto'}" xml:space="preserve">${chars}</text>`;
  }).join('\n');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${xml(lines.map(x=>x.join('')).join(' / '))}"><title>${xml(lines.map(x=>x.join('')).join(' / '))}</title><rect width="100%" height="100%" fill="${bg}"/><g fill="${fg}" font-family="${xml(font)}" font-size="${size}" font-weight="${weight}" letter-spacing="${letterSpacing}">${content}</g></svg>`;
}
