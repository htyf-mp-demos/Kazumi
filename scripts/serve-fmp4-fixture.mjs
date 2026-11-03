// Original local test pattern/sine only; temporary loopback fixture, no accounts.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const media = path.join(root, '.htyf/test-media/fmp4');
const port = Number(process.env.KAZUMI_FMP4_FIXTURE_PORT ?? 8791),
  base = `http://127.0.0.1:${port}`;
const key = Buffer.from(Array.from({ length: 16 }, (_, i) => i));
const iv = value => {
  const data = Buffer.alloc(16);
  data.writeUInt32BE(value, 12);
  return data;
};
const encrypt = (source, target, sequence) => {
  const cipher = crypto.createCipheriv('aes-128-cbc', key, iv(sequence));
  fs.writeFileSync(
    path.join(media, target),
    Buffer.concat([
      cipher.update(fs.readFileSync(path.join(media, source))),
      cipher.final(),
    ]),
  );
};
fs.writeFileSync(path.join(media, 'encrypted.key'), key);
encrypt('init.mp4', 'encrypted-init.mp4', 55);
for (let i = 0; i < 4; i++)
  encrypt(`segment-0${i}.m4s`, `encrypted-0${i}.m4s`, 42 + i);
fs.writeFileSync(
  path.join(media, 'encrypted.m3u8'),
  '#EXTM3U\n#EXT-X-VERSION:7\n#EXT-X-TARGETDURATION:2\n#EXT-X-MEDIA-SEQUENCE:42\n#EXT-X-PLAYLIST-TYPE:VOD\n#EXT-X-KEY:METHOD=AES-128,URI="encrypted.key",IV=0x37\n#EXT-X-MAP:URI="encrypted-init.mp4"\n#EXT-X-KEY:METHOD=AES-128,URI="encrypted.key"\n' +
    Array.from(
      { length: 4 },
      (_, i) => `#EXTINF:2,\nencrypted-0${i}.m4s\n`,
    ).join('') +
    '#EXT-X-ENDLIST\n',
);
const log = path.join(media, 'requests.ndjson');
http
  .createServer((req, res) => {
    const url = new URL(req.url ?? '/', base);
    fs.appendFileSync(
      log,
      JSON.stringify({
        at: new Date().toISOString(),
        path: url.pathname,
        range: req.headers.range ?? null,
        localReferer: req.headers.referer?.startsWith(base) ?? false,
      }) + '\n',
    );
    res.setHeader('Cache-Control', 'no-store');
    const send = (type, body) => {
      res.setHeader('Content-Type', type);
      res.end(body);
    };
    if (url.pathname === '/health')
      return send(
        'application/json',
        '{"ok":true,"kinds":["range","encrypted"]}',
      );
    const kind =
      url.searchParams.get('kind') === 'encrypted' ? 'encrypted' : 'range';
    if (url.pathname === '/api/search')
      return send(
        'application/json',
        JSON.stringify({
          data: [
            { name: `HTYF fMP4 ${kind}`, url: `${base}/chapter?kind=${kind}` },
          ],
        }),
      );
    if (url.pathname === '/chapter') {
      const file = kind === 'range' ? 'ranged.m3u8' : 'encrypted.m3u8';
      return send(
        'text/html; charset=utf-8',
        `<div class="road"><a href="/media/${file}">第1集</a><a href="/media/${file}">第2集</a></div>`,
      );
    }
    const name = url.pathname.slice('/media/'.length);
    if (
      !url.pathname.startsWith('/media/') ||
      !/^(?:fixture\.m3u8|ranged\.m3u8|single-stream\.mp4|init\.mp4|segment-0[0-3]\.m4s|encrypted(?:\.m3u8|\.key|-init\.mp4|-0[0-3]\.m4s))$/.test(
        name,
      )
    ) {
      res.writeHead(404);
      return res.end();
    }
    const file = path.join(media, name),
      size = fs.statSync(file).size;
    res.setHeader(
      'Content-Type',
      name.endsWith('.m3u8')
        ? 'application/vnd.apple.mpegurl'
        : name.endsWith('.mp4')
          ? 'video/mp4'
          : name.endsWith('.m4s')
            ? 'video/iso.segment'
            : 'application/octet-stream',
    );
    res.setHeader('Accept-Ranges', 'bytes');
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? ''),
      start = range ? Number(range[1]) : 0,
      end = range?.[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (start > end || start >= size) {
      res.writeHead(416, { 'Content-Range': `bytes */${size}` });
      return res.end();
    }
    res.writeHead(range ? 206 : 200, {
      ...(range ? { 'Content-Range': `bytes ${start}-${end}/${size}` } : {}),
      'Content-Length': end - start + 1,
    });
    fs.createReadStream(file, { start, end }).pipe(res);
  })
  .listen(port, '127.0.0.1', () =>
    console.log(
      `Original fMP4 fixture: ${base}/api/search?kind=range&q=fixture`,
    ),
  );
