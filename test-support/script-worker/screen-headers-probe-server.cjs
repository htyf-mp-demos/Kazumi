// Loopback-only fixture; record booleans instead of request values.
const http = require('node:http');
const fs = require('node:fs');
const video = process.env.KAZUMI_PROBE_VIDEO || '/private/tmp/kazumi-nitro-validation302/local-debug.mp4';
const output = '/private/tmp/kazumi-screen-headers345.json';
const size = fs.statSync(video).size;
http.createServer((req, res) => {
  if (req.url !== '/video.mp4') { res.writeHead(404); res.end(); return; }
  const observed = {
    userAgent: req.headers['user-agent'] === 'KazumiFixture/345',
    referer: req.headers.referer === 'https://fixture.test/watch',
    custom: req.headers['x-playback-token'] === 'local-fixture-345',
  };
  fs.writeFileSync(output, JSON.stringify(observed));
  if (!Object.values(observed).every(Boolean)) { res.writeHead(403); res.end(); return; }
  const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
  const start = range ? Number(range[1]) : 0;
  const end = range && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  if (start >= size || end < start) { res.writeHead(416); res.end(); return; }
  res.writeHead(range ? 206 : 200, {
    'Content-Type':'video/mp4', 'Accept-Ranges':'bytes', 'Content-Length':end - start + 1,
    ...(range ? {'Content-Range':`bytes ${start}-${end}/${size}`} : {}),
  });
  fs.createReadStream(video, {start, end}).pipe(res);
}).listen(55164, '127.0.0.1', () => console.log('headers fixture: 55164'));
