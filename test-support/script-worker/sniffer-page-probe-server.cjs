const http = require('node:http');
const fs = require('node:fs');
const page = '<!doctype html><html><body><script>setTimeout(function(){var v=document.createElement("video"); v.src="/fixture-video.mp4"; document.body.appendChild(v);},500);</script></body></html>';
const server = http.createServer((req,res) => {
  if (req.url === '/page') {
    fs.writeFileSync('/private/tmp/kazumi-sniffer298-headers.json', JSON.stringify({cookie:req.headers.cookie || '',agent:req.headers['user-agent'] || ''}));
    res.writeHead(200, {'content-type':'text/html; charset=utf-8'}); res.end(page);
  } else if (req.url.startsWith('/report?')) {
    const data = new URL(req.url,'http://127.0.0.1').searchParams.get('result');
    fs.writeFileSync('/private/tmp/kazumi-sniffer298-result.txt',data || '');
    res.writeHead(200, {'content-type':'text/plain'}); res.end('ok');
  } else { res.writeHead(404); res.end(); }
});
server.listen(55116,'127.0.0.1',()=>console.log('PORT '+server.address().port));
