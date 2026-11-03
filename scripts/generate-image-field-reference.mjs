import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'),
  fixture = path.join(root, 'test-support/source-image-field'),
  work = path.join(root, '.htyf/image-field-reference');
fs.mkdirSync(work, { recursive: true });
const sha = p =>
  crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const extraction = JSON.parse(
  fs.readFileSync(path.join(fixture, 'extraction.json')),
);
for (const [p, expected] of Object.entries(extraction.copies))
  if (sha(path.join(fixture, p)) !== expected)
    throw Error(`Source copy changed: ${p}`);
const cases = [];
const add = (kind, row) =>
  cases.push({ name: `${kind}/${cases.length}`, kind, ...row });
for (const width of [180, 264, 368, 640])
  for (const scale of [0.8, 1, 1.5, 2, 3])
    for (const progress of [0, 0.01, 0.25, 0.5, 0.75, 1])
      for (const stroke of [1, 2])
        for (const empty of [false, true])
          add('layout', {
            width,
            labelWidth: 66 * scale,
            labelHeight: 16 * scale,
            inputHeight: 24 * scale,
            inputBaseline: 18 * scale,
            hintHeight: 24 * scale,
            hintBaseline: 18 * scale,
            progress,
            stroke,
            empty,
          });
// Explicit differing hint/input metrics and unavailable-space label constraints.
for (const width of [60, 100, 264])
  for (const progress of [0, 0.5, 1])
    add('layout', {
      width,
      labelWidth: 200,
      labelHeight: 32,
      inputHeight: 48,
      inputBaseline: 36,
      hintHeight: 72,
      hintBaseline: 50,
      progress,
      stroke: 2,
      empty: true,
    });
for (const [width, height] of [
  [368, 56],
  [264, 80],
  [24, 20],
])
  for (const radius of [0, 16, 40])
    for (const stroke of [1, 1.25, 2])
      for (const gapStart of [0, 4, 16, 250])
        for (const gapExtent of [0, 48, 400])
          for (const progress of [0, 0.01, 0.25, 0.5, 1])
            add('border', {
              width,
              height,
              radius,
              stroke,
              gapStart,
              gapExtent,
              progress,
            });
const write = (name, value) =>
  fs.writeFileSync(path.join(fixture, name), JSON.stringify(value) + '\n');
write('cases.json', cases);
const config = path.join(work, 'package_config.json');
fs.writeFileSync(config, JSON.stringify({ configVersion: 2, packages: [] }));
const dart = path.join(root, '.htyf/tools/dart-3.13.7/dart-sdk/bin/dart');
function run(args) {
  const result = spawnSync(dart, args, {
    cwd: work,
    env: {
      ...process.env,
      DART_SUPPRESS_ANALYTICS: 'true',
      DART_CACHE: path.join(work, 'cache'),
    },
    encoding: 'utf8',
    maxBuffer: 25 * 1024 * 1024,
  });
  if (result.error || result.status !== 0)
    throw Error(result.error?.message ?? result.stderr);
  return result.stdout + result.stderr;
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
    ['layout', 'border'].map(kind => [
      kind,
      cases.filter(r => r.kind === kind).length,
    ]),
  ),
  sourceFiles: Object.fromEntries(
    [...Object.keys(extraction.copies), 'probe.dart'].map(p => [
      p,
      sha(path.join(fixture, p)),
    ]),
  ),
  scope: extraction.scope,
});
console.log(
  `Generated ${cases.length} actual Source field layout/transform and outline vector scenarios`,
);
