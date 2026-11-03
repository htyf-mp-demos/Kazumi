import fs from 'node:fs';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
const dir = 'test-support/source-rule-field',
  work = '.htyf/rule-field-reference';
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
for (const width of [60, 264, 480])
  for (const scale of [1, 1.5, 2, 3])
    for (const lines of [4, 5, 8])
      for (const progress of [0, 0.5, 1])
        for (const stroke of [0, 2])
          for (const empty of [true, false])
            for (const errorLines of [0, 1, 4])
              cases.push({
                kind: 'layout',
                width,
                progress,
                stroke,
                empty,
                labelWidth: 66 * scale,
                labelHeight: 16 * scale,
                labelBaseline: 12.5 * scale,
                inputHeight: 24 * scale * lines,
                inputBaseline: 18 * scale,
                hintHeight: 24 * scale,
                hintBaseline: 18 * scale,
                errorHeight: 15.96 * scale * errorLines,
                errorBaseline: errorLines ? 12 * scale : 0,
              });
for (const scale of [0.8, 1, 1.5, 2, 3])
  for (const lines of [0, 1, 3, 3.8, 4, 4.1, 5, 7.9, 8, 9, 20])
    cases.push({
      kind: 'height',
      width: 264,
      lineHeight: 24 * scale,
      textHeight: 24 * scale * lines,
    });
for (const value of [
  0, 0.01, 0.1, 0.24999, 0.25, 0.25001, 0.5, 0.74999, 0.75, 0.75001, 0.9, 0.99,
  1,
])
  cases.push({ kind: 'shake', value });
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
const run = spawnSync(
  dart,
  [
    '--packages=' + work + '/package_config.json',
    dir + '/probe.dart',
    dir + '/cases.json',
  ],
  { env, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 },
);
if (run.error || run.status !== 0)
  throw Error(run.error?.message ?? run.stderr);
write('results.json', JSON.parse(run.stdout));
const sdk = spawnSync(dart, ['--version'], {
  env,
  encoding: 'utf8',
}).stdout.trim();
if (!sdk.includes('Dart SDK version: 3.13.7 ')) throw Error(sdk);
const counts = Object.fromEntries(
  ['layout', 'height', 'shake'].map(k => [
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
  resultFiles: Object.fromEntries(
    ['cases.json', 'results.json'].map(p => [p, sha(dir + '/' + p)]),
  ),
});
console.log(JSON.stringify({ cases: cases.length, counts }));
