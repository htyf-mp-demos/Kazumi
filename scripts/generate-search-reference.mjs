import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fixture = path.join(root, 'test-support/source-search'),
  work = path.join(root, '.htyf/search-reference');
fs.mkdirSync(work, { recursive: true });
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const extraction = JSON.parse(
  fs.readFileSync(path.join(fixture, 'extraction.json')),
);
for (const [file, expected] of Object.entries(extraction.files)) {
  if (sha(fs.readFileSync(path.join(fixture, file))) !== expected)
    throw Error(`Actual Source ${file} changed; re-audit before regenerating`);
}
const queries = [
  '',
  '   ',
  '葬送的芙莉莲',
  'hello\tworld\n名字',
  'id:0',
  'id:00012',
  'id:12id:34',
  'amid:123尾',
  'ID:9223372036854775807',
  'id:9223372036854775808',
  'id:18446744073709551615',
  'tag:治愈 tag:治愈 tag:校园',
  'tag:aTAG:btag:c',
  'foo tag: tag:空',
  'tag:AbC sort:RANK',
  'sort:unknown',
  'sort:heat sort:rank',
  'score:..',
  'score:.5..7.5',
  'score:7.55..9.95',
  'rank:..',
  'rank:0001..0009',
  'rank:9223372036854775807..9223372036854775808',
  'score:' + '9'.repeat(400) + '..10',
  'date:2026-99-88..2020-00-00',
  'weekday:7,1,1,3',
  'weekday:2,8,1',
  'weekday:8,1',
  'nsfw:true 普通关键字',
  '\u00a0tag:治疗\ufeffsort:score\u3000名字',
  'tag:运动date:2026-01-01..2026-02-01sort:score',
];
for (const year of ['0000', '0001', '0099', '1900', '2000', '2026', '9999'])
  for (let q = 1; q <= 4; q++)
    queries.push(`keyword season:${year}q${q} date:2020-01-01..2020-05-06`);
const tokens = [
  'id:0',
  'tag:治愈',
  'tag:校园',
  'sort:rank',
  'season:2026Q1',
  'date:2020-01-01..2020-03-03',
  'rank:1..100',
  'score:7.55..10',
  'weekday:7,1',
  'nsfw:true',
];
for (const first of tokens)
  for (const second of tokens)
    for (const sep of [' ', ''])
      queries.push(`名称 ${first}${sep}${second} 余下`);
const cases = queries.map((query, i) => ({ name: `query/${i}`, query }));
for (const min of [null, 0, -0, 0.05, 0.15, 1.25, 7.55, 9.95, 10])
  for (const max of [null, 0, 0.05, 7.55, 10])
    cases.push({
      name: `score/${cases.length}`,
      state: {
        keyword: '  名称 ',
        tags: [' 治愈 ', '治愈', ''],
        sort: 'score',
        scoreRange: {
          min: min === null ? null : Object.is(min, -0) ? '-0.0' : String(min),
          max: max === null ? null : String(max),
        },
        weekdays: [7, 2, 2, 1],
      },
    });
for (const state of [
  {
    id: '123',
    keyword: '名称',
    tags: ['校园'],
    sort: 'rank',
    season: '2026Q1',
  },
  {
    keyword: '名称',
    season: 'bad',
    dateRange: { start: '', end: 'x' },
    rankRange: { min: null, max: null },
  },
  { keyword: '名称', sort: '', season: '2026Q1' },
  { keyword: '名称', rankRange: { min: '9223372036854775807', max: null } },
])
  cases.push({ name: `draft/${cases.length}`, state });
const write = (n, v) =>
  fs.writeFileSync(path.join(fixture, n), JSON.stringify(v) + '\n');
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
    maxBuffer: 10 * 1024 * 1024,
  });
  if (r.error || r.status !== 0) throw Error(r.error?.message ?? r.stderr);
  return r.stdout + r.stderr;
}
const sdk = run(['--version']).trim();
if (!sdk.includes('Dart SDK version: 3.13.7 '))
  throw Error('Dart3.13.7 required');
const results = JSON.parse(
  run([
    `--packages=${config}`,
    path.join(fixture, 'probe.dart'),
    path.join(fixture, 'cases.json'),
  ]),
);
write('results.json', results);
write('provenance.json', {
  generatedAt: new Date().toISOString(),
  sdk,
  cases: cases.length,
  sourceFiles: Object.fromEntries(
    [...Object.keys(extraction.files), 'probe.dart'].map(p => [
      p,
      sha(fs.readFileSync(path.join(fixture, p))),
    ]),
  ),
  scope:
    'Complete actual Source parser/date code and extracted label helpers, no Flutter engine or network. Preserves current Source month arguments and token/case/numeric semantics.',
});
console.log(
  `Generated ${cases.length} actual Source search parser/filter/display scenarios`,
);
