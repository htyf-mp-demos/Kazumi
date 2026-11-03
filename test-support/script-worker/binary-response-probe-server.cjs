// Loopback fixture for strict UTF-8 response reconstruction and BOM handling.
const http = require('node:http');
const fs = require('node:fs');
http.createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1:55136');
  if (url.pathname === '/report') {
    fs.writeFileSync('/private/tmp/kazumi-response316-result.json', url.searchParams.get('result') || '');
    res.end('ok'); return;
  }
  if (url.pathname === '/chunked') {
    res.writeHead(200, { 'Content-Type':'application/octet-stream', 'Transfer-Encoding':'chunked' });
    res.write('a'); res.end('bc'); return;
  }
  const fixtures = {
    '/ascii': Buffer.from([0,65,127]),
    '/unicode': Buffer.from('你😀', 'utf8'),
    '/raw': Buffer.from([0,128,255]),
    '/bom': Buffer.from([0xef,0xbb,0xbf,0x61,0x62,0x63]),
  };
  const data = fixtures[url.pathname];
  if (!data) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type':'application/octet-stream', 'Content-Length':data.length });
  res.end(data);
}).listen(55136, '127.0.0.1', () => console.log('binary response fixture: 55136'));
