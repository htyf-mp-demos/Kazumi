const http = require('node:http');
const fs = require('node:fs');
http.createServer((req,res) => {
  if (req.url.startsWith('/report?')) {
    const data = new URL(req.url,'http://127.0.0.1').searchParams.get('result');
    fs.writeFileSync('/private/tmp/kazumi-native-network299-result.txt',data || '');
    res.writeHead(200, {'content-type':'text/plain'}); res.end('ok');
  } else { res.writeHead(404); res.end(); }
}).listen(55117,'127.0.0.1',()=>console.log('PORT 55117'));
