import { renderSVG } from './svg.js';
import { renderGIF } from './gif.js';
import { page } from './page.js';
const icon='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" rx="10" fill="#171b24"/><path d="M12 35V13h4l13 15V13h5v22h-4L17 20v15Z" fill="#a9c7ff"/></svg>';
const headers={'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const gifPaths=new Set(['/gif','/gif/','/typing.gif','/api.gif']);
const imagePaths=new Set(['/api','/api/','/svg','/svg/','/typing.svg',...gifPaths]);
export function handle(request) {
  const url=new URL(request.url);
  // Serve the same renderer under the Hub prefix, without another network hop.
  if(url.pathname==='/typingsvg'||url.pathname.startsWith('/typingsvg/'))url.pathname=url.pathname.slice('/typingsvg'.length)||'/';
  if(!['GET','HEAD','OPTIONS'].includes(request.method))return new Response('Method not allowed',{status:405,headers:{Allow:'GET, HEAD, OPTIONS'}});
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET, HEAD, OPTIONS'}});
  const respond=(body,extra={},status=200)=>new Response(request.method==='HEAD'?null:body,{status,headers:{...headers,...extra}});
  if(/^\/admin\/?$/.test(url.pathname))return respond(null,{Location:'https://nicholasgp.lol/admin/?service=typing','Cache-Control':'no-store'},302);
  if(url.pathname==='/health')return respond(JSON.stringify({status:'ok',service:'ngp-typing-svg',version:'1.1.0'}),{'Content-Type':'application/json'});
  if(url.pathname==='/icon.svg')return respond(icon,{'Content-Type':'image/svg+xml','Cache-Control':'public, max-age=86400'});
  if(imagePaths.has(url.pathname)||(url.pathname==='/'&&url.searchParams.has('lines'))){
    // Don't let a giant damn query string chew through the Worker limits.
    if(url.search.length>24000)return respond('Request too long',{'Content-Type':'text/plain'},414);
    if(url.searchParams.get('format')?.toLowerCase()==='gif'||gifPaths.has(url.pathname)){
      // HEAD only needs headers. Encoding a whole GIF for nobody is a waste of CPU.
      try{return respond(request.method==='HEAD'?null:renderGIF(url.searchParams),{'Content-Type':'image/gif','Cache-Control':'public, max-age=300','Access-Control-Allow-Origin':'*','Content-Disposition':'inline; filename="typing.gif"'});}
      catch(e){if(e instanceof RangeError)return respond(e.message,{'Content-Type':'text/plain'},400);throw e;}
    }
    return respond(renderSVG(url.searchParams),{'Content-Type':'image/svg+xml; charset=utf-8','Cache-Control':'public, max-age=300','Access-Control-Allow-Origin':'*','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; sandbox"});
  }
  if(url.pathname==='/'||url.pathname==='/demo'||url.pathname==='/demo/')return respond(page,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache','Content-Security-Policy':"default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' blob: https://nicholasgp.lol; connect-src 'self' https://nicholasgp.lol; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"});
  return respond('Not found',{'Content-Type':'text/plain'},404);
}
export default {fetch:handle};
