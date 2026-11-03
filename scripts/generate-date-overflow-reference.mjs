import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
const dir = 'test-support/source-date-overflow',
  work = '.htyf/date108-reference';
fs.mkdirSync(dir, { recursive: true });
fs.mkdirSync(work, { recursive: true });
const cases = [];
for (const year of [
  '+275760',
  '+275761',
  '+300000',
  '+500000',
  '+999999',
  '-271821',
  '-271822',
  '-300000',
  '-500000',
  '-999999',
])
  for (const month of ['01', '12', '99'])
    for (const zone of ['', 'Z', '+08:00', '-12:30'])
      cases.push(`${year}-${month}-01T00:00:00.123456${zone}`);
cases.push(
  '+275760-09-13T00:00:00Z',
  '+275760-09-13T00:00:00.000001Z',
  '-271821-04-20T00:00:00Z',
  '-271821-04-19T23:59:59.999999Z',
  '2026-02-31T99:99:99.999999999Z',
  '+999999-01-01',
);
fs.writeFileSync(dir + '/cases.json', JSON.stringify(cases, null, 2) + '\n');
fs.writeFileSync(
  dir + '/probe.dart',
  `import 'dart:convert';import 'dart:io';void main(List<String>args){final rows=jsonDecode(File(args.single).readAsStringSync())as List;stdout.write(jsonEncode(rows.map((raw){final value=DateTime.tryParse(raw);return value==null?{'raw':raw,'ok':false}:{'raw':raw,'ok':true,'micros':value.microsecondsSinceEpoch.toString(),'year':value.year};}).toList()));}\n`,
);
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
      TZ: 'Asia/Shanghai',
      PUB_CACHE: path.resolve(work + '/pub-cache'),
      DART_SUPPRESS_ANALYTICS: 'true',
    },
    maxBuffer: 2e6,
  },
);
if (r.status !== 0) throw Error(r.stderr);
fs.writeFileSync(
  dir + '/results.json',
  JSON.stringify(JSON.parse(r.stdout), null, 2) + '\n',
);
const sha = p =>
  crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const core =
  '.htyf/tools/dart-3.13.7/dart-sdk/lib/_internal/vm_shared/lib/date_patch.dart';
fs.writeFileSync(
  dir + '/provenance.json',
  JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      cases: cases.length,
      timeZone: 'Asia/Shanghai',
      sdk: '3.13.7',
      probeSha256: sha(dir + '/probe.dart'),
      vmDatePatch: core,
      vmDatePatchSha256: sha(core),
      scope:
        'Actual core Dart DateTime.tryParse/microseconds/year, including native int64 overflow; no Flutter widgets or installed-device timezone acceptance.',
    },
    null,
    2,
  ) + '\n',
);
console.log(cases.length + ' actual Dart date-overflow scenarios');
