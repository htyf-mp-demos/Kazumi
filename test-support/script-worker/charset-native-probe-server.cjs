const http = require('node:http');
const fs = require('node:fs');
http.createServer((req,res) => {
  const url = new URL(req.url, 'http://127.0.0.1:55156');
  if (url.pathname === '/report') {
    fs.writeFileSync('/private/tmp/kazumi-charset336-result.json', url.searchParams.get('result') || '');
    res.end('ok'); return;
  }
  if (url.pathname === '/gbk' || url.pathname === '/extra') {
    const body = Buffer.from([0xc4,0xe3,0xba,0xc3]);
    res.writeHead(200, {'Content-Type':url.pathname === '/extra' ? 'text/html; charset=gbk; version=1' : 'text/html; charset=gbk', 'Content-Length':body.length});
    res.end(body); return;
  }
  if (url.pathname === '/fallback') {
    const body = Buffer.from('你', 'utf8');
    res.writeHead(200, {'Content-Type':'text/html; charset=gbk', 'Content-Length':body.length}); res.end(body); return;
  }
  res.writeHead(404).end();
}).listen(55156,'127.0.0.1',() => console.log('charset probe 55156 ready'));
