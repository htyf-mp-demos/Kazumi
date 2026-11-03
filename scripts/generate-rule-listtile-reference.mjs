import fs from 'node:fs';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
const dir = 'test-support/source-rule-listtile',
  work = '.htyf/rule-listtile-reference';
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
for (const width of [120, 240, 440])
  for (const titleHeight of [12, 24, 48, 72])
    for (const subtitleHeight of [12, 20.02, 40.04])
      for (const ratio of [0.6, 0.75, 1])
        for (const direction of ['ltr', 'rtl'])
          for (const alignment of [
            'threeLine',
            'titleHeight',
            'top',
            'center',
            'bottom',
          ])
            for (const threeLine of [false, true])
              cases.push({
                width,
                titleHeight,
                subtitleHeight,
                titleBaseline: titleHeight * ratio,
                subtitleBaseline: subtitleHeight * ratio,
                direction,
                alignment,
                threeLine,
                dense: false,
                density: 0,
                leading: true,
                trailing: true,
              });
for (const width of [120, 240])
  for (const dense of [false, true])
    for (const density of [-1, 0, 1])
      for (const leading of [false, true])
        for (const trailing of [false, true])
          cases.push({
            width,
            titleHeight: 24,
            subtitleHeight: null,
            titleBaseline: null,
            subtitleBaseline: null,
            direction: 'ltr',
            alignment: 'threeLine',
            threeLine: false,
            dense,
            density,
            leading,
            trailing,
          });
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
const r = spawnSync(
  dart,
  [
    '--packages=' + work + '/package_config.json',
    dir + '/probe.dart',
    dir + '/cases.json',
  ],
  { env, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 },
);
if (r.error || r.status !== 0) throw Error(r.error?.message ?? r.stderr);
write('results.json', JSON.parse(r.stdout));
const sdk = spawnSync(dart, ['--version'], {
  env,
  encoding: 'utf8',
}).stdout.trim();
if (!sdk.includes('Dart SDK version: 3.13.7 ')) throw Error(sdk);
write('provenance.json', {
  generatedAt: new Date().toISOString(),
  sdk,
  cases: cases.length,
  counts: {
    subtitle: cases.filter(c => c.subtitleHeight !== null).length,
    singleLine: cases.filter(c => c.subtitleHeight === null).length,
  },
  ...extraction,
  copies: { ...extraction.copies, 'probe.dart': sha(dir + '/probe.dart') },
  resultFiles: Object.fromEntries(
    ['cases.json', 'results.json'].map(p => [p, sha(dir + '/' + p)]),
  ),
});
console.log(JSON.stringify({ cases: cases.length }));
