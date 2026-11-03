import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fixture = path.join(root, 'test-support/source-nested-scroll'),
  work = path.join(root, '.htyf/nested-scroll-reference');
fs.mkdirSync(work, { recursive: true });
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
    maxBuffer: 20 * 1024 * 1024,
  });
  if (r.error || r.status !== 0) throw Error(r.error?.message ?? r.stderr);
  return r.stdout + r.stderr;
}
const sdk = run(['--version']).trim();
if (!sdk.includes('Dart SDK version: 3.13.7 '))
  throw Error('Dart3.13.7 required');
const sha = b => crypto.createHash('sha256').update(b).digest('hex'),
  extraction = JSON.parse(
    fs.readFileSync(path.join(fixture, 'extraction.json')),
  );
for (const [file, meta] of Object.entries(extraction.parts)) {
  const s = fs.readFileSync(path.join(fixture, file), 'utf8');
  let start;
  if (file === 'coordinator-source.dart')
    start = s.indexOf('  void applyUserOffset(');
  else if (file === 'position-source.dart')
    start = s.indexOf('  double applyClampedDragUpdate(');
  else if (file === 'clamping-source.dart')
    start = s.indexOf('  double applyBoundaryConditions(');
  else start = s.indexOf('  double frictionFactor(');
  if (sha(s.slice(start, -2)) !== meta.bodySha256)
    throw Error(`Source ${file} changed; re-audit before regeneration`);
}
const cases = [],
  shapes = [
    [],
    [0],
    [45],
    [420],
    [-30],
    [445],
    [-15, 40],
    [160, 0],
    [430, -25],
  ];
for (const mode of ['drag', 'pointer'])
  for (const physics of ['clamp', 'bounce'])
    for (const floatHeader of [false, true])
      for (const pixels of [0, 30, 90])
        for (let i = 0; i < shapes.length; i++) {
          const steps = [
            -10, -50, -200, 25, 50, 250, -1e-11, 1e-11, -300, 80,
          ].map(d => (mode === 'drag' ? d : -d));
          cases.push({
            name: `${mode}/${physics}/${floatHeader}/${pixels}/${i}`,
            mode,
            floatHeader,
            outer: { pixels, min: 0, max: 90, viewport: 600, physics: 'clamp' },
            inner: shapes[i].map(p => ({
              pixels: p,
              min: 0,
              max: 420,
              viewport: 510,
              physics,
            })),
            steps,
          });
        }
const write = (name, data) =>
  fs.writeFileSync(path.join(fixture, name), JSON.stringify(data) + '\n');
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
  steps: cases.reduce((n, c) => n + c.steps.length, 0),
  sourceFiles: Object.fromEntries(
    [...Object.keys(extraction.parts), 'probe.dart'].map(p => [
      p,
      sha(fs.readFileSync(path.join(fixture, p))),
    ]),
  ),
  scope:
    'Actual extracted coordinator drag/pointer, position clamping/full updates, clamping/bouncing physics, combined metrics and nest/unnest methods. Lifecycle/notifications are adapters; no subsequent ballistic tick, engine layout, native gestures or frames.',
});
console.log(
  `Generated ${cases.length} actual Source coordinator scenarios / ${cases.length * 10} input steps`,
);
