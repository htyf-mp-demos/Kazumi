import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
const dir = 'test-support/source-sync-settings';
fs.mkdirSync(dir, { recursive: true });
const sourcePath = 'lib/pages/settings/sync/webdav_server_page.dart';
const source = fs.readFileSync('../' + sourcePath, 'utf8');
const start =
  source.indexOf('validator: (value) {') + 'validator: (value) {'.length;
const end = source.indexOf('\n                        },', start);
const body = source.slice(start, end);
if (!body.includes('return null;')) throw Error('validator extraction failed');
fs.writeFileSync(
  dir + '/source-validator.dart',
  `// Complete unchanged Source anonymous validator body, named for core-Dart execution.\nString? validate(String? value) {${body}\n}\n`,
);
fs.writeFileSync(
  dir + '/probe.dart',
  `import 'dart:convert';import 'dart:io';import 'source-validator.dart';\nvoid main(List<String> args){final rows=jsonDecode(File(args.single).readAsStringSync())as List;stdout.write(jsonEncode(rows.map((value){final text=value as String;final uri=Uri.tryParse(text.trim());return {'value':text,'error':validate(text),'host':uri?.host??''};}).toList()));}\n`,
);
const cases = JSON.parse(
  fs.readFileSync('test-support/source-image-search/cases.json'),
)
  .filter(x => x.kind === 'url')
  .map(x => x.value);
cases.push(
  'https://USER:secret@EXAMPLE.com:8443/dav/',
  'https://%65xample.com/',
  'https://[2001:DB8::A]/dav',
  '\u0085HTTP://DAV.EXAMPLE/\u0085',
  'https://dav.example/#part',
  'https://dav.example: /',
  'https://a%20b/',
);
fs.writeFileSync(dir + '/cases.json', JSON.stringify(cases, null, 2) + '\n');
const work = '.htyf/webdav107-reference';
fs.mkdirSync(work, { recursive: true });
fs.writeFileSync(
  work + '/packages.json',
  JSON.stringify({ configVersion: 2, packages: [] }),
);
const dart = path.resolve('.htyf/tools/dart-3.13.7/dart-sdk/bin/dart');
const r = spawnSync(
  dart,
  [
    `--packages=${path.resolve(work + '/packages.json')}`,
    path.resolve(dir + '/probe.dart'),
    path.resolve(dir + '/cases.json'),
  ],
  {
    encoding: 'utf8',
    env: {
      ...process.env,
      PUB_CACHE: path.resolve(work + '/pub-cache'),
      DART_SUPPRESS_ANALYTICS: 'true',
    },
    maxBuffer: 1e6,
  },
);
if (r.status !== 0) throw Error(r.stderr);
const sha = p =>
  crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
fs.writeFileSync(
  dir + '/results.json',
  JSON.stringify(JSON.parse(r.stdout), null, 2) + '\n',
);
fs.writeFileSync(
  dir + '/provenance.json',
  JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      cases: cases.length,
      sourcePath,
      sourceSha256: sha('../' + sourcePath),
      sourceFiles: Object.fromEntries(
        ['source-validator.dart', 'probe.dart'].map(p => [
          p,
          sha(dir + '/' + p),
        ]),
      ),
      scope:
        'Complete Source URL validator body and core Dart Uri.host only; not Flutter widgets, transport, credentials or a real WebDAV server.',
    },
    null,
    2,
  ) + '\n',
);
console.log(cases.length + ' Source WebDAV validator/host scenarios');
