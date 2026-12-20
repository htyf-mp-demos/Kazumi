import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

// Pure SDK reference; the empty package map prevents Dart resolving the parent
// Flutter pubspec. Only the target's isolated work/fixture directories are written.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fixture = path.join(root, 'test-support/source-list-sort');
const work = path.join(root, '.htyf/list-sort-reference');
const dart =
  process.env.KAZUMI_REFERENCE_DART ??
  path.join(root, '.htyf/tools/dart-3.13.7/dart-sdk/bin/dart');
const env = {
  ...process.env,
  DART_SUPPRESS_ANALYTICS: 'true',
  PUB_CACHE: path.join(root, '.htyf/tools/pub-cache'),
};
const run = args => {
  const result = spawnSync(dart, args, {
    cwd: work,
    env,
    encoding: 'utf8',
    maxBuffer: 4 * 1024 * 1024,
  });
  if (result.error || result.status !== 0)
    throw Error(result.error?.message ?? result.stderr);
  return result.stdout + result.stderr;
};
fs.mkdirSync(work, { recursive: true });
const sdk = run(['--version']).trim();
if (!sdk.includes('Dart SDK version: 3.13.7 '))
  throw Error('Dart3.13.7 required');
const cases = [];
for (const length of [0, 1, 2, 31, 32, 33, 34, 35, 64, 80, 257]) {
  for (const pattern of [
    'equal',
    'cycle',
    'ascending',
    'descending',
    'random',
  ]) {
    let random = length + 12345;
    const rows = Array.from({ length }, (_, id) => {
      random = (random * 48271) % 2147483647;
      const primary =
        pattern === 'equal'
          ? 1
          : pattern === 'cycle'
            ? id % 3
            : pattern === 'ascending'
              ? id
              : pattern === 'descending'
                ? length - id
                : random % 17;
      return { id, primary, secondary: id % 5 };
    });
    cases.push({
      name: `${length}/${pattern}`,
      rows,
      steps: ['primary', 'secondary', 'id', 'primary', 'primary'],
    });
  }
}
fs.writeFileSync(
  path.join(fixture, 'cases.json'),
  JSON.stringify(cases) + '\n',
);
const config = path.join(work, 'package_config.json');
fs.writeFileSync(config, JSON.stringify({ configVersion: 2, packages: [] }));
const output = run([
  `--packages=${config}`,
  path.join(fixture, 'probe.dart'),
  path.join(fixture, 'cases.json'),
]);
const results = JSON.parse(output);
fs.writeFileSync(
  path.join(fixture, 'results.json'),
  JSON.stringify(results) + '\n',
);
const sortSource = path.resolve(
  path.dirname(dart),
  '../../../github/Kazumi/lib/internal/sort.dart',
);
fs.writeFileSync(
  path.join(fixture, 'provenance.json'),
  JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      sdk,
      source: 'Dart SDK lib/internal/sort.dart',
      sourceSha256: crypto
        .createHash('sha256')
        .update(fs.readFileSync(sortSource))
        .digest('hex'),
      cases: cases.length,
      steps: cases.reduce((n, c) => n + c.steps.length, 0),
      scope:
        'Actual Dart3.13.7 List.sort; deterministic insertion/dual-pivot boundaries, equal keys and repeated sort sequences. No Flutter UI or HTTP calls.',
    },
    null,
    2,
  ) + '\n',
);
console.log(
  `Generated ${cases.length} actual Dart List.sort scenarios / ${cases.length * 5} observed orders`,
);
