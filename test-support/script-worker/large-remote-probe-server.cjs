const http = require('node:http');
const fs = require('node:fs');
const body = Buffer.from('<'.repeat(700000) + '你好😀', 'utf8');
http.createServer((req,res) => {
  const url = new URL(req.url, 'http://127.0.0.1:55157');
  if (url.pathname === '/report') {
    fs.writeFileSync('/private/tmp/kazumi-remote337-result.json', url.searchParams.get('result') || '');
    res.end('ok'); return;
  }
  if (url.pathname === '/large') {
    res.writeHead(200, {'Content-Type':'text/html; charset=utf-8','Content-Length':body.length}); res.end(body); return;
  }
  res.writeHead(404).end();
}).listen(55157,'127.0.0.1',() => console.log('large remote probe 55157 ready'));
