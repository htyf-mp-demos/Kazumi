// Loopback-only result sink for the dedicated iOS script engine probes.
const http = require('node:http');
const fs = require('node:fs');
const port = Number(process.env.KAZUMI_PROBE_PORT || 55126);
const resultPath = process.env.KAZUMI_PROBE_RESULT || '/private/tmp/kazumi-script-engine307-result.json';
http.createServer((request, response) => {
  const url = new URL(request.url, `http://127.0.0.1:${port}`);
  if (url.pathname !== '/report') {
    response.writeHead(404).end();
    return;
  }
  fs.writeFileSync(resultPath, url.searchParams.get('result') || '');
  response.end('ok');
}).listen(port, '127.0.0.1', () => console.log(`probe ${port} ready`));
