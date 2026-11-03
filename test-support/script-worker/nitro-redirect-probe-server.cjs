// Loopback-only fixture for NitroRedirectProbe302. No external service is used.
const http = require('node:http');
const fs = require('node:fs');
const observations = { redirects: [], final: 0, denied: 0, slowOpened: 0, slowClosed: 0 };
http.createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1:55120');
  if (url.pathname === '/redirect' || url.pathname === '/denied') {
    observations.redirects.push({ path: url.pathname,
      cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' });
    res.writeHead(302, { Location: `http://127.0.0.1:55121/${url.pathname === '/denied' ? 'denied' : 'final'}` });
    res.end();
  } else if (url.pathname === '/stats') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(observations));
  } else if (url.pathname === '/bytes') {
    res.writeHead(200, { 'Content-Type': 'application/octet-stream' });
    res.end(Buffer.from([0, 128, 255]));
  } else if (url.pathname === '/ascii') {
    res.writeHead(200, { 'Content-Type': 'application/octet-stream' });
    res.end('abc');
  } else if (url.pathname === '/seed-cookie') {
    res.writeHead(200, { 'Set-Cookie': 'kazumi302=seed; Path=/', 'Cache-Control': 'no-store' });
    res.end('ok');
  } else if (url.pathname === '/replace-cookie') {
    res.writeHead(200, { 'Set-Cookie': 'kazumi302=replace; Path=/', 'Cache-Control': 'no-store' });
    res.end('ok');
  } else if (url.pathname === '/cookie-check') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ cookie: req.headers.cookie || '' }));
  } else if (url.pathname === '/slow') {
    observations.slowOpened++;
    req.on('close', () => { if (!res.writableEnded) observations.slowClosed++; });
    setTimeout(() => { if (!res.destroyed) res.end('late'); }, 3000);
  } else if (url.pathname === '/report') {
    fs.writeFileSync('/private/tmp/kazumi-nitro302-result.txt', url.searchParams.get('result') || '');
    res.end('ok');
  } else { res.writeHead(404); res.end(); }
}).listen(55120, '127.0.0.1', () => console.log('fixture: 55120'));
http.createServer((req, res) => {
  if (req.url === '/denied') observations.denied++;
  else observations.final++;
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' }));
}).listen(55121, '127.0.0.1', () => console.log('fixture: 55121'));
