import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
const root = process.cwd(),
  fixture = path.join(root, 'test-support/source-collect-sync'),
  work = path.join(root, '.htyf/collect-sync-reference');
fs.mkdirSync(fixture, { recursive: true });
fs.mkdirSync(work, { recursive: true });
const sha = p =>
  crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const source = {
  'merger.dart': 'lib/modules/collect/collect_sync_merger.dart',
  'type.dart': 'lib/modules/collect/collect_type.dart',
  'remote-type.dart': 'lib/modules/bangumi/bangumi_collection_type.dart',
  'mapper.dart': 'lib/modules/collect/collect_type_mapper.dart',
  'priority.dart': 'lib/modules/bangumi/sync_priority.dart',
};
const audit = JSON.parse(fs.readFileSync('.htyf-migration/source-state.json'));
for (const [dest, file] of Object.entries(source)) {
  const absolute = path.join(root, '../../../github/Kazumi', file),
    actual = sha(absolute);
  if (actual !== audit.pendingSource.manifest[file])
    throw Error(`Source baseline mismatch:${file}`);
  fs.writeFileSync(
    path.join(fixture, dest),
    `part of 'probe.dart';\n` +
      fs.readFileSync(absolute, 'utf8').replace(/^import [^\n]*\n/gm, ''),
  );
}
const cases = [],
  add = (local, remote, priority) => cases.push({ local, remote, priority });
for (const a of [1, 2, 3, 4, 5])
  for (const b of [0, 1, 2, 3, 4, 5])
    for (const [left, right] of [
      [10, 10],
      [10, 20],
      [20, 10],
    ])
      for (const priority of ['local', 'remote', 'newest'])
        add(
          [{ id: 1, type: a, time: left, marker: 'local' }],
          [{ id: 1, type: b, time: right, marker: 'remote' }],
          priority,
        );
let seed = 105;
const random = () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed;
};
for (let i = 0; i < 160; i++) {
  const list = remote =>
    Array.from({ length: random() % 14 }, () => ({
      id: (random() % 12) + 1,
      type: (random() % (remote ? 7 : 5)) + (remote ? 0 : 1),
      time: (random() % 3) * 100,
      marker: `${remote ? 'remote' : 'local'}-${random() % 9}`,
    }));
  const a = list(false),
    b = list(true);
  for (const p of ['local', 'remote', 'newest']) add(a, b, p);
}
const write = (name, v) =>
  fs.writeFileSync(path.join(fixture, name), JSON.stringify(v, null, 2) + '\n');
write('cases.json', cases);
const config = path.join(work, 'package_config.json');
fs.writeFileSync(config, JSON.stringify({ configVersion: 2, packages: [] }));
const dart = path.join(root, '.htyf/tools/dart-3.13.7/dart-sdk/bin/dart');
const run = args => {
  const r = spawnSync(dart, args, {
    cwd: work,
    encoding: 'utf8',
    env: {
      ...process.env,
      DART_SUPPRESS_ANALYTICS: 'true',
      DART_CACHE: path.join(work, 'cache'),
    },
    maxBuffer: 12 * 1024 * 1024,
  });
  if (r.status !== 0) throw Error(r.stderr);
  return r.stdout + r.stderr;
};
const sdk = run(['--version']).trim();
const results = JSON.parse(
  run([
    `--packages=${config}`,
    path.join(fixture, 'probe.dart'),
    path.join(fixture, 'cases.json'),
  ]),
);
write('results.json', results);
write('provenance.json', {
  sourceCommit: audit.pendingSource.sourceCommit,
  sdk,
  cases: cases.length,
  sourceFiles: Object.fromEntries(
    Object.entries(source).map(([dest, p]) => [
      p,
      sha(path.join(root, '../../../github/Kazumi', p)),
    ]),
  ),
  copies: Object.fromEntries(
    [...Object.keys(source), 'probe.dart'].map(p => [
      p,
      sha(path.join(fixture, p)),
    ]),
  ),
  scope:
    'Unchanged complete Source CollectSyncMerger body, types, mapping and priority. Executes planBangumi with explicit identity/date/storage DTO adapters only. No network, Hive, widget, rate limiter or native execution.',
});
console.log(`Generated ${cases.length} actual Source Bangumi merge plans`);
