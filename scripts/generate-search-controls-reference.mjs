import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'),
  fixture = path.join(root, 'test-support/source-search-controls'),
  work = path.join(root, '.htyf/search-controls-reference');
fs.mkdirSync(work, { recursive: true });
const sha = s => crypto.createHash('sha256').update(s).digest('hex'),
  extraction = JSON.parse(
    fs.readFileSync(path.join(fixture, 'extraction.json')),
  );
for (const [file, meta] of Object.entries(extraction.parts))
  if (sha(fs.readFileSync(path.join(fixture, file))) !== meta.fileSha256)
    throw Error(`Actual Source ${file} changed; re-audit before regenerating`);
const cases = [];
for (const height of [180, 400, 800])
  for (const count of [1, 4, 80])
    for (const selected of new Set([0, Math.floor(count / 2), count - 1]))
      for (const top of [0, 40, height / 2, height - 56])
        for (const buttonHeight of [48, 56])
          cases.push({
            name: `dropdown/${cases.length}`,
            kind: 'dropdown',
            height,
            count,
            selected,
            top,
            buttonHeight,
          });
for (const width of [144, 300, 600])
  for (const [start, end] of [
    [0, 1],
    [0.4, 0.6],
    [0.5, 0.5],
    [0, 0],
    [1, 1],
  ])
    for (const value of [-0.1, 0, 0.4, 0.45, 0.5, 0.55, 0.6, 1, 1.1])
      for (const dx of [-1, 0, 1])
        for (const divisions of [20, 100])
          cases.push({
            name: `range/${cases.length}`,
            kind: 'range',
            width,
            start,
            end,
            value,
            dx,
            divisions,
          });
for (const [start, end] of [
  [null, null],
  ['2026-01-10', null],
  ['2026-01-10', '2026-01-20'],
])
  for (const dates of [
    ['2026-01-09', '2026-01-09', '2026-02-01'],
    ['2025-12-31', '2026-01-01', '2024-02-29', '2024-03-01'],
  ])
    cases.push({
      name: `date/${cases.length}`,
      kind: 'date',
      start,
      end,
      dates,
    });
const write = (file, data) =>
  fs.writeFileSync(path.join(fixture, file), JSON.stringify(data) + '\n');
write('cases.json', cases);
const config = path.join(work, 'package_config.json');
fs.writeFileSync(config, JSON.stringify({ configVersion: 2, packages: [] }));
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
    ['dropdown', 'range', 'date'].map(kind => [
      kind,
      cases.filter(c => c.kind === kind).length,
    ]),
  ),
  sourceFiles: Object.fromEntries(
    [...Object.keys(extraction.parts), 'probe.dart'].map(p => [
      p,
      sha(fs.readFileSync(path.join(fixture, p))),
    ]),
  ),
  scope:
    'Actual extracted Source dropdown limits/offset, LTR range thumb/discretize and calendar date-selection methods; fixed48pt dropdown rows,20pt thumbs and deterministic setState adapters. No widget layout, animation, focus, gesture arena or haptics.',
});
console.log(`Generated ${cases.length} actual Source search-control scenarios`);
