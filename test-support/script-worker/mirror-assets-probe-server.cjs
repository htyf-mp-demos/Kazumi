const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const files = new Set(['drpy3-globals-capture.js','drpy-core-lite.min.js','drpy3-peer.js','drpy3.esm.min.js']);
http.createServer((req,res) => {
  const url = new URL(req.url,'http://127.0.0.1:55159');
  if (url.pathname === '/report') {
    fs.writeFileSync('/private/tmp/kazumi-mirror340-result.json',url.searchParams.get('result') || '');
    res.end('ok'); return;
  }
  const parts = url.pathname.split('/');
  if (parts.length !== 3 || !files.has(parts[2])) {res.writeHead(404).end(); return;}
  if (parts[1] === 'bad') {res.writeHead(200,{'Content-Type':'text/plain'}).end('tampered'); return;}
  if (parts[1] === 'good') {const body=fs.readFileSync(path.join('/private/tmp/kazumi-drpy3-reference',parts[2]));
    res.writeHead(200,{'Content-Type':'text/javascript','Content-Length':body.length}).end(body); return;}
  res.writeHead(404).end();
}).listen(55159,'127.0.0.1',() => console.log('mirror probe 55159 ready'));
