import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'),
  fixture = path.join(root, 'test-support/source-image-search'),
  work = path.join(root, '.htyf/image-search-reference');
fs.mkdirSync(work, { recursive: true });
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const extraction = JSON.parse(
  fs.readFileSync(path.join(fixture, 'extraction.json')),
);
for (const [file, expected] of Object.entries(extraction.copies))
  if (sha(fs.readFileSync(path.join(fixture, file))) !== expected)
    throw Error(`Actual Source ${file} changed`);
const cases = [],
  add = (kind, row) =>
    cases.push({ name: `${kind}/${cases.length}`, kind, ...row });
for (const width of [320, 599, 600, 839, 840, 1600])
  for (const height of [239, 240, 439, 440, 800])
    for (const [windowWidth, windowHeight] of [
      [800, 1200],
      [1200, 800],
    ])
      for (const textScale of [1, 1.49, 1.5, 2])
        for (const showResults of [false, true])
          add('layout', {
            width,
            height,
            windowWidth,
            windowHeight,
            textScale,
            showResults,
          });
for (const value of [
  '',
  ' ',
  'https://a',
  'HTTP://EXAMPLE.COM:80/a/../b',
  'https://example.com/a b?q=x#hi',
  'http:a',
  '//example.com/a',
  'ftp://example.com',
  'http://',
  'https://?',
  'http://a:abc',
  'http://a:65536',
  'http://a:-1',
  'http://a:+80',
  'http://a:0x50',
  'http://a:-0x50',
  'http://a:9223372036854775807',
  'http://a:9223372036854775808',
  'http://a: 80 ',
  'http://a:1.0',
  'https://user:pass@a',
  'http://a@b@c',
  'http://[::1]/',
  'http://[bad]/',
  'http://[v1.test]/',
  'http://[fe80::1%25eth0]/',
  'http://a\\b',
  'http:\\a',
  'http:///a',
  'http://a%2fb',
  'http://a%zz',
  'https://例子.测试/图.png',
  'http://exa mple.test/',
  '\u0085https://example.test/a\u0085',
  '\ufeffhttps://a\u00a0',
  'https://a/[x]',
  'http://a:',
  'http://a\n',
  'http://a\u0000',
  'http://a/#x%zz',
])
  add('url', { value });
const json = raw => add('json', { raw });
for (const value of [
  null,
  [],
  0,
  true,
  '',
  {},
  { result: [] },
  { result: null },
  { result: [{}] },
  { result: [null] },
  { error: '服务提示', result: [{ filename: 'one', similarity: 0.9 }] },
  {
    result: [
      {
        anilist: {
          title: {
            chinese: ' 中文 ',
            native: '本地',
            romaji: 'romaji',
            english: 'English',
          },
        },
        episode: [1, 2.5, '3', null],
        from: 12.8,
        to: 71.1,
      },
    ],
  },
])
  json(JSON.stringify(value));
const ints = [
  '0',
  '-0',
  '1',
  '1.0',
  '1e0',
  '1.1',
  '9223372036854775807',
  '-9223372036854775808',
  '9223372036854775808',
  '-9223372036854775809',
  '1e999',
];
for (const n of ints) {
  json(`{"frameCount":${n},"result":[]}`);
  json(`{"result":[{"anilist":{"id":${n}},"episode":${n},"from":${n}}]}`);
  json(`{"result":[{"episode":${n},"from":${n},"to":${n},"similarity":${n}}]}`);
}
for (const similarity of [
  'null',
  '0',
  '-0.0',
  '0.0005',
  '0.005',
  '0.8695',
  '0.87',
  '0.8705',
  '0.99995',
  '1',
  '1e999',
  '-1',
])
  json(
    `{"result":[{"filename":"frame","similarity":${similarity},"episode":[1,2,2.5,"x",null],"from":3661.99,"to":3662.01}]}`,
  );
for (const from of ['null', '-1', '0', '0.999', '60.0', '1e20', '1e999'])
  for (const to of ['null', '0', '1', '60.999', '1e20', '1e999'])
    json(`{"result":[{"from":${from},"at":12.5,"to":${to}}]}`);
for (const title of [
  null,
  {},
  { chinese: '\u0085 番名 \u0085' },
  { chinese: ' ', native: ' 本地 ' },
  { romaji: 'R', english: 'E' },
  { english: ' E ' },
  { chinese: '\ufeff\u3000' },
])
  json(
    JSON.stringify({
      result: [{ anilist: { title }, filename: ' fallback ' }],
    }),
  );
const bad = [null, true, 2.5, 'text', [], {}];
for (const value of bad)
  for (const key of [
    'filename',
    'from',
    'similarity',
    'image',
    'video',
    'anilist',
    'episode',
  ])
    json(JSON.stringify({ result: [{ [key]: value }] }));
for (const value of bad) {
  for (const key of [
    'id',
    'isAdult',
    'genres',
    'title',
    'startDate',
    'coverImage',
    'studios',
    'relations',
    'externalLinks',
  ])
    json(JSON.stringify({ result: [{ anilist: { [key]: value } }] }));
  json(
    JSON.stringify({
      result: [
        {
          anilist: {
            studios: { edges: [{ node: { id: value }, isMain: true }] },
          },
        },
      ],
    }),
  );
  json(
    JSON.stringify({
      result: [
        {
          anilist: {
            relations: {
              edges: [
                { node: { title: { native: value } }, relationType: 'SEQUEL' },
              ],
            },
          },
        },
      ],
    }),
  );
}
for (const count of [2, 32, 33, 40, 80]) {
  const values = ['0', '-0.0', 'null', '0.5', '0.87', '1e999'];
  json(
    `{"result":[${Array.from({ length: count }, (_, i) => `{"filename":"row${i}","similarity":${values[i % values.length]}}`).join(',')}]}`,
  );
}
json(
  '{"result":[{"episode":[9223372036854775807,-9223372036854775808,1.0,1e20]}]}',
);
const write = (file, data) =>
  fs.writeFileSync(path.join(fixture, file), JSON.stringify(data) + '\n');
write('cases.json', cases);
const config = path.join(work, 'package_config.json');
fs.writeFileSync(config, JSON.stringify({ configVersion: 2, packages: [] }));
const dart =
  process.env.KAZUMI_REFERENCE_DART ??
  path.join(root, '.htyf/tools/dart-3.13.7/dart-sdk/bin/dart');
function run(args) {
  const r = spawnSync(dart, args, {
    cwd: work,
    env: {
      ...process.env,
      DART_SUPPRESS_ANALYTICS: 'true',
      PUB_CACHE: path.join(root, '.htyf/tools/pub-cache'),
    },
    encoding: 'utf8',
    maxBuffer: 15 * 1024 * 1024,
  });
  if (r.error || r.status !== 0) throw Error(r.error?.message ?? r.stderr);
  return r.stdout + r.stderr;
}
const sdk = run(['--version']).trim();
if (!sdk.includes('Dart SDK version: 3.13.7 '))
  throw Error('Dart3.13.7 required');
write(
  'results.json',
  JSON.parse(
    run([
      `--packages=${config}`,
      path.join(fixture, 'probe.dart'),
      path.join(fixture, 'cases.json'),
    ]),
  ),
);
write('provenance.json', {
  generatedAt: new Date().toISOString(),
  sdk,
  cases: cases.length,
  counts: Object.fromEntries(
    ['layout', 'url', 'json'].map(k => [
      k,
      cases.filter(c => c.kind === k).length,
    ]),
  ),
  sourceFiles: Object.fromEntries(
    [...Object.keys(extraction.copies), 'probe.dart'].map(p => [
      p,
      sha(fs.readFileSync(path.join(fixture, p))),
    ]),
  ),
  scope:
    'Actual complete Source model, display/Uri helpers and layout expressions with explicit dimensions. No Flutter widget/layout/picker/network/keyboard/native paint execution.',
});
console.log(
  `Generated ${cases.length} actual Source image-search model/helper/layout scenarios`,
);
