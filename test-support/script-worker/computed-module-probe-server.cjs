// Loopback-only fixture for the dedicated simulator computed import probe.
const http=require('node:http');
const fs=require('node:fs');
http.createServer((request,response)=>{
  const url=new URL(request.url,'http://127.0.0.1:55149');
  if(url.pathname==='/report'){fs.writeFileSync('/private/tmp/kazumi-computed329-result.json',url.searchParams.get('result')||'');response.end('ok');return;}
  if(url.pathname==='/parent.js'){response.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'}).end('export async function resolve(n){const path=`./sub/${n}.js`;return import(path);}');return;}
  if(url.pathname==='/lazy.js'){response.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'}).end("export const tag='测试';");return;}
  if(url.pathname==='/sub/child.js'){response.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'}).end('export const number=128;');return;}
  response.writeHead(404).end();
}).listen(55149,'127.0.0.1',()=>console.log('computed module fixture: 55149'));
