import fs from 'node:fs';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
const dir = 'test-support/source-rule-dialog',
  work = '.htyf/rule-dialog-reference';
fs.mkdirSync(work, { recursive: true });
const read = p => JSON.parse(fs.readFileSync(p, 'utf8')),
  sha = p =>
    crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex'),
  write = (p, v) =>
    fs.writeFileSync(dir + '/' + p, JSON.stringify(v, null, 2) + '\n');
const extraction = read(dir + '/extraction.json');
for (const [p, h] of Object.entries(extraction.sourceFiles))
  if (sha(p) !== h) throw Error(p);
for (const [p, h] of Object.entries(extraction.copies))
  if (sha(dir + '/' + p) !== h) throw Error(p);
const cases = [];
for (const width of [0, 40, 128, 216, 480])
  for (const children of [
    [],
    [[64, 48]],
    [
      [64, 48],
      [120, 48],
    ],
    [
      [20, 24],
      [40, 48],
      [80, 64],
    ],
    [
      [400, 100],
      [100, 60],
    ],
  ])
    for (const textDirection of ['ltr', 'rtl'])
      for (const alignment of [
        null,
        'start',
        'end',
        'center',
        'spaceBetween',
        'spaceAround',
        'spaceEvenly',
      ])
        for (const overflowAlignment of ['start', 'end', 'center'])
          for (const direction of ['down', 'up'])
            cases.push({
              kind: 'overflow',
              width,
              children,
              textDirection,
              alignment,
              overflowAlignment,
              direction,
              spacing: 8,
              overflowSpacing: 8,
              maxHeight: 700,
            });
for (const scale of [0.5, 0.8, 1, 1.001, 1.5, 1.999, 2, 2.001, 2.5, 3, 4]) {
  cases.push({ kind: 'padding', scale });
  for (const [a, b, d] of [
    [
      [24, 0, 24, 0],
      [12, 0, 12, 0],
      [6, 0, 6, 0],
    ],
    [
      [16, 0, 24, 0],
      [8, 0, 12, 0],
      [4, 0, 6, 0],
    ],
    [
      [12, 8, 12, 8],
      [8, 0, 8, 0],
      [4, 0, 4, 0],
    ],
  ])
    cases.push({ kind: 'buttonPadding', scale, a, b, d });
}
for (const available of [0, 40, 280, 306, 480, 560])
  for (const intrinsic of [0, 64, 480, 496, 512, 528, 560, 900])
    cases.push({ kind: 'intrinsic', available, intrinsic });
for (const width of [20, 64, 88, 200])
  for (const height of [20, 40, 48, 60, 100])
    for (const maxWidth of [30, 1000])
      cases.push({ kind: 'tap', width, height, maxWidth, maxHeight: 700 });
write('cases.json', cases);
fs.writeFileSync(
  work + '/package_config.json',
  JSON.stringify({ configVersion: 2, packages: [] }),
);
const dart = '.htyf/tools/dart-3.13.7/dart-sdk/bin/dart',
  env = {
    ...process.env,
    DART_SUPPRESS_ANALYTICS: 'true',
    PUB_CACHE: process.cwd() + '/.htyf/tools/pub-cache',
  };
const result = spawnSync(
  dart,
  [
    '--packages=' + work + '/package_config.json',
    dir + '/probe.dart',
    dir + '/cases.json',
  ],
  { env, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 },
);
if (result.error || result.status !== 0)
  throw Error(result.error?.message ?? result.stderr);
write('results.json', JSON.parse(result.stdout));
const sdk = spawnSync(dart, ['--version'], {
  env,
  encoding: 'utf8',
}).stdout.trim();
if (!sdk.includes('Dart SDK version: 3.13.7 ')) throw Error(sdk);
const counts = Object.fromEntries(
  ['overflow', 'padding', 'buttonPadding', 'intrinsic', 'tap'].map(k => [
    k,
    cases.filter(c => c.kind === k).length,
  ]),
);
write('provenance.json', {
  generatedAt: new Date().toISOString(),
  sdk,
  cases: cases.length,
  counts,
  ...extraction,
  copies: { ...extraction.copies, 'probe.dart': sha(dir + '/probe.dart') },
  resultFiles: Object.fromEntries(
    ['cases.json', 'results.json'].map(p => [p, sha(dir + '/' + p)]),
  ),
});
console.log(JSON.stringify({ cases: cases.length, counts }));
