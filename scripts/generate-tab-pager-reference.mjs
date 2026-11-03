import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fixture = path.join(root, 'test-support/source-tab-motion');
const work = path.join(root, '.htyf/tab-pager-reference');
fs.mkdirSync(work, { recursive: true });
const dart =
  process.env.KAZUMI_REFERENCE_DART ??
  path.join(root, '.htyf/tools/dart-3.13.7/dart-sdk/bin/dart');
const env = {
  ...process.env,
  DART_SUPPRESS_ANALYTICS: 'true',
  PUB_CACHE: path.join(root, '.htyf/tools/pub-cache'),
};
function run(args) {
  const result = spawnSync(dart, args, {
    cwd: work,
    env,
    encoding: 'utf8',
    maxBuffer: 8 * 1024 * 1024,
  });
  if (result.error || result.status !== 0)
    throw Error(result.error?.message ?? result.stderr);
  return result.stdout + result.stderr;
}
const sdk = run(['--version']).trim();
if (!sdk.includes('Dart SDK version: 3.13.7 '))
  throw Error('Dart3.13.7 required');
const extraction = JSON.parse(
  fs.readFileSync(path.join(fixture, 'extraction97.json')),
);
const sha = value => crypto.createHash('sha256').update(value).digest('hex');
const pagerSource = fs.readFileSync(
  path.join(fixture, 'pager-source.dart'),
  'utf8',
);
const labelSource = fs.readFileSync(
  path.join(fixture, 'label-source.dart'),
  'utf8',
);
const warp = pagerSource.slice(
  pagerSource.indexOf('  void _warpToCurrentIndex()'),
  -2,
);
const change = labelSource.slice(
  labelSource.indexOf('double _indexChangeProgress'),
  labelSource.indexOf('class SourceDragAnimation'),
);
const drag = labelSource.slice(
  labelSource.indexOf('  @override\n  double get value'),
  -2,
);
const cubicSource = fs.readFileSync(
  path.join(fixture, 'cubic-source.dart'),
  'utf8',
);
const cubic = cubicSource.slice(
  cubicSource.indexOf('  double _evaluateCubic('),
  -2,
);
for (const [kind, source] of Object.entries({
  warp,
  changeProgress: change,
  dragProgress: drag,
  cubic,
}))
  if (sha(source) !== extraction[kind].sha256)
    throw Error(`Source ${kind} changed; re-audit before regenerating`);
const write = (file, data) =>
  fs.writeFileSync(path.join(fixture, file), JSON.stringify(data) + '\n');
const pagerCases = [];
for (let previousIndex = 0; previousIndex < 7; previousIndex++)
  for (let index = 0; index < 7; index++) {
    if (previousIndex === index) continue;
    for (const duration of [0, 300])
      for (const page of [previousIndex, (previousIndex + index) / 2, index])
        pagerCases.push({
          name: `${previousIndex}/${index}/${duration}/${page}`,
          previousIndex,
          index,
          page,
          duration,
          count: 7,
        });
  }
const base = JSON.parse(fs.readFileSync(path.join(fixture, 'cases.json')));
const labelCases = [];
for (const palette of [
  { unselected: '#424940', selected: '#ffffff' },
  { unselected: '#c2c9bd', selected: '#0a390f' },
  { unselected: '#102030', selected: '#d0e0f0' },
]) {
  for (const row of base.filter(c => !c.rtl))
    labelCases.push({
      ...row,
      ...palette,
      name: `${palette.unselected}/${row.name}`,
    });
}
write('pager-cases.json', pagerCases);
write('label-cases.json', labelCases);
const easeCases = [
  -0.1,
  ...Array.from({ length: 1001 }, (_, i) => i / 1000),
  1.1,
].map(t => ({ name: String(t), t }));
write('ease-cases.json', easeCases);
const config = path.join(work, 'package_config.json');
fs.writeFileSync(config, JSON.stringify({ configVersion: 2, packages: [] }));
for (const mode of ['pager', 'label', 'ease']) {
  const result = JSON.parse(
    run([
      `--packages=${config}`,
      path.join(fixture, 'probe97.dart'),
      mode,
      path.join(fixture, `${mode}-cases.json`),
    ]),
  );
  write(`${mode}-results.json`, result);
}
write('provenance97.json', {
  generatedAt: new Date().toISOString(),
  sdk,
  pagerCases: pagerCases.length,
  labelCases: labelCases.length,
  labelWeights: labelCases.length * 7,
  easeCases: easeCases.length,
  sourceFiles: Object.fromEntries(
    [
      'pager-source.dart',
      'label-source.dart',
      'cubic-source.dart',
      'probe97.dart',
    ].map(p => [p, sha(fs.readFileSync(path.join(fixture, p)))]),
  ),
  scope:
    'Actual extracted Flutter page-warp methods with immediate PageController futures, Change/Drag progress and Cubic ease methods. Colors use a documented opaque sRGB adapter, not engine Color. No native frame timing, concurrent-future, touch, ink or raster acceptance.',
  colorSources: [
    'https://api.flutter.dev/flutter/dart-ui/Color/lerp.html',
    'https://api.flutter.dev/flutter/dart-ui/Color/toARGB32.html',
  ],
});
console.log(
  `Generated ${pagerCases.length} Source page traces, ${labelCases.length * 7} Source label weights/colors and ${easeCases.length} Source ease values`,
);
