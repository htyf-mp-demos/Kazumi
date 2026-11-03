const http = require('node:http');
const fs = require('node:fs');
const video = process.env.KAZUMI_PROBE_VIDEO || '/private/tmp/kazumi-nitro-validation302/local-debug.mp4';
const size = fs.statSync(video).size;
const resultFile = '/private/tmp/kazumi-script-download346.json';
const headersFile = '/private/tmp/kazumi-script-download346-headers.json';
http.createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1:55165');
  if (url.pathname === '/report') {
    fs.writeFileSync(resultFile, url.searchParams.get('result') || '');
    res.end('ok'); return;
  }
  if (!['/master.m3u8','/video.mp4'].includes(url.pathname)) { res.writeHead(404); res.end(); return; }
  const observed = {
    userAgent:req.headers['user-agent'] === 'ScriptDownload/346',
    referer:req.headers.referer === 'https://script.test/',
    custom:req.headers['x-token'] === 'fixture-346',
  };
  fs.writeFileSync(headersFile, JSON.stringify(observed));
  if (!Object.values(observed).every(Boolean)) { res.writeHead(403); res.end(); return; }
  if (url.pathname === '/master.m3u8') {
    res.writeHead(200, {'Content-Type':'application/vnd.apple.mpegurl'});
    res.end(`#EXTM3U\n#EXT-X-VERSION:4\n#EXT-X-TARGETDURATION:10\n#EXTINF:10,\n#EXT-X-BYTERANGE:${size}@0\nvideo.mp4\n#EXT-X-ENDLIST\n`);
    return;
  }
  const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
  const start = range ? Number(range[1]) : 0;
  const end = range && range[2] ? Math.min(Number(range[2]),size-1) : size-1;
  if (start >= size || end < start) { res.writeHead(416); res.end(); return; }
  res.writeHead(range ? 206 : 200, {'Content-Type':'video/mp4','Accept-Ranges':'bytes',
    'Content-Length':end-start+1,...(range ? {'Content-Range':`bytes ${start}-${end}/${size}`} : {})});
  fs.createReadStream(video,{start,end}).pipe(res);
}).listen(55165,'127.0.0.1',() => console.log('script download fixture: 55165'));
