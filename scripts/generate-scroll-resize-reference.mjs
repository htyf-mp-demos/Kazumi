import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fixture = path.join(root, 'test-support/source-nested-scroll');
const work = path.join(root, '.htyf/scroll-resize-reference');
fs.mkdirSync(work, { recursive: true });
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const extraction = JSON.parse(
  fs.readFileSync(path.join(fixture, 'resize-extraction.json')),
);
const source = fs.readFileSync(
  path.join(fixture, 'resize-source.dart'),
  'utf8',
);
if (
  sha(
    source.slice(
      source.indexOf('  double adjustPositionForNewDimensions('),
      -2,
    ),
  ) !== extraction.bodySha256
)
  throw Error('Source resize method changed; re-audit before regenerating');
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
const cases = [];
for (const min of [-20, 0])
  for (const max of [0, 90, 500])
    for (const pixels of [min - 30, min, (min + max) / 2, max, max + 30])
      for (const minDelta of [0, 20])
        for (const maxDelta of [-60, 0, 60])
          for (const pixelDelta of [-10, 0, 10])
            for (const velocity of [-1200, 0, 1200])
              for (const scrolling of [false, true]) {
                const nextMin = min + minDelta;
                const nextMax = Math.max(nextMin, max + maxDelta);
                cases.push({
                  old: { min, max, pixels },
                  next: {
                    min: nextMin,
                    max: nextMax,
                    pixels: pixels + pixelDelta,
                  },
                  velocity,
                  scrolling,
                });
              }
const write = (name, data) =>
  fs.writeFileSync(path.join(fixture, name), JSON.stringify(data) + '\n');
write('resize-cases.json', cases);
const config = path.join(work, 'package_config.json');
fs.writeFileSync(config, JSON.stringify({ configVersion: 2, packages: [] }));
const results = JSON.parse(
  run([
    `--packages=${config}`,
    path.join(fixture, 'resize-probe.dart'),
    path.join(fixture, 'resize-cases.json'),
  ]),
);
write('resize-results.json', results);
write('resize-provenance.json', {
  generatedAt: new Date().toISOString(),
  sdk,
  cases: cases.length,
  sourceFiles: Object.fromEntries(
    ['resize-source.dart', 'resize-probe.dart'].map(p => [
      p,
      sha(fs.readFileSync(path.join(fixture, p))),
    ]),
  ),
  scope:
    'Actual Source RangeMaintainingScrollPhysics method with the default parent new-pixel result. Finite Timeline extents; no native layout scheduling.',
});
console.log(`Generated ${cases.length} actual Source resize adjustments`);
