import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'),
  fixture = path.join(root, 'test-support/source-nested-scroll'),
  work = path.join(root, '.htyf/nested-activity-reference');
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
    fs.readFileSync(path.join(fixture, 'activity-extraction.json')),
  );
for (const [file, meta] of Object.entries(extraction)) {
  const s = fs.readFileSync(path.join(fixture, file), 'utf8'),
    start = s.indexOf(meta.marker);
  if (
    sha(meta.suffix === 0 ? s.slice(start) : s.slice(start, -2)) !==
    meta.bodySha256
  )
    throw Error(`Source ${file} changed; re-audit before regenerating`);
}
const resizing = process.argv.includes('--resize');
const prefix = resizing ? 'activity-resize' : 'activity';
const cases = [],
  base = JSON.parse(fs.readFileSync(path.join(fixture, 'cases.json')));
for (const row of base.filter(r => r.mode === 'drag' && !r.floatHeader))
  for (const velocity of [-1200, -50, 0, 50, 1200])
    cases.push({
      name: `${row.name}/${velocity}`,
      outer: row.outer,
      inner: row.inner,
      velocity,
      times: [0, 0.016, 0.05, 0.1, 0.25, 0.5, 1, 2, 4, 8, 16, 32],
      ...(resizing
        ? {
            resizeEvents: [
              {
                time: 0.05,
                inner: row.inner.map(p => ({
                  max: p.max + 80,
                  viewport: p.viewport - 80,
                })),
              },
              {
                time: 0.25,
                outer: { max: 60, viewport: 480 },
                inner: row.inner.map(p => ({ max: p.max + 30, viewport: 450 })),
              },
              {
                time: 1,
                inner: row.inner.map(() => ({ max: 10, viewport: 500 })),
              },
            ],
          }
        : {}),
    });
const write = (n, v) =>
  fs.writeFileSync(path.join(fixture, n), JSON.stringify(v) + '\n');
write(`${prefix}-cases.json`, cases);
const config = path.join(work, 'package_config.json');
fs.writeFileSync(config, JSON.stringify({ configVersion: 2, packages: [] }));
const results = JSON.parse(
  run([
    `--packages=${config}`,
    path.join(fixture, 'activity-probe.dart'),
    path.join(fixture, `${prefix}-cases.json`),
  ]),
);
write(`${prefix}-results.json`, results);
write(`${prefix}-provenance.json`, {
  generatedAt: new Date().toISOString(),
  sdk,
  cases: cases.length,
  ticks: cases.length * 12,
  resizeEvents: resizing ? cases.length * 3 : 0,
  sourceFiles: Object.fromEntries(
    [...Object.keys(extraction), 'activity-probe.dart'].map(p => [
      p,
      sha(fs.readFileSync(path.join(fixture, p))),
    ]),
  ),
  scope:
    'Actual Source coordinator activity factories, position factory/end settling, nested applyMoveTo/ticker/end/applyNewDimensions methods with deterministic fake ticker/controller adapters; actual Source simulations/boundaries/RangeMaintaining adjustment imported from other probes. Resize cases install updated metrics then dispatch outer/inner dimension callbacks. No engine layout scheduling, gesture velocity estimation or native frames.',
});
console.log(
  `Generated ${cases.length} actual Source activity scenarios / ${cases.length * 12} deterministic ticker passes`,
);
