import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fixture = path.join(root, 'test-support/source-range-indicator'),
  work = path.join(root, '.htyf/range-indicator-reference');
fs.mkdirSync(work, { recursive: true });
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const extraction = JSON.parse(
  fs.readFileSync(path.join(fixture, 'extraction.json')),
);
for (const [file, expected] of Object.entries(extraction.copies))
  if (sha(fs.readFileSync(path.join(fixture, file))) !== expected)
    throw Error(`Actual Source ${file} changed; re-audit first`);
const cases = [];
for (const viewportWidth of [160, 402, 1024])
  for (const labelWidth of [0, 8, 36.25, 150, 500])
    for (const textScale of [0.8, 1, 1.3, 2])
      for (const scale of [0, 0.05, 0.3, 0.7, 1])
        for (const globalX of [
          0,
          8,
          viewportWidth / 2,
          viewportWidth - 8,
          viewportWidth,
        ]) {
          const i = cases.length,
            originX = i % 2 ? 37 : 0,
            originY = i % 3 ? 91 : 0;
          cases.push({
            name: `indicator/${i}`,
            viewportWidth,
            viewportHeight: 800,
            labelWidth,
            labelHeight: 24 * textScale,
            textScale,
            scale,
            originX,
            originY,
            centerX: globalX - originX,
            centerY: 24,
            stroke: i % 2 === 0,
            controlWidth: [36, 48, 80, 144, 300, 600][i % 6],
            start: [0, 0.2, 0.5][i % 3],
            end: [0.5, 0.8, 1][i % 3],
          });
        }
const write = (file, data) =>
  fs.writeFileSync(path.join(fixture, file), JSON.stringify(data) + '\n');
write('cases.json', cases);
const config = path.join(work, 'package_config.json');
fs.writeFileSync(config, JSON.stringify({ configVersion: 2, packages: [] }));
const dart =
  process.env.KAZUMI_REFERENCE_DART ??
  path.join(root, '.htyf/tools/dart-3.13.7/dart-sdk/bin/dart');
function run(args) {
  const result = spawnSync(dart, args, {
    cwd: work,
    env: {
      ...process.env,
      DART_SUPPRESS_ANALYTICS: 'true',
      PUB_CACHE: path.join(root, '.htyf/tools/pub-cache'),
    },
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024,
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
  sourceFiles: Object.fromEntries(
    ['source.dart', 'centers.dart', 'probe.dart'].map(p => [
      p,
      sha(fs.readFileSync(path.join(fixture, p))),
    ]),
  ),
  scope:
    'Complete unchanged installed rectangular painter class and discrete-thumb-center excerpt. Explicit text/geometry/Canvas-vector adapters; no actual Flutter fonts, engine, compositing or raster. Root offsets are supplied, not measured by the probe.',
});
console.log(
  `Generated ${cases.length} actual Source indicator vector/center scenarios`,
);
