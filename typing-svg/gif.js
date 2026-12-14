// NGP Typing SVG — small, dependency-free animated GIF renderer.
const glyphs = {
  A:'0e11111f111111',B:'1e11111e11111e',C:'0f10101010100f',D:'1e11111111111e',E:'1f10101e10101f',F:'1f10101e101010',G:'0f10101711110f',H:'1111111f111111',I:'0e04040404040e',J:'0702020212120c',K:'11121418141211',L:'1010101010101f',M:'111b1515111111',N:'11191915131311',O:'0e11111111110e',P:'1e11111e101010',Q:'0e11111115120d',R:'1e11111e141211',S:'0f10100e01011e',T:'1f040404040404',U:'1111111111110e',V:'11111111110a04',W:'11111115151b11',X:'11110a040a1111',Y:'11110a04040404',Z:'1f01020408101f',
  a:'00000e010f110f',b:'1010161911111e',c:'00000f1010100f',d:'01010d1311110f',e:'00000e111f100f',f:'0609081c080808',g:'00000f110f011e',h:'10101619111111',i:'04000c0404040e',j:'0200060202120c',k:'10101214181412',l:'0c04040404040e',m:'00001a15151515',n:'00001619111111',o:'00000e1111110e',p:'00001e111e1010',q:'00000f110f0101',r:'00001619101010',s:'00000f100e011e',t:'08081e08080906',u:'0000111111130d',v:'00001111110a04',w:'0000111115150a',x:'0000110a040a11',y:'000011110f011e',z:'00001f0204081f',
  '0':'0e11131519110e','1':'040c040404040e','2':'0e11010204081f','3':'1e01010601011e','4':'02060a121f0202','5':'1f101e0101110e','6':'0608101e11110e','7':'1f010204080808','8':'0e11110e11110e','9':'0e11110f01020c',
  ' ':'00000000000000','.':'00000000000c0c',',':'00000000000c08','!':'04040404040004','?':'0e110102040004',':':'000c0c000c0c00',';':'000c0c000c0800','-':'0000001f000000','_':'0000000000001f','+':'0004041f040400','=':'00001f001f0000','/':'01010204081010','(':'02040808080402',')':'08040202020408','[':'0e08080808080e',']':'0e02020202020e','<':'02040810080402','>':'08040201020408','&':'0c12140815120d','@':'0e11171517100e','#':'0a0a1f0a1f0a0a','*':'00150e1f0e1500','%':'19190204081313',"'":'04040800000000','"':'0a0a1400000000','|':'04040404040404','~':'00000916000000','❤':'000a1f1f0e0400'
};
const num=(v,min,max,def)=>v==null||v.trim()===''||!Number.isFinite(+v)?def:Math.min(max,Math.max(min,Math.round(+v)));
const flag=(p,k,d=false)=>p.has(k)?/^(1|yes|true)$/i.test(p.get(k)):d;
const rgb=(v,def)=>{let s=(v||'').replace(/^#/,'');if(!/^(?:[a-f0-9]{3}|[a-f0-9]{4}|[a-f0-9]{6}|[a-f0-9]{8})$/i.test(s))s=def;if(s.length<5)s=[...s].map(c=>c+c).join('');return [0,2,4,6].map(i=>i<s.length?parseInt(s.slice(i,i+2),16):255);};
const chars=s=>Array.from(new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(s),x=>x.segment);
function lzw(pixels){
  const out=[];let bits=0,nb=0,width=3,next=6,dict=new Map();
  const write=c=>{bits|=c<<nb;nb+=width;while(nb>=8){out.push(bits&255);bits>>>=8;nb-=8;}};
  write(4);let prefix=pixels[0];
  for(let i=1;i<pixels.length;i++){
    const sym=pixels[i],key=prefix*4+sym,found=dict.get(key);
    if(found!==undefined){prefix=found;continue;}
    write(prefix);
    if(next<4096){dict.set(key,next++);if(next>(1<<width)&&width<12)width++;}
    else{write(4);dict=new Map();next=6;width=3;}
    prefix=sym;
  }
  write(prefix);if(next===(1<<width)&&width<12)width++;write(5);if(nb)out.push(bits&255);
  return out;
}
export function renderGIF(p){
  const widths=(p.get('width')||'500').split(';').slice(0,16).map(x=>num(x,40,1200,500));
  const w=Math.max(...widths),h=num(p.get('height'),20,300,64),size=num(p.get('size'),8,120,24);
  const fg=rgb(p.get('color'),'E6EDF3'),bg=rgb(p.get('background'),'00000000'),transparent=bg[3]<128;
  const repeat=flag(p,'repeat',true),center=flag(p,'center'),middle=flag(p,'vCenter',true);
  const padding=num(p.get('padding'),0,100,8),duration=num(p.get('duration'),100,30000,3500),pause=num(p.get('pause'),0,30000,500);
  const delays=(p.get('delay')||'0').split(';').slice(0,16).map(x=>num(x,0,30000,0));
  const lines=(p.get('lines')||'Nicholas Game Productions;Build something cool.').slice(0,3000).split((p.get('separator')||';').slice(0,20)).filter(s=>s.trim()).slice(0,16).map(s=>chars(s).slice(0,100));
  if(!lines.length)lines.push(chars('NGP Typing SVG'));
  let groups=(p.get('groups')||'').split(',').map(Number);
  if(!groups.every(x=>Number.isInteger(x)&&x>0)||groups.reduce((a,b)=>a+b,0)!==lines.length)groups=flag(p,'multiline')?[lines.length]:lines.map(()=>1);
  let time=0,i=0;const entries=[],events=new Set([0]);
  for(const rows of groups){
    const group=[];
    for(let row=0;row<rows;row++,i++){
      const d=flag(p,'widthSpeed')?Math.max(100,Math.round(duration*(widths[i]??widths[0])/w)):duration;
      time+=delays[i]??delays[0];const start=time,typing=Math.max(50,Math.round(d*.68)),letters=lines[i];
      const show=letters.map((_,j)=>Math.round((start+typing*j/letters.length)/10)*10);
      show.forEach(t=>events.add(t));group.push({letters,show,row,rows});time+=d+pause;
    }
    const hide=Math.round(time/10)*10;group.forEach(e=>entries.push({...e,hide}));events.add(hide);
  }
  const total=Math.max(100,Math.round(time/10)*10);
  if(total>120000)throw new RangeError('GIF duration is limited to 120 seconds.');
  let times=[...events].filter(t=>t<total).sort((a,b)=>a-b);
  const limit=Math.max(2,Math.min(100,Math.floor(8000000/(w*h))));
  if(times.length>limit)times=Array.from({length:limit},(_,j)=>times[Math.round(j*(times.length-1)/(limit-1))]);
  const out=[],byte=(...xs)=>out.push(...xs),word=x=>byte(x&255,(x>>>8)&255),ascii=s=>{for(const c of s)byte(c.charCodeAt(0));};
  ascii('GIF89a');word(w);word(h);byte(0xf1,0,0,...bg.slice(0,3),...fg.slice(0,3),0,0,0,255,255,255);
  if(repeat){byte(0x21,0xff,11);ascii('NETSCAPE2.0');byte(3,1,0,0,0);}
  const sx=size/9,sy=size/8,gh=Math.round(7*sy),lineHeight=Math.ceil(size*1.3);
  const spacing=/^-?\d+(?:\.\d+)?(?:px)?$/.test(p.get('letterSpacing')||'')?parseFloat(p.get('letterSpacing')):0;
  const advance=Math.max(1,6*sx+spacing),pixels=new Uint8Array(w*h);
  for(let f=0;f<times.length;f++){
    const t=times[f];pixels.fill(0);
    for(const e of entries){
      if(t>=e.hide)continue;
      const n=e.show.filter(x=>x<=t).length;if(!n)continue;
      const x0=center?Math.round((w-(e.letters.length*advance-sx))/2):padding;
      const y0=middle?Math.round((h-(e.rows-1)*lineHeight-gh)/2+e.row*lineHeight):padding+e.row*lineHeight;
      for(let j=0;j<n;j++){
        const c=e.letters[j],g=glyphs[c]||glyphs[c.normalize('NFD')[0]]||glyphs['?'];
        for(let r=0;r<7;r++){
          const row=parseInt(g.slice(r*2,r*2+2),16);
          for(let k=0;k<5;k++)if(row&(1<<(4-k))){
            const left=Math.max(0,Math.round(x0+j*advance+k*sx)),right=Math.min(w,Math.round(x0+j*advance+(k+1)*sx));
            const top=Math.max(0,Math.round(y0+r*sy)),bottom=Math.min(h,Math.round(y0+(r+1)*sy));
            if(right>left)for(let y=top;y<bottom;y++)pixels.fill(1,y*w+left,y*w+right);
          }
        }
      }
    }
    const delay=Math.max(2,Math.round(((times[f+1]??total)-t)/10));
    byte(0x21,0xf9,4,(repeat||f<times.length-1?8:4)|(transparent?1:0));word(delay);byte(0,0);
    byte(0x2c);word(0);word(0);word(w);word(h);byte(0,2);
    const compressed=lzw(pixels);for(let k=0;k<compressed.length;k+=255){const block=compressed.slice(k,k+255);byte(block.length,...block);}byte(0);
  }
  byte(0x3b);return Uint8Array.from(out);
}
