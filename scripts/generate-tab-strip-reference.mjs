import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fixture = path.join(root, 'test-support/source-tab-motion'),
  work = path.join(root, '.htyf/tab-strip-reference');
fs.mkdirSync(work, { recursive: true });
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
    maxBuffer: 4 * 1024 * 1024,
  });
  if (result.error || result.status !== 0)
    throw Error(result.error?.message ?? result.stderr);
  return result.stdout + result.stderr;
}
const sdk = run(['--version']).trim();
if (!sdk.includes('Dart SDK version: 3.13.7 '))
  throw Error('Dart3.13.7 required');
const sha = data => crypto.createHash('sha256').update(data).digest('hex');
const source = fs.readFileSync(path.join(fixture, 'strip-source.dart'), 'utf8'),
  extraction = JSON.parse(
    fs.readFileSync(path.join(fixture, 'extraction98.json')),
  );
if (
  sha(source.slice(source.indexOf('  double _tabScrollOffset('), -2)) !==
  extraction.excerptSha256
)
  throw Error('Source strip methods changed; re-audit before regenerating');
const cases = [];
for (const [tabWidth, viewport, enabled] of [
  [80, 280, true],
  [362 / 7, 362, false],
  [120, 56, true],
  [100, 80, true],
  [0, 0, false],
])
  for (const rtl of [false, true])
    for (let index = 0; index < 7; index++)
      for (const delta of [
        -1.25, -1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1, 1.25,
      ])
        cases.push({
          name: `${tabWidth}/${viewport}/${rtl}/${index}/${delta}`,
          tabWidth,
          viewport,
          enabled,
          rtl,
          index,
          value: index + delta,
          count: 7,
          max: Math.max(0, tabWidth * 7 - viewport),
        });
const write = (name, data) =>
  fs.writeFileSync(path.join(fixture, name), JSON.stringify(data) + '\n');
write('strip-cases.json', cases);
const config = path.join(work, 'package_config.json');
fs.writeFileSync(config, JSON.stringify({ configVersion: 2, packages: [] }));
const result = JSON.parse(
  run([
    `--packages=${config}`,
    path.join(fixture, 'probe98.dart'),
    path.join(fixture, 'strip-cases.json'),
  ]),
);
write('strip-results.json', result);
write('provenance98.json', {
  generatedAt: new Date().toISOString(),
  sdk,
  cases: cases.length,
  sourceFiles: Object.fromEntries(
    ['strip-source.dart', 'probe98.dart'].map(p => [
      p,
      sha(fs.readFileSync(path.join(fixture, p))),
    ]),
  ),
  scope:
    'Actual extracted TabBar initial/center/drag-follow/animate methods with fixed-width geometry, direction and recording ScrollController adapters. No native resize physics, pointer gestures or frame timing.',
});
console.log(
  `Generated ${cases.length} actual Source strip center/drag-follow traces`,
);
