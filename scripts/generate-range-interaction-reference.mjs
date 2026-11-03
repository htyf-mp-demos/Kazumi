import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fixture = path.join(root, 'test-support/source-range-interaction');
const work = path.join(root, '.htyf/range-interaction-reference');
fs.mkdirSync(work, { recursive: true });
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const extraction = JSON.parse(
  fs.readFileSync(path.join(fixture, 'extraction.json')),
);
if (
  sha(fs.readFileSync(path.join(fixture, extraction.sourceCopy))) !==
  extraction.sourceCopySha256
)
  throw Error(
    'Actual copied Source interaction methods changed; re-audit first',
  );
const event = (at, kind, extra = {}) => ({ at, kind, ...extra });
const start = (at, value) => event(at, 'start', { value });
const update = (at, value, dx) => event(at, 'update', { value, dx });
const end = at => event(at, 'end');
const sample = at => event(at, 'sample');
const traces = [
  [
    start(25, 0.25),
    end(25),
    sample(50),
    sample(125),
    sample(524),
    sample(525),
    sample(575),
    sample(625),
  ],
  [
    start(0, 0.75),
    sample(50),
    sample(500),
    sample(650),
    end(700),
    sample(750),
    sample(800),
  ],
  [
    start(0, 0.25),
    end(30),
    start(80, 0.9),
    update(100, 0.7, -0.2),
    end(130),
    sample(500),
    sample(579),
    sample(580),
    sample(680),
  ],
  [
    start(0, 0.5),
    update(10, 0.5, 0),
    update(20, 0.51, 0.01),
    end(30),
    sample(35),
    sample(80),
    sample(500),
  ],
  [
    start(0, 0.5),
    update(10, 0.49, -0.01),
    update(30, -0.2, -0.69),
    update(50, 1.2, 1.4),
    end(60),
    sample(500),
    sample(600),
  ],
  [
    start(0, -1),
    update(20, -0.1, -0.1),
    end(25),
    end(30),
    sample(50),
    sample(500),
    sample(600),
  ],
  [
    start(0, 1.2),
    update(20, 0.2, -1),
    end(25),
    start(200, 0.5),
    update(220, 0.48, -0.02),
    end(250),
    sample(700),
    sample(800),
  ],
  [
    start(0, 0.2),
    event(30, 'values', { start: 0.3, end: 0.6 }),
    update(50, 0.9, 0.7),
    end(75),
    sample(500),
    sample(600),
  ],
  [
    start(0, 0.4),
    end(20),
    start(40, 0.6),
    end(60),
    event(80, 'dispose'),
    sample(1000),
  ],
];
const cases = [];
for (const values of [
  [0, 1],
  [0.4, 0.6],
  [0.5, 0.5],
  [0, 0],
  [1, 1],
  [0.35, 0.8],
])
  for (const divisions of [20, 100])
    for (const width of [144, 300, 600])
      for (const reduced of [false, true])
        for (const rebuild of [false, true])
          for (const steps of traces)
            cases.push({
              name: `interaction/${cases.length}`,
              values,
              divisions,
              width,
              reduced,
              rebuild,
              steps,
            });
const write = (name, data) =>
  fs.writeFileSync(path.join(fixture, name), JSON.stringify(data) + '\n');
write('cases.json', cases);
const packageConfig = path.join(work, 'package_config.json');
fs.writeFileSync(
  packageConfig,
  JSON.stringify({ configVersion: 2, packages: [] }),
);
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
    maxBuffer: 50 * 1024 * 1024,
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
      `--packages=${packageConfig}`,
      path.join(fixture, 'probe.dart'),
      path.join(fixture, 'cases.json'),
    ]),
  ),
);
write('provenance.json', {
  generatedAt: new Date().toISOString(),
  sdk,
  cases: cases.length,
  steps: cases.reduce((n, c) => n + c.steps.length, 0),
  sourceFiles: Object.fromEntries(
    ['source.dart', 'probe.dart'].map(p => [
      p,
      sha(fs.readFileSync(path.join(fixture, p))),
    ]),
  ),
  scope:
    'Six unchanged installed Source range-slider methods. Explicit deterministic clock, linear-controller/focus/coordinate adapters; controlled values rebuild synchronously or stay stale by case. No actual Flutter recognizers/widgets/tickers, native frames or haptics.',
});
console.log(
  `Generated ${cases.length} actual Source interaction scenarios (${cases.reduce((n, c) => n + c.steps.length, 0)} steps)`,
);
