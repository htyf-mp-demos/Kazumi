// Loopback-only fixture: verifies the exact request bytes before and after 307.
const http = require('node:http');
const fs = require('node:fs');
let first = '';
http.createServer((request, response) => {
  const url = new URL(request.url, 'http://127.0.0.1:55135');
  if (url.pathname === '/report') {
    fs.writeFileSync('/private/tmp/kazumi-binary315-result.json', url.searchParams.get('result') || '');
    response.end('ok'); return;
  }
  const chunks = [];
  request.on('data', chunk => chunks.push(chunk));
  request.on('end', () => {
    const bytes = Buffer.concat(chunks).toString('hex');
    if (url.pathname === '/start') {
      first = bytes; response.writeHead(307, { Location:'/end' }); response.end();
    } else if (url.pathname === '/end') {
      response.writeHead(200, { 'Content-Type':'application/json' });
      response.end(JSON.stringify({ first, final:bytes }));
    } else { response.writeHead(404); response.end(); }
  });
}).listen(55135, '127.0.0.1', () => console.log('binary fixture: 55135'));
