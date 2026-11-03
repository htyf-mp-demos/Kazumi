import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

// Re-run actual Source API classes in a separate Dart package. The Flutter tree
// remains read-only and none of this tooling is included in the application.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.dirname(root);
const fixture = path.join(root, 'test-support/source-api-contract');
const work = path.join(root, '.htyf/api-reference');
const dart =
  process.env.KAZUMI_REFERENCE_DART ??
  path.join(root, '.htyf/tools/dart-3.13.7/dart-sdk/bin/dart');
const env = {
  ...process.env,
  DART_SUPPRESS_ANALYTICS: 'true',
  PUB_CACHE: path.join(root, '.htyf/tools/pub-cache'),
};
function run(command, args, cwd = work) {
  const result = spawnSync(command, args, {
    cwd,
    env,
    encoding: 'utf8',
    maxBuffer: 4 * 1024 * 1024,
  });
  if (result.error || result.status !== 0)
    throw Error(result.error?.message ?? result.stderr ?? result.stdout);
  return result.stdout + result.stderr;
}
fs.mkdirSync(work, { recursive: true });
const sdk = run(dart, ['--version']);
if (!sdk.includes('Dart SDK version: 3.13.7 '))
  throw Error(
    'Reference SDK must match the installed Flutter reference: Dart3.13.7',
  );
const files = [
  'lib/services/plugin/api_rule_strategy.dart',
  'lib/services/plugin/rule_engine_models.dart',
  'lib/plugins/api_rule_config.dart',
  'lib/plugins/anti_crawler_config.dart',
  'lib/utils/episode_url.dart',
  'lib/modules/roads/road_module.dart',
  'lib/modules/search/plugin_search_module.dart',
];
const sha = data => crypto.createHash('sha256').update(data).digest('hex');
const sourceFiles = files.map(relative => {
  const data = fs.readFileSync(path.join(source, relative));
  const copy = path.join(work, relative);
  fs.mkdirSync(path.dirname(copy), { recursive: true });
  fs.writeFileSync(copy, data);
  return {
    source: relative,
    copy: path.relative(root, copy),
    sha256: sha(data),
  };
});
function lockVersions(text) {
  return new Map(
    [
      ...text.matchAll(
        /^  ([a-z][a-z0-9_]*):\n([\s\S]*?)(?=^  [a-z][a-z0-9_]*:|^sdks:|$(?![\s\S]))/gm,
      ),
    ].flatMap(match => {
      const version = /    version: "([^"]+)"/.exec(match[2]);
      return version ? [[match[1], version[1]]] : [];
    }),
  );
}
const sourceLock = fs.readFileSync(path.join(source, 'pubspec.lock'), 'utf8');
const versions = lockVersions(sourceLock);
const deps = ['dio', 'json_path'];
const transitive = [
  'async',
  'collection',
  'dio_web_adapter',
  'http_parser',
  'iregexp',
  'maybe_just_nothing',
  'meta',
  'mime',
  'path',
  'petitparser',
  'rfc_6901',
  'source_span',
  'string_scanner',
  'term_glyph',
  'typed_data',
  'web',
];
const lines = names =>
  names
    .map(name => {
      const version = versions.get(name);
      if (!version) throw Error(`Source lock is missing ${name}`);
      return `  ${name}: ${JSON.stringify(version)}`;
    })
    .join('\n');
fs.writeFileSync(
  path.join(work, 'pubspec.yaml'),
  `name: kazumi\npublish_to: none\nenvironment:\n  sdk: ">=3.10.0 <4.0.0"\ndependencies:\n${lines(deps)}\ndependency_overrides:\n${lines(transitive)}\n`,
);
run(dart, [
  'pub',
  'get',
  '--no-precompile',
  ...(process.argv.includes('--offline') ? ['--offline'] : []),
]);
const resolved = lockVersions(
  fs.readFileSync(path.join(work, 'pubspec.lock'), 'utf8'),
);
for (const [name, version] of resolved)
  if (versions.get(name) !== version)
    throw Error(`Reference dependency differs from Source: ${name}`);
for (const name of ['cases.json', 'probe.dart'])
  fs.copyFileSync(path.join(fixture, name), path.join(work, name));
run(dart, [
  '--packages=.dart_tool/package_config.json',
  'probe.dart',
  'cases.json',
  'results.json',
]);
const results = fs.readFileSync(path.join(work, 'results.json'));
JSON.parse(results.toString('utf8'));
fs.writeFileSync(path.join(fixture, 'results.json'), results);
const provenance = {
  generatedAt: new Date().toISOString(),
  sourceCommit: run('git', ['rev-parse', 'HEAD'], source).trim(),
  sdk: sdk.trim(),
  sourceFiles,
  sourceLockSha256: sha(sourceLock),
  dependencyVersions: Object.fromEntries(resolved),
  scope:
    'Actual Source ApiRuleStrategy/RestrictedJsonPath with all resolved dependency versions pinned to Source lock. Dart core JSON diagnostics. No HTTP requests or account access.',
};
fs.writeFileSync(
  path.join(fixture, 'provenance.json'),
  JSON.stringify(provenance, null, 2) + '\n',
);
console.log(
  `Generated Source API contract: ${JSON.parse(results).paths.length} paths, ${JSON.parse(results).requests.length} requests, ${JSON.parse(results).json.length} JSON cases`,
);
