// Loopback-only fixture for the dedicated simulator module graph probe.
const http = require('node:http');
const fs = require('node:fs');
http.createServer((request,response) => {
  const url = new URL(request.url,'http://127.0.0.1:55147');
  if (url.pathname === '/report') {
    fs.writeFileSync('/private/tmp/kazumi-graph327-result.json',url.searchParams.get('result') || '');
    response.end('ok'); return;
  }
  if (url.pathname === '/lib/a.js') {response.writeHead(302,{Location:'/v2/a.js'}).end(); return;}
  if (url.pathname === '/v2/a.js') {
    response.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'});
    response.end("import {defineSource} from 'drpy3'; import {tag} from './shared.js'; import bytes from './tiny.wasm?bytes'; export const format=()=>defineSource(tag+bytes[1]);"); return;
  }
  if (url.pathname === '/v2/shared.js') {response.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'}).end("export const tag='测试';");return;}
  if (url.pathname === '/v2/tiny.wasm') {response.writeHead(200,{'Content-Type':'application/wasm'}).end(Buffer.from([0,128,255]));return;}
  response.writeHead(404).end();
}).listen(55147,'127.0.0.1',()=>console.log('module graph fixture: 55147'));
