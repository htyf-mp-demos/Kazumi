// Loopback-only fixture for the dedicated simulator rule request probe.
const http = require('node:http');
const fs = require('node:fs');
http.createServer((request, response) => {
  const url = new URL(request.url, 'http://127.0.0.1:55142');
  if (url.pathname === '/report') {
    fs.writeFileSync('/private/tmp/kazumi-json322-result.json', url.searchParams.get('result') || '');
    response.end('ok'); return;
  }
  if (url.pathname !== '/echo') { response.writeHead(404).end(); return; }
  const chunks = [];
  request.on('data', chunk => chunks.push(chunk));
  request.on('end', () => { response.writeHead(200, {'Content-Type':'text/plain; charset=utf-8'}); response.end(Buffer.concat(chunks)); });
}).listen(55142, '127.0.0.1', () => console.log('json fixture: 55142'));
