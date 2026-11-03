import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
const root = process.cwd(),
  dir = path.join(root, 'test-support/source-linear-progress'),
  work = path.join(root, '.htyf/linear-progress-reference');
fs.mkdirSync(dir, { recursive: true });
fs.mkdirSync(work, { recursive: true });
const sha = p =>
  crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const file =
    '.htyf/vendor-reference/flutter-material106/progress_indicator.dart',
  meta = JSON.parse(
    fs.readFileSync(
      '.htyf-migration/evidence/flutter-reference/account106-framework-source.json',
    ),
  );
if (
  sha(file) !==
  meta.files.find(x => x.file === 'progress_indicator.dart').sha256
)
  throw Error('Installed Source changed');
const source = fs.readFileSync(file, 'utf8'),
  start = source.indexOf(
    '  void paint(Canvas canvas, Size size)',
    source.indexOf('class _LinearProgressIndicatorPainter'),
  );
let brace = source.indexOf('{', start),
  end = brace + 1,
  depth = 1;
while (depth) {
  if (source[end] === '{') depth++;
  else if (source[end] === '}') depth--;
  end++;
}
fs.writeFileSync(
  path.join(dir, 'source-painter.dart'),
  "// Copyright 2014 The Flutter Authors. BSD-3-Clause:../../docs/licenses/flutter.txt\npart of 'probe.dart';\nclass SourcePainter extends PainterAdapter {\n" +
    source.slice(start, end) +
    '\n}\n',
);
const cases = [];
for (const width of [1, 3, 16, 200, 392, 720])
  for (const value of [-1, 0, 0.0001, 0.005, 0.01, 0.5, 0.99, 1, 2])
    cases.push({ width, value });
const write = (p, v) =>
  fs.writeFileSync(path.join(dir, p), JSON.stringify(v, null, 2) + '\n');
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
  });
  if (r.status !== 0) throw Error(r.stderr);
  return r.stdout + r.stderr;
};
const sdk = run(['--version']).trim();
write(
  'results.json',
  JSON.parse(
    run([
      `--packages=${config}`,
      path.join(dir, 'probe.dart'),
      path.join(dir, 'cases.json'),
    ]),
  ),
);
write('provenance.json', {
  sdk,
  cases: cases.length,
  framework: 'flutter-reference/account106-framework-source.json',
  sourceSha256: sha(file),
  copies: Object.fromEntries(
    ['source-painter.dart', 'probe.dart'].map(p => [p, sha(path.join(dir, p))]),
  ),
  scope:
    'Complete unchanged installed LinearProgressIndicator.paint method. Executes determinate LTR2024defaults only. Explicit Canvas/Rect/Color/Curve/Size adapters; no raster or native execution.',
});
console.log(
  `Generated ${cases.length} installed Source determinate paint vectors`,
);
