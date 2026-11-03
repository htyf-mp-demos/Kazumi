const http = require('node:http');
const fs = require('node:fs');
const path = '/private/tmp/kazumi-standalone-ios-a0k8hlw9/local-debug.mp4';
const size = fs.statSync(path).size;
http.createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1:55125');
  if (url.pathname === '/video.mp4') {
    const match = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
    const start = match ? Number(match[1]) : 0;
    const end = match && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
    if (start >= size || end < start) { res.writeHead(416); res.end(); return; }
    res.writeHead(match ? 206 : 200, { 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes',
      'Content-Length': end - start + 1, ...(match ? { 'Content-Range': `bytes ${start}-${end}/${size}` } : {}) });
    fs.createReadStream(path, { start, end }).pipe(res);
  } else if (url.pathname === '/report') {
    fs.writeFileSync('/private/tmp/kazumi-player305-result.txt', url.searchParams.get('result') || '');
    res.end('ok');
  } else { res.writeHead(404); res.end(); }
}).listen(55125, '127.0.0.1', () => console.log('fixture: 55125'));
