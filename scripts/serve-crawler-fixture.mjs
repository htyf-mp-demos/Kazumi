// Local, original test media only. No external service or account is involved.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const media = path.join(root, '.htyf/test-media');
const port = 8790;
const base = `http://127.0.0.1:${port}`;
const log = path.join(media, 'requests.ndjson');
function rule(mode) {
  return {
    name: `HTYF-本地-${mode}`,
    version: '1',
    api: '9',
    type: 'anime',
    baseURL: base,
    useWebview: mode !== 'direct',
    useNativePlayer: true,
    useLegacyParser: mode === 'legacy',
    muliSources: true,
    userAgent: '',
    referer: base,
    usePost: false,
    adBlocker: false,
    searchMode: 'api',
    chapterMode: 'xpath',
    searchApiConfig: {
      request: { url: `${base}/api/search`, query: { q: '@keyword', mode } },
    },
    chapterRoads: '//div[@class="road"]',
    chapterResult: './a',
  };
}
http
  .createServer((req, res) => {
    const url = new URL(req.url ?? '/', base),
      pathname = url.pathname;
    fs.appendFileSync(
      log,
      JSON.stringify({
        at: new Date().toISOString(),
        path: url.pathname,
        headers: req.headers,
      }) + '\n',
    );
    res.setHeader('Cache-Control', 'no-store');
    const send = (type, value) => {
      res.setHeader('Content-Type', type);
      res.end(value);
    };
    if (pathname === '/') return send('text/html; charset=utf-8', '<!doctype html><meta name="viewport" content="width=device-width"><h1>Kazumi 本地测试数据</h1><p>仅含原创测试画面，无账号或第三方内容。</p><a href="/rule.json?mode=direct&download=1">下载本地 direct 测试规则</a>');
    if (pathname === '/rule.json' && url.searchParams.has('download')) res.setHeader('Content-Disposition', 'attachment; filename="kazumi-local-direct.json"');
    if (pathname === '/rule.json')
      return send(
        'application/json',
        JSON.stringify(rule(url.searchParams.get('mode') ?? 'modern')),
      );
    if (pathname === '/api/search')
      return send(
        'application/json',
        JSON.stringify({
          data: [
            {
              name: 'HTYF 原创测试片',
              url: `${base}/chapter?mode=${url.searchParams.get('mode') ?? 'modern'}`,
            },
          ],
        }),
      );
    if (pathname === '/chapter') {
      const mode = url.searchParams.get('mode') ?? 'modern';
      const play = mode === 'direct' ? '/media/fixture.mp4' : `/player/${mode}`;
      return send(
        'text/html; charset=utf-8',
        `<div class="road"><a href="${play}">第1集</a><a href="${play}">第2集</a></div>`,
      );
    }
    if (pathname === '/player/modern')
      return send(
        'text/html',
        '<!doctype html><meta name="viewport" content="width=device-width"><p>Original test fixture</p><script>fetch("/media/stream",{headers:{"X-Kazumi-Fixture":"native-e2e"}}).then(r=>r.clone().text()).then(t=>document.title=t.startsWith("#EXTM3U")?"loaded":"failed")</script>',
      );
    if (pathname === '/player/legacy')
      return send(
        'text/html',
        `<iframe src="${base}/embed?url=${encodeURIComponent(`${base}/media/fixture.mp4`)}"></iframe>`,
      );
    if (pathname === '/embed')
      return send('text/html', '<p>Legacy decoder fixture</p>');
    const name =
      pathname === '/media/stream'
        ? 'fixture.m3u8'
        : pathname.slice('/media/'.length);
    if (
      !pathname.startsWith('/media/') ||
      !/^(fixture\.(mp4|m3u8)|segment-\d+\.ts)$/.test(name)
    ) {
      res.writeHead(404);
      return res.end();
    }
    if (
      name !== 'fixture.mp4' &&
      req.headers['x-kazumi-fixture'] !== 'native-e2e'
    ) {
      res.writeHead(403);
      return res.end('Missing media request header');
    }
    const file = path.join(media, name),
      size = fs.statSync(file).size;
    res.setHeader(
      'Content-Type',
      name.endsWith('.mp4')
        ? 'video/mp4'
        : name.endsWith('.ts')
          ? 'video/mp2t'
          : 'application/vnd.apple.mpegurl',
    );
    res.setHeader('Accept-Ranges', 'bytes');
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
    const start = range ? Number(range[1]) : 0;
    const end = range?.[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (start >= size || start > end) {
      res.writeHead(416, { 'Content-Range': `bytes */${size}` });
      return res.end();
    }
    if (range)
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${size}`,
        'Content-Length': end - start + 1,
      });
    else res.setHeader('Content-Length', size);
    fs.createReadStream(file, { start, end }).pipe(res);
  })
  .listen(port, '127.0.0.1', () =>
    console.log(`Local crawler/media fixture: ${base}/rule.json?mode=modern`),
  );
