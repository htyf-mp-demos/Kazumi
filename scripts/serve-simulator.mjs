import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.KAZUMI_DEBUG_PORT ?? 8787);
const base = `http://127.0.0.1:${port}`;
function config() {
  return {
    ...JSON.parse(
      fs.readFileSync(path.join(root, 'artifacts/ios/app.json'), 'utf8'),
    ),
    development: true,
    appUrlConfig: `${base}/app.json`,
    zipUrl: `${base}/dist.dgz`,
  };
}
http
  .createServer((req, res) => {
    const file = new URL(req.url ?? '/', base).pathname;
    res.setHeader('Cache-Control', 'no-store');
    if (file === '/') {
      const link = `htyf://mp?data=${encodeURIComponent(JSON.stringify(config()))}`;
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end(
        `<meta name="viewport" content="width=device-width,initial-scale=1"><title>Kazumi 本地调试</title><h1>Kazumi ${config().version}</h1><p>仅本机模拟器使用</p><a id="launch" href="${link}">打开当前 Kazumi 调试包</a>`,
      );
      return;
    }
    if (file === '/app.json') {
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(config()));
      return;
    }
    if (file === '/source.json') {
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ name: 'Kazumi 本机调试源', version: config().version,
        list: [{ appid: config().appid, appUrlConfig: `${base}/app.json` }] }));
      return;
    }
    if (file !== '/dist.dgz') {
      res.writeHead(404);
      res.end();
      return;
    }
    res.setHeader('Content-Type', 'application/octet-stream');
    fs.createReadStream(path.join(root, 'artifacts/ios/dist.dgz')).pipe(res);
  })
  .listen(port, '127.0.0.1', () => {
    const url = `htyf://mp?data=${encodeURIComponent(JSON.stringify(config()))}`;
    fs.mkdirSync(path.join(root, '.htyf'), { recursive: true });
    fs.writeFileSync(path.join(root, '.htyf/simulator-link.txt'), url + '\n');
    console.log(`Simulator package server: ${base}\n${url}`);
  });
