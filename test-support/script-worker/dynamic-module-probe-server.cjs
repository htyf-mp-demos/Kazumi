// Loopback-only fixture for dedicated simulator dynamic module verification.
const http=require('node:http');
const fs=require('node:fs');
http.createServer((request,response) => {
  const url=new URL(request.url,'http://127.0.0.1:55148');
  if (url.pathname === '/report') {fs.writeFileSync('/private/tmp/kazumi-dynamic328-result.json',url.searchParams.get('result') || '');response.end('ok');return;}
  if (url.pathname === '/lib/parent.js') {response.writeHead(302,{Location:'/v2/parent.js'}).end();return;}
  if (url.pathname === '/v2/parent.js') {
    response.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'}).end("export async function getValue(){ const [a,b]=await Promise.all([import('./lazy.js'),import('./lazy.js')]); if(a!==b)throw Error('duplicate module'); return a.value(); }");return;
  }
  if (url.pathname === '/v2/lazy.js') {
    response.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'}).end("import bytes from './tiny.wasm?bytes'; export async function value(){const m=await import('./nested/leaf.js');return m.tag+bytes[1];}");return;
  }
  if (url.pathname === '/v2/nested/leaf.js') {response.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'}).end("export const tag='测试';");return;}
  if (url.pathname === '/v2/tiny.wasm') {response.writeHead(200,{'Content-Type':'application/wasm'}).end(Buffer.from([0,128,255]));return;}
  if (url.pathname === '/slow.js') {setTimeout(()=>{if (!response.destroyed) response.writeHead(200).end('export const ok=1;');},5000);return;}
  response.writeHead(404).end();
}).listen(55148,'127.0.0.1',()=>console.log('dynamic module fixture: 55148'));
