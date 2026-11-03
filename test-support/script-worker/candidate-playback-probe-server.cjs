// Loopback-only synthetic video and result sink for the candidate probe.
const http = require('node:http');
const fs = require('node:fs');
const path = process.env.KAZUMI_PROBE_VIDEO || '/private/tmp/kazumi-nitro-validation302/local-debug.mp4';
const size = fs.statSync(path).size;
http.createServer((req,res) => {
  const url = new URL(req.url,'http://127.0.0.1:55138');
  if (url.pathname === '/report') {
    fs.writeFileSync('/private/tmp/kazumi-candidate318-result.json',url.searchParams.get('result') || ''); res.end('ok'); return;
  }
  if (url.pathname !== '/video.mp4') { res.writeHead(404); res.end(); return; }
  const match = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
  const start = match ? Number(match[1]) : 0;
  const end = match && match[2] ? Math.min(Number(match[2]),size - 1) : size - 1;
  if (start >= size || end < start) { res.writeHead(416); res.end(); return; }
  res.writeHead(match ? 206 : 200, {'Content-Type':'video/mp4','Accept-Ranges':'bytes',
    'Content-Length':end-start+1,...(match ? {'Content-Range':`bytes ${start}-${end}/${size}`} : {})});
  fs.createReadStream(path,{start,end}).pipe(res);
}).listen(55138,'127.0.0.1',() => console.log('candidate fixture: 55138'));
