import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'),
  fixture = path.join(root, 'test-support/source-collect'),
  work = path.join(root, '.htyf/collect-reference');
fs.mkdirSync(work, { recursive: true });
const sha = p =>
  crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const extraction = JSON.parse(
  fs.readFileSync(path.join(fixture, 'extraction.json')),
);
for (const [p, h] of Object.entries(extraction.copies))
  if (sha(path.join(fixture, p)) !== h) throw Error(`Source copy changed:${p}`);
const cases = [],
  add = (kind, row) =>
    cases.push({ name: `${kind}/${cases.length}`, kind, ...row });
const base = Array.from({ length: 40 }, (_, i) => ({
  id: i + 1,
  name: ['Alpha', 'beta', 'İstanbul', '标题\nTest', '😀 title', '\u212aK'][
    i % 6
  ],
  nameCn: [' 中文 ', '', '番剧', '\u0085', '同名', '中文'][i % 6],
  aliases: [['别名', 'Alias', 'BETA', '\u0130', 'alpha test'][i % 5]],
  score: [0, 8.5, 8.5, -0, 9, 'NaN', 'Infinity'][i % 7],
  date: [
    '2020-01-02',
    '2024-02-30',
    'invalid',
    '2001-12-20T01:00:00.000001Z',
    '2001-12-20T01:00:00.000002Z',
    '0000-01-01',
    '2020-00-01',
  ][i % 7],
  time: [0, 1000, 3000, 3000, -1000][i % 5],
  type: i % 8,
}));
for (const items of [base, base.slice().reverse()])
  for (const query of [
    '',
    ' ',
    '中文',
    'alpha beta',
    '别名 alpha',
    '\u0085中文\u0085',
    '标题 Test',
    'İ',
    'i',
    '😀',
    'NOT FOUND',
    'BETA\nAlias',
  ])
    for (const type of [null, 1, 2, 3, 4, 5])
      for (const sort of ['recentlyChanged', 'title', 'rating', 'airDate'])
        add('query', { items, query, type, sort });
for (const date of [
  '',
  '2020-01-01',
  '20200101',
  '2020-02-30',
  '2020-00-00',
  '2020-99-99',
  '0000-01-01',
  '-0001-01-01',
  '+123456-12-31',
  '2020-01-01T01:02:03.123456789Z',
  '2020-01-01 99:99:99,9-99:99',
  '2019-01-01T00:00:00+08',
  '2019-01-01Z',
  '2020-01-01\n',
  '2020-01-01 ',
  'bad',
  '275760-09-13T00:00:00.000000Z',
  '275760-09-13T00:00:00.000001Z',
])
  add('date', { date });
for (const width of [320, 599, 600, 839, 1200, 1800])
  for (const height of [320, 321, 700])
    for (const [windowWidth, windowHeight] of [
      [402, 874],
      [874, 402],
    ])
      for (const scale of [0.8, 1, 1.5, 2, 3])
        for (const mobile of [true, false])
          add('layout', {
            width,
            height,
            windowWidth,
            windowHeight,
            scale,
            mobile,
          });
for (const width of [80, 112, 159.99, 160, 200, 300])
  for (const scale of [0.8, 1, 1.49, 1.5, 2, 3])
    for (const rating of [true, false])
      for (const status of [true, false])
        add('poster', { width, scale, rating, status });
const write = (name, v) =>
  fs.writeFileSync(path.join(fixture, name), JSON.stringify(v) + '\n');
write('cases.json', cases);
const config = path.join(work, 'package_config.json');
fs.writeFileSync(config, JSON.stringify({ configVersion: 2, packages: [] }));
const dart = path.join(root, '.htyf/tools/dart-3.13.7/dart-sdk/bin/dart');
function run(args) {
  const r = spawnSync(dart, args, {
    cwd: work,
    encoding: 'utf8',
    env: {
      ...process.env,
      DART_SUPPRESS_ANALYTICS: 'true',
      DART_CACHE: path.join(work, 'cache'),
    },
    maxBuffer: 40 * 1024 * 1024,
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
  timeZone: process.env.TZ ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
  cases: cases.length,
  counts: Object.fromEntries(
    ['query', 'date', 'layout', 'poster'].map(k => [
      k,
      cases.filter(r => r.kind === k).length,
    ]),
  ),
  sourceFiles: Object.fromEntries(
    [...Object.keys(extraction.copies), 'probe.dart'].map(p => [
      p,
      sha(path.join(fixture, p)),
    ]),
  ),
  scope:
    'Actual Source query/type/poster methods and layout expressions with explicit model/text-scale/viewport adapters. No storage/network/widget/native gesture/paint.',
});
console.log(
  `Generated ${cases.length} actual Source collection query/layout/poster scenarios`,
);
