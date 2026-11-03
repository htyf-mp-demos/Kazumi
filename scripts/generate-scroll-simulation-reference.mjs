import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'),
  fixture = path.join(root, 'test-support/source-nested-scroll'),
  work = path.join(root, '.htyf/scroll-simulation-reference');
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
    maxBuffer: 10 * 1024 * 1024,
  });
  if (r.error || r.status !== 0) throw Error(r.error?.message ?? r.stderr);
  return r.stdout + r.stderr;
}
const sdk = run(['--version']).trim();
if (!sdk.includes('Dart SDK version: 3.13.7 '))
  throw Error('Dart3.13.7 required');
const sha = s => crypto.createHash('sha256').update(s).digest('hex'),
  extraction = JSON.parse(
    fs.readFileSync(path.join(fixture, 'simulation-extraction.json')),
  );
for (const [file, meta] of Object.entries(extraction)) {
  const s = fs.readFileSync(path.join(fixture, file), 'utf8');
  const body = file.startsWith('sim-')
    ? s.slice(s.indexOf('// Copyright 2014'))
    : s.slice(s.indexOf('  Simulation? createBallisticSimulation('), -2);
  if (sha(body) !== meta.bodySha256)
    throw Error(`Source ${file} changed; re-audit before regenerating`);
}
const cases = [];
for (const physics of ['clamp', 'bounce'])
  for (const ratio of [1, 2, 3])
    for (const pixels of [-30, 0, 45, 420, 445])
      for (const velocity of [-8000, -1200, -10, 0, 10, 1200, 8000])
        cases.push({
          name: `${physics}/${ratio}/${pixels}/${velocity}`,
          physics,
          ratio,
          pixels,
          velocity,
          min: 0,
          max: 420,
          viewport: 600,
        });
const write = (n, v) =>
  fs.writeFileSync(path.join(fixture, n), JSON.stringify(v) + '\n');
write('simulation-cases.json', cases);
const config = path.join(work, 'package_config.json');
fs.writeFileSync(config, JSON.stringify({ configVersion: 2, packages: [] }));
const results = JSON.parse(
  run([
    `--packages=${config}`,
    path.join(fixture, 'ballistic-probe.dart'),
    path.join(fixture, 'simulation-cases.json'),
  ]),
);
write('simulation-results.json', results);
write('simulation-provenance.json', {
  generatedAt: new Date().toISOString(),
  sdk,
  cases: cases.length,
  samples: results.reduce((n, r) => n + (r.samples?.length ?? 0), 0),
  sourceFiles: Object.fromEntries(
    [...Object.keys(extraction), 'ballistic-probe.dart'].map(p => [
      p,
      sha(fs.readFileSync(path.join(fixture, p))),
    ]),
  ),
  scope:
    'Actual installed simulation classes, with import-only adapters, and actual normal clamping/bouncing create methods. Default Source spring/tolerance adapter. Position/velocity/done samples include handoff boundaries; no engine tick, gesture estimation or nested activity orchestration.',
});
console.log(
  `Generated ${cases.length} actual Source scroll simulation scenarios`,
);
