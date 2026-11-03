import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fixture = path.join(root, 'test-support/source-tab-motion');
const work = path.join(root, '.htyf/tab-motion-reference');
const dart =
  process.env.KAZUMI_REFERENCE_DART ??
  path.join(root, '.htyf/tools/dart-3.13.7/dart-sdk/bin/dart');
fs.mkdirSync(work, { recursive: true });
const env = {
  ...process.env,
  DART_SUPPRESS_ANALYTICS: 'true',
  PUB_CACHE: path.join(root, '.htyf/tools/pub-cache'),
};
function run(args) {
  const result = spawnSync(dart, args, {
    cwd: work,
    env,
    encoding: 'utf8',
    maxBuffer: 4 * 1024 * 1024,
  });
  if (result.error || result.status !== 0)
    throw Error(result.error?.message ?? result.stderr);
  return result.stdout + result.stderr;
}
const sdk = run(['--version']).trim();
if (!sdk.includes('Dart SDK version: 3.13.7 '))
  throw Error('Dart3.13.7 required');
const source = fs.readFileSync(path.join(fixture, 'source.dart'), 'utf8');
const extraction = JSON.parse(
  fs.readFileSync(path.join(fixture, 'extraction.json'), 'utf8'),
);
const excerpt = source.slice(source.indexOf('  // Ease out sine'), -2);
if (
  crypto.createHash('sha256').update(excerpt).digest('hex') !==
  extraction.excerptSha256
)
  throw Error(
    'Extracted Flutter methods changed; re-audit the installed Source before generating references',
  );
const cases = [];
for (const rtl of [false, true]) {
  for (let previousIndex = 0; previousIndex < 7; previousIndex++) {
    for (let index = 0; index < 7; index++) {
      if (index === previousIndex) continue;
      for (const t of [0, 0.125, 0.25, 0.5, 0.75, 0.875, 1]) {
        cases.push({
          name: `tap/${rtl}/${previousIndex}/${index}/${t}`,
          index,
          previousIndex,
          indexIsChanging: true,
          value: previousIndex + (index - previousIndex) * t,
          width: 362 / 7,
          count: 7,
          rtl,
        });
      }
      cases.push({
        name: `completed/${rtl}/${previousIndex}/${index}`,
        index,
        previousIndex,
        indexIsChanging: false,
        completed: true,
        value: index,
        width: 362 / 7,
        count: 7,
        rtl,
      });
    }
    for (const delta of [-1, 1]) {
      for (const t of [0, 0.125, 0.25, 0.5, 0.75, 0.875, 1]) {
        const value = previousIndex + delta * t;
        if (value < 0 || value > 6) continue;
        cases.push({
          name: `swipe/${rtl}/${previousIndex}/${delta}/${t}`,
          index: previousIndex,
          previousIndex,
          indexIsChanging: false,
          value,
          width: 362 / 7,
          count: 7,
          rtl,
        });
      }
    }
  }
  for (const [index, previousIndex, value, changing] of [
    [6, 0, 2.3, true],
    [1, 6, 3.8, true],
    [2, 0, 5.8, true],
    [5, 6, 0.2, true],
    [0, 0, -0.25, false],
    [6, 6, 6.25, false],
  ]) {
    cases.push({
      name: `interrupted/${rtl}/${index}/${previousIndex}/${value}`,
      index,
      previousIndex,
      indexIsChanging: changing,
      value,
      width: 362 / 7,
      count: 7,
      rtl,
    });
  }
}
const write = (name, value) =>
  fs.writeFileSync(path.join(fixture, name), JSON.stringify(value) + '\n');
write('cases.json', cases);
const config = path.join(work, 'package_config.json');
fs.writeFileSync(config, JSON.stringify({ configVersion: 2, packages: [] }));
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
  sourceSha256: crypto
    .createHash('sha256')
    .update(fs.readFileSync(path.join(fixture, 'source.dart')))
    .digest('hex'),
  scope:
    'Actual extracted Flutter elastic methods executed in Dart with fixed-width Rect/controller adapters. No Flutter engine, touch or frame-timing acceptance.',
});
console.log(`Generated ${cases.length} Dart indicator edge observations`);
