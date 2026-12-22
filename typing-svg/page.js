export const page = String.raw`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#171719">
<title>Typing SVG / NGP</title>
<link rel="canonical" href="https://nicholasgp.lol/typingsvg">
<link rel="icon" href="/typingsvg/icon.svg" type="image/svg+xml">
<style>
:root{color-scheme:dark;--bg:#141416;--panel:#19191b;--input:#111113;--line:#303034;--text:#e8e8e9;--muted:#a2a2a8;--accent:#d9c8d2;--mono:ui-monospace,SFMono-Regular,Consolas,"Liberation Mono",monospace;font:14px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
*{box-sizing:border-box}body{margin:0;color:var(--text);background:var(--bg)}a{color:inherit;text-decoration:none}a:hover{text-decoration:underline}button,input,select,textarea{font:inherit;color:inherit}button,a,input,select,textarea{outline-offset:3px}button:focus-visible,a:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible{outline:2px solid var(--accent)}
.top{border-bottom:1px solid var(--line);background:var(--panel)}.top-inner{max-width:1160px;margin:auto;min-height:56px;padding:0 24px;display:flex;align-items:center;gap:14px}.brand{font-weight:650;letter-spacing:-.025em}.slash,.top-links{color:var(--muted)}.top-links{margin-left:auto;display:flex;gap:18px;font-size:13px}.current{font-weight:550}
main{max-width:1160px;margin:0 auto;padding:30px 24px 48px}h1{font-size:25px;font-weight:620;letter-spacing:-.035em;line-height:1.25;margin:0 0 4px}.intro{margin:0 0 24px;color:var(--muted);font-size:13px}
.workspace{display:grid;grid-template-columns:minmax(300px,380px) minmax(0,1fr);border:1px solid var(--line);background:var(--panel);border-radius:6px;overflow:clip;align-items:start}.editor{border-right:1px solid var(--line);min-width:0}.section{padding:17px 18px;border-bottom:1px solid var(--line)}.section:last-child{border:0}.section-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}h2,h3{font-size:13px;font-weight:600;margin:0}.quiet{color:var(--muted);font-size:12px}.grid{display:grid;grid-template-columns:1fr 1fr;gap:11px 12px}.wide{grid-column:1/-1}
label.field{display:grid;gap:5px;color:var(--muted);font-size:12px;min-width:0}input:not([type=checkbox]),select,textarea{width:100%;min-width:0;border:1px solid #38383d;border-radius:4px;background:var(--input);padding:7px 9px;min-height:34px;color:var(--text)}textarea{resize:vertical;font-family:var(--mono);line-height:1.65;font-size:13px}#lines{min-height:126px}input[type=number]{font-variant-numeric:tabular-nums}input[type=checkbox]{accent-color:var(--accent);margin:0}.checks{display:grid;grid-template-columns:1fr 1fr;gap:11px 8px}.checks label{display:flex;align-items:center;gap:8px;font-size:13px;color:var(--text)}
button,.button{border:1px solid #3b3b40;background:#242427;border-radius:4px;color:var(--text);padding:6px 11px;min-height:32px;cursor:pointer;font-size:12px;font-weight:550;white-space:nowrap}button:hover,.button:hover{background:#303034;border-color:#56565d;text-decoration:none}button:disabled{opacity:.5;cursor:wait}.primary{background:#e2d9df;border-color:#e2d9df;color:#201d20}.primary:hover{background:#f1e8ed;border-color:#f1e8ed}.plain{background:none;border-color:transparent;color:var(--muted)}.plain:hover{color:var(--text)}.actions{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
.result{min-width:0;position:sticky;top:0;align-self:start}.result .section{padding:17px 20px}.result .section-head{min-height:32px}.mode{display:flex;gap:0}.mode button{border-radius:0;min-width:47px;background:var(--input);color:var(--muted)}.mode button:first-child{border-radius:4px 0 0 4px}.mode button:last-child{border-radius:0 4px 4px 0;border-left:0}.mode button[aria-pressed=true]{background:#303034;color:var(--text)}
.preview{min-height:254px;display:grid;place-items:center;padding:26px 16px;overflow:auto;border:1px solid var(--line);border-radius:4px;background-color:#0e1013;background-image:linear-gradient(45deg,#15171a 25%,transparent 25%),linear-gradient(-45deg,#15171a 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#15171a 75%),linear-gradient(-45deg,transparent 75%,#15171a 75%);background-size:20px 20px;background-position:0 0,0 10px,10px -10px,-10px 0}.preview img{display:block;max-width:100%;height:auto}.preview img[hidden]{display:none}.preview-note{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-top:10px;min-height:18px;color:var(--muted);font-size:12px}#previewState[data-error=true]{color:#e4a1a1}.export-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:9px}.export-head select{width:auto;max-width:100%;font-size:12px}.output{font-size:12px;min-height:104px;word-break:break-all}.export-actions{margin-top:9px}.status{min-height:18px;margin:10px 0 0;color:var(--muted);font-size:12px}.status[data-error=true]{color:#e4a1a1}.help{font-size:12px;color:var(--muted);margin:0;line-height:1.6}.help code{font-family:var(--mono);color:var(--text)}footer{max-width:1160px;margin:auto;padding:0 24px 22px;color:var(--muted);font-size:12px;display:flex;gap:14px}
@media(max-width:760px){.top-inner{padding:0 15px;gap:9px}.top-links{gap:12px}main{padding:22px 14px 30px}.workspace{grid-template-columns:minmax(0,1fr)}.editor{border-right:0;border-bottom:1px solid var(--line)}.result{position:static}.preview{min-height:185px}.section,.result .section{padding:15px}.export-head{flex-wrap:wrap}footer{padding:0 14px 18px}}
label.field,.help,.checks label,.preview-note,.status{font-size:14px}
@media(max-width:760px){input:not([type=checkbox]),select,textarea{font-size:16px}.actions button{min-height:40px}}
 .jump-editor{display:none}
.color-input{position:relative;min-width:0}
.color-input input[type=text]{padding-right:38px}
.color-input input[type=color]{position:absolute;right:4px;top:50%;transform:translateY(-50%);width:29px;height:29px;min-height:0;padding:0 2px;cursor:pointer}
.color-input label{display:block;color:var(--muted);font-size:14px;margin-bottom:5px}
.section-head{flex-wrap:wrap}
#editLink{min-height:70px;margin-top:10px}
@media(max-width:760px){
 .jump-editor{display:inline-flex;align-items:center;min-height:36px}
 .mobile-row{display:flex;justify-content:space-between;align-items:center;gap:6px}
 .section-head{gap:6px}
}
#canvasHint:not(:empty){margin-top:9px;color:var(--text)}
#undoFit[hidden]{display:none}
.preview-note{flex-wrap:wrap}
#settings .mobile-row{display:flex;flex-wrap:wrap;align-items:center;gap:5px}
#lineCount{margin-right:auto}
#settings .mobile-row .plain{min-height:34px;padding:4px 7px}
#settings .mobile-row button:disabled{opacity:.45}
</style>
</head>
<body>
<header class="top"><div class="top-inner"><a class="brand" href="https://nicholasgp.lol/">ngp.lol</a><span class="slash">/</span><span class="current">typing svg</span><nav class="top-links" aria-label="Links"><a href="https://nicholasgp.lol/tools/">Tools</a><a href="https://github.com/nicholasgameproductions-rgb/ngp-typing-svg">Source</a></nav></div></header>
<main>
<h1>Typing SVG</h1><p class="intro">Animated text for your profile or README. SVG and GIF.</p>
<div class="workspace">
<form id="settings" class="editor">
<section class="section"><div class="section-head"><h2>Text</h2><button class="plain" type="button" id="saveDraft">Save draft</button><button class="plain" type="button" hidden id="restoreDraft">Restore</button><button class="plain" id="reset" type="reset">Reset</button></div>
<label class="field" for="lines">One phrase per line</label>
<textarea id="lines" name="lines" maxlength="3000" spellcheck="false">hello there.
welcome to my profile.</textarea><div class="mobile-row"><div class="quiet" id="lineCount" aria-live="polite">2 lines</div><button type="button" class="plain" id="undoEdit" disabled>Undo</button><button type="button" class="plain" id="redoEdit" disabled>Redo</button><button type="button" class="jump-editor" id="jumpPreview">Preview ↓</button></div>
</section>
<section class="section"><div class="section-head"><h2>Appearance</h2></div><div class="grid">
<label class="field">Font<select name="font"><option>monospace</option><option>system-ui</option><option>sans-serif</option><option>serif</option><option>Courier New</option><option>Georgia</option></select></label>
<label class="field">Font size (px)<input type="number" required name="size" value="24" min="8" max="160"></label>
<div class="color-input"><label for="colorHex">Text color</label><div class="color-input"><input type="text" id="colorHex" name="color" value="E6EDF3" maxlength="9" spellcheck="false"><input type="color" aria-label="Pick text color" id="colorPicker" value="#E6EDF3"></div></div>
<div class="color-input"><label for="backgroundHex">Background</label><div class="color-input"><input type="text" id="backgroundHex" name="background" value="00000000" maxlength="9" spellcheck="false"><input type="color" aria-label="Pick background" id="backgroundPicker" value="#000000"></div></div>
<label class="field">Font weight<select name="weight"><option>400</option><option selected>500</option><option>600</option><option>700</option><option>900</option></select></label>
<label class="field">Letter spacing<input name="letterSpacing" maxlength="16" placeholder="normal"></label>
</div></section>
<section class="section"><div class="section-head"><h2>Canvas</h2><div class="actions"><button id="undoFit" type="button" hidden>Undo fit</button><button type="button" id="fitCanvas">Fit canvas</button></div></div><div class="grid">
<label class="field">Width (px)<input type="number" required name="width" value="500" min="40" max="2400"></label>
<label class="field">Height (px)<input type="number" required name="height" value="64" min="20" max="1200"></label>
<label class="field">Padding (px)<input type="number" required name="padding" value="8" min="0" max="100"></label>
</div><div class="checks" style="margin-top:14px"><label><input type="checkbox" name="center" checked>Center text</label><label><input type="checkbox" name="vCenter" checked>Vertical center</label><label><input type="checkbox" name="multiline">Stack lines</label></div></section>
<section class="section"><div class="section-head"><h2>Animation</h2></div><div class="grid">
<label class="field">Duration (ms)<input type="number" required name="duration" value="3500" min="100" max="30000"></label>
<label class="field">Pause (ms)<input type="number" required name="pause" value="500" min="0" max="30000"></label>
<label class="field">Delay (ms)<input type="number" required name="delay" value="0" min="0" max="30000"></label>
</div><div class="checks" style="margin-top:14px"><label><input type="checkbox" name="repeat" checked>Loop</label></div><div class="actions" style="margin-top:16px"><button type="submit">Update preview</button></div></section>
</form>
<div class="result" id="result">
<section class="section"><div class="section-head"><h2>Preview</h2><button class="jump-editor" id="jumpText" type="button">Edit ↑</button><div class="actions"><div class="mode" aria-label="Preview format"><button id="svgMode" aria-pressed="true" type="button">SVG</button><button id="gifMode" aria-pressed="false" type="button">GIF</button></div><button id="replay" type="button">Replay</button></div></div>
<div class="preview"><img id="preview" alt="Animated typing preview"></div><div class="preview-note"><span id="dimensions"></span><span id="previewState" role="status"></span></div><div id="canvasHint" class="help" role="status"></div></section>
<section class="section"><div class="export-head"><h2>Export</h2><select id="format" aria-label="Export format"><option value="markdown">GitHub Markdown</option><option value="url">SVG URL</option><option value="gif">GIF URL (Discord)</option><option value="html">HTML image</option></select></div>
<textarea class="output" id="output" aria-label="Generated embed code" readonly spellcheck="false"></textarea>
<div class="actions export-actions"><button class="primary" id="copy" type="button">Copy</button><button id="open" type="button">Open image</button><button id="download" type="button">Save SVG</button><button id="downloadGif" type="button">Save GIF</button><button id="share" type="button" title="Includes your text and animation settings">Copy edit link</button></div><textarea id="editLink" readonly hidden aria-label="Editable link"></textarea><p id="status" class="status" role="status"></p></section>
<section class="section"><p class="help">Choose Markdown for a GitHub README or GIF for Discord. GIFs use a pixel font and support up to 1200 × 300 px and 120 seconds.</p></section>
</div></div>
</main>
<footer><span>nicholas game productions</span><a href="https://nicholasgp.lol/status/">status</a></footer>
<script>
'use strict';
const $=id=>document.getElementById(id);
const form=$('settings'),preview=$('preview'),output=$('output'),format=$('format'),status=$('status'),previewState=$('previewState');
const svgBase=location.origin+'/typingsvg/api?';
let url='',timer,mode='svg',revision=0,lastSVG='markdown';
const segments=new Intl.Segmenter(undefined,{granularity:'grapheme'});
function invalidate(message){
  $('canvasHint').textContent='';
  revision++;
  url='';output.value='';
  preview.removeAttribute('src');
  $('dimensions').textContent='';
  previewNote(message,true);
  note('');
  return false;
}

function note(text,error=false){status.textContent=text;status.dataset.error=String(error)}
function previewNote(text,error=false){previewState.textContent=text;previewState.dataset.error=String(error)}
function gifURL(){return url.replace('/api?','/typing.gif?')}
function imageURL(){return mode==='gif'?gifURL():url}
function exportURL(){return format.value==='gif'?gifURL():url}
function embed(){
  const chosen=exportURL();
  output.value=format.value==='markdown'?'![Typing SVG]('+chosen+')':format.value==='html'?'<img src="'+chosen.replaceAll('&','&amp;')+'" alt="Typing SVG">':chosen;
}
function setMode(next){
  forgetFit();
  mode=next;
  if(mode==='gif'){
    if(format.value!=='gif')lastSVG=format.value;
    format.value='gif';
  }else{
    if(format.value==='gif')format.value=lastSVG;
    lastSVG=format.value;
  }
  $('svgMode').setAttribute('aria-pressed',String(mode==='svg'));
  $('gifMode').setAttribute('aria-pressed',String(mode==='gif'));
  update();
}
function syncColors(){
  for(const key of ['color','background']){
    const value=form.elements[key].value.replace(/^#/,'');
    if(/^(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.test(value)){
      const rgb=value.length<=4?value.slice(0,3).split('').map(c=>c+c).join(''):value.slice(0,6);
      $(key+'Picker').value='#'+rgb;
    }
  }
}
for(const key of ['color','background']){
  $(key+'Picker').oninput=()=>{
    const field=form.elements[key],old=field.value.replace(/^#/,'');
    let alpha=old.length===8?old.slice(6):old.length===4?old[3].repeat(2):'';
    if(!/^[0-9a-f]{2}$/i.test(alpha)||alpha==='00')alpha='';
    field.value=$(key+'Picker').value.slice(1).toUpperCase()+alpha;
  };
}
const measure=document.createElement('canvas').getContext('2d');
let previousFit;
function forgetFit(){previousFit=null;$('undoFit').hidden=true}
function bounds(lines,size){
  const fields=form.elements,gif=mode==='gif',padding=Number(fields.padding.value);
  const raw=fields.letterSpacing.value.trim();
  const spacing=gif?(/^-?\d+(?:\.\d+)?(?:px)?$/.test(raw)?parseFloat(raw):0):
    (/^-?\d{1,3}(?:\.\d{1,2})?(?:px|em|rem)?$/.test(raw)?parseFloat(raw)*(raw.endsWith('rem')?16:raw.endsWith('em')?size:1):0);
  const rows=fields.multiline.checked?lines.length:1;
  if(measure)measure.font=fields.weight.value+' '+size+'px '+fields.font.value;
  const widths=lines.map(line=>{
    const n=Array.from(segments.segment(line)).length;
    if(gif)return n*Math.max(1,6*size/9+spacing)-size/9;
    const width=measure?measure.measureText(line).width:n*size;
    return Math.max(size,width+(n-1)*spacing+Math.max(0,spacing))+Math.ceil(size*.15);
  });
  return {
    width:Math.max(40,Math.ceil(Math.max(...widths)+padding*2+2)),
    height:Math.max(20,rows*Math.ceil(size*1.3)+padding*2)
  };
}
$('fitCanvas').onclick=()=>{
  if(!update())return;
  const fields=form.elements,lines=fields.lines.value.split(/\r?\n/).filter(line=>line.trim());
  const gif=mode==='gif',maxWidth=gif?1200:2400,maxHeight=gif?300:1200;
  const old={width:fields.width.value,height:fields.height.value,size:fields.size.value};
  for(let size=Math.min(Number(old.size),gif?120:160);size>=8;size--){
    const rect=bounds(lines,size);
    if(rect.width>maxWidth||rect.height>maxHeight)continue;
    if(+old.width===rect.width&&+old.height===rect.height&&+old.size===size)return;
    previousFit=old;$('undoFit').hidden=false;
    fields.width.value=rect.width;fields.height.value=rect.height;fields.size.value=size;
    update();
    if(size<+old.size)$('canvasHint').textContent='Font adjusted to '+size+' px to fit. Choose Undo fit to restore the original size.';
    return;
  }
  $('canvasHint').textContent='Reduce the padding or shorten the text to fit this format.';
};
$('undoFit').onclick=()=>{
  if(!previousFit)return;
  for(const key of Object.keys(previousFit))form.elements[key].value=previousFit[key];
  forgetFit();update();$('fitCanvas').focus();
};
function update(force=false){
  recordEdit();
  syncColors();
  $('editLink').hidden=true;
  clearTimeout(timer);
  if(!form.checkValidity())return invalidate('Check the highlighted fields.');
  const lines=form.elements.lines.value.split(/\r?\n/).filter(s=>s.trim());
  $('lineCount').textContent=lines.length+' / 16 lines';
  if(!lines.length||lines.length>16||lines.some(s=>Array.from(segments.segment(s)).length>100)){
    return invalidate('Enter 1–16 phrases, up to 100 characters each.');
  }
  const p=new URLSearchParams(new FormData(form));
  p.set('lines',lines.join('\n'));
  p.set('separator','\n');
  for(const k of ['center','vCenter','repeat','multiline'])p.set(k,String(form.elements[k].checked));
  if(p.toString().length>23950)return invalidate('Shorten the text to fit the image URL.');
  const seconds=lines.length*(Number(p.get('duration'))+Number(p.get('pause'))+Number(p.get('delay')))/1000;
  if(mode==='gif'&&seconds>120)return invalidate('GIFs can run for 120 seconds. Shorten the timing or switch to SVG.');
  url=svgBase+p.toString();
  embed();
  const w=Number(p.get('width')),h=Number(p.get('height'));
  const gif=mode==='gif',width=gif?Math.min(w,1200):w,height=gif?Math.min(h,300):h;
  const size=Number(p.get('size')),box=bounds(lines,gif?Math.min(120,size):size);
  $('dimensions').textContent=width+' × '+height+' px · '+Number(seconds.toFixed(3))+' s'+(form.elements.repeat.checked?' per loop':'');
  $('canvasHint').textContent=box.width>width||box.height>height?'Text may be clipped. Choose Fit canvas to include every line.':
    gif&&(width!==w||height!==h||size>120)?'GIF output is limited to 1200 × 300 px and a 120 px font.':'';
  const src=imageURL()+(force?'&_='+Date.now():'');
  const ticket=++revision;
  previewNote(mode==='gif'?'Rendering GIF…':'Loading…');
  preview.onload=()=>{if(ticket===revision)previewNote('')};
  preview.onerror=()=>{if(ticket===revision)previewNote('Preview failed. Try smaller dimensions or a shorter animation.',true)};
  if(preview.getAttribute('src')!==src)preview.src=src;
  else if(preview.complete)previewNote(preview.naturalWidth?'':'Preview failed.',!preview.naturalWidth);
  note('');
  return true;
}
function schedule(event){
  recordEdit(event.target);
  forgetFit();
  $('editLink').hidden=true;
  clearTimeout(timer);
  output.value='';
  timer=setTimeout(update,mode==='gif'?600:180);
}
form.addEventListener('submit',e=>{e.preventDefault();update(true)});
form.addEventListener('input',schedule);
form.addEventListener('reset',()=>setTimeout(()=>{format.value='markdown';setMode('svg')},0));
format.addEventListener('change',()=>setMode(format.value==='gif'?'gif':'svg'));
// Explicit, tab-only save. No phrase is sent to a storage service.
const draftKey='ngp.typing.draft.v1';
try{$('restoreDraft').hidden=!sessionStorage.getItem(draftKey)}catch{}
$('saveDraft').onclick=()=>{
  clearTimeout(timer);
  const fields=Array.from(form.elements).filter(f=>f.name).map(f=>[f.name,f.type==='checkbox'?f.checked:f.value]);
  try{
    sessionStorage.setItem(draftKey,JSON.stringify({fields,format:format.value}));
    $('restoreDraft').hidden=false;
    update();note('Draft saved in this tab.');
  }catch{note('Tab storage unavailable.',true)}
};
$('restoreDraft').onclick=()=>{
  try{
    const draft=JSON.parse(sessionStorage.getItem(draftKey));
    if(!Array.isArray(draft?.fields))throw Error();
    if(!confirm('Replace the editor contents with your saved draft?'))return;
    for(const field of form.elements){
      if(!field.name)continue;
      const pair=draft.fields.find(entry=>entry[0]===field.name);
      if(!pair)continue;
      if(field.type==='checkbox')field.checked=pair[1]===true;
      else if(typeof pair[1]==='string')field.value=pair[1];
    }
    format.value=draft.format;
    setMode(format.value==='gif'?'gif':'svg');
  }catch{note('Could not restore this draft.',true)}
};
$('svgMode').onclick=()=>setMode('svg');
$('gifMode').onclick=()=>setMode('gif');
$('replay').onclick=()=>update(true);
$('open').onclick=()=>{if(update())window.open(exportURL(),'_blank','noopener')};
$('copy').onclick=async()=>{
  if(!update())return;
  try{await navigator.clipboard.writeText(output.value)}
  catch{
    output.focus();output.select();
    let copied=false;
    try{copied=document.execCommand('copy')}catch{}
    if(!copied){note('Select and copy the text manually.',true);return}
  }
  note('Copied.');
};
async function save(kind,button){
  if(kind==='svg'&&mode==='gif'&&!update())setMode('svg');
  if(!update())return;
  button.disabled=true;note('Preparing '+kind.toUpperCase()+'…');
  try{
    const res=await fetch(kind==='gif'?gifURL():url,{signal:AbortSignal.timeout(20000)});
    if(res.status===400&&kind==='gif')throw Error((await res.text()).slice(0,200));
    if(!res.ok||!res.headers.get('content-type')?.includes(kind==='gif'?'image/gif':'image/svg+xml'))throw Error('Image generation failed ('+res.status+').');
    const href=URL.createObjectURL(await res.blob()),a=document.createElement('a');
    a.href=href;a.download='ngp-typing.'+kind;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),1000);note('Saved '+kind.toUpperCase()+'.');
  }catch(e){note(e.message||'Download failed.',true)}
  finally{button.disabled=false}
}
$('download').onclick=()=>save('svg',$('download'));
$('downloadGif').onclick=()=>save('gif',$('downloadGif'));
$('jumpPreview').onclick=()=>{
  update();
  $('result').scrollIntoView({block:'start'});
  $('jumpText').focus({preventScroll:true});
};
$('jumpText').onclick=()=>{
  form.scrollIntoView({block:'start'});
  $('lines').focus({preventScroll:true});
};
const editable=Array.from(form.elements).filter(field=>field.name);
$('share').onclick=async()=>{
  if(!update())return;
  const params=new URLSearchParams({edit:'1',format:format.value});
  for(const field of editable)params.set(field.name,field.type==='checkbox'?String(field.checked):field.value);
  const link=location.origin+location.pathname+'#'+params.toString();
  try{
    await navigator.clipboard.writeText(link);
    note('Edit link copied. It includes your text and settings.');
  }catch{
    const box=$('editLink');
    box.value=link;box.hidden=false;box.focus();box.select();
    note('Copy the selected edit link. It includes your text and settings.');
  }
};
function openEditLink(){
  if(!location.hash.startsWith('#edit='))return false;
  const bad=()=>{note('This edit link is incomplete or invalid.',true);return false};
  if(location.hash.length>30000)return bad();
  const values=new URLSearchParams(location.hash.slice(1));
  const next=values.get('format');
  if(values.get('edit')!=='1'||!Array.from(format.options).some(option=>option.value===next))return bad();
  // Validate the entire link before replacing any part of the editor.
  const changes=[];
  for(const field of editable){
    const raw=values.get(field.name);
    if(raw===null||values.getAll(field.name).length!==1||raw.length>(field.maxLength>0?field.maxLength:100))return bad();
    if(field.type==='checkbox'){
      if(raw!=='true'&&raw!=='false')return bad();
      changes.push(()=>{field.checked=raw==='true'});
    }else{
      if(field.options&&!Array.from(field.options).some(opt=>opt.value===raw))return bad();
      if(field.type==='number'&&(!/^\d+$/.test(raw)||Number(raw)<Number(field.min)||Number(raw)>Number(field.max)))return bad();
      if(field.name==='lines'){
        const lines=raw.split(/\r?\n/).filter(x=>x.trim());
        if(!lines.length||lines.length>16||lines.some(x=>Array.from(segments.segment(x)).length>100))return bad();
      }
      changes.push(()=>{field.value=raw});
    }
  }
  changes.forEach(apply=>apply());
  format.value=next;
  setMode(next==='gif'?'gif':'svg');
  note('Opened an editable copy.');
  return true;
}
// Keep the last 30 changes in this editor. Group consecutive keystrokes together.
const undoEdits=[],redoEdits=[];
let lastEdit=null,previousField=null,lastEditTime=0;
function editorState(){
  return JSON.stringify({values:editable.map(f=>f.type==='checkbox'?f.checked:f.value),format:format.value,lastSVG});
}
function syncHistory(){
  $('undoEdit').disabled=!undoEdits.length;
  $('redoEdit').disabled=!redoEdits.length;
}
function recordEdit(field=null){
  const snapshot=editorState();
  if(snapshot===lastEdit)return;
  const now=performance.now();
  const merge=field&&field===previousField&&now-lastEditTime<650&&
    !['select-one','checkbox'].includes(field.type);
  if(lastEdit&&!merge){
    undoEdits.push(lastEdit);
    if(undoEdits.length>30)undoEdits.shift();
  }
  previousField=field;lastEditTime=now;
  redoEdits.length=0;lastEdit=snapshot;syncHistory();
}
function restoreEdit(source,destination){
  if(!source.length)return;
  clearTimeout(timer);destination.push(lastEdit);
  lastEdit=source.pop();previousField=null;
  const saved=JSON.parse(lastEdit);
  editable.forEach((f,i)=>{
    if(f.type==='checkbox')f.checked=saved.values[i];
    else f.value=saved.values[i];
  });
  format.value=saved.format;lastSVG=saved.lastSVG;
  setMode(format.value==='gif'?'gif':'svg');
  syncHistory();
  if(!source.length)$(source===undoEdits?'redoEdit':'undoEdit').focus({preventScroll:true});
}
$('undoEdit').onclick=()=>restoreEdit(undoEdits,redoEdits);
$('redoEdit').onclick=()=>restoreEdit(redoEdits,undoEdits);
window.addEventListener('hashchange',openEditLink);
update();
openEditLink();
</script>
</body>
</html>
`;
