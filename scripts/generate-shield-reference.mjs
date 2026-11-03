import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
const dir = 'test-support/source-shield',
  work = '.htyf/shield108-reference';
fs.mkdirSync(dir, { recursive: true });
fs.mkdirSync(work, { recursive: true });
const sources = {
  'source-rule.dart': 'lib/modules/danmaku/danmaku_shield_rule.dart',
  'source-state.dart': 'lib/modules/danmaku/danmaku_shield_sync.dart',
  'source-repository.dart': 'lib/repositories/danmaku_shield_repository.dart',
  'source-queue.dart': 'lib/utils/async_serial_queue.dart',
  'source-commit.dart': 'lib/services/sync/webdav_remote_file_commit.dart',
};
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
for (const [copy, original] of Object.entries(sources)) {
  let code = fs.readFileSync('../' + original, 'utf8');
  if (copy === 'source-state.dart')
    code = code.replace(
      'package:kazumi/modules/danmaku/danmaku_shield_rule.dart',
      'source-rule.dart',
    );
  if (copy === 'source-repository.dart')
    code =
      "import 'dart:core' hide DateTime;\nimport 'adapters.dart';\nimport 'source-rule.dart';\nimport 'source-state.dart';\nimport 'source-queue.dart';\n" +
      code.replace(/^import 'package:[^']+';\n/gm, '');
  fs.writeFileSync(dir + '/' + copy, code);
}
fs.writeFileSync(
  dir + '/adapters.dart',
  `import 'dart:async';
class DateTime {DateTime(this.millisecondsSinceEpoch);final int millisecondsSinceEpoch;static int clock=1000;static DateTime now()=>DateTime(clock);}
class SettingsKeys {static const danmakuShieldSyncDeviceId='id',danmakuShieldSyncState='state',danmakuShieldSyncCorruptState='corrupt';}
class RuleBox {final Map<String,String> data={};Iterable<String> get values=>data.values;Iterable<String>get keys=>data.keys;String? get(String key)=>data[key];bool containsKey(String key)=>data.containsKey(key);Future<void>deleteAll(Iterable<String> keys)async{for(final key in keys)data.remove(key);}Future<void>putAll(Map<String,String> rows)async{data.addAll(rows);}Future<void>flush()async{}}
class GStorage {static Map<String,dynamic> settings={};static RuleBox shieldList=RuleBox();static dynamic getSetting(String key)=>settings[key]??'';static Future<void>putSetting(String key,dynamic value)async{settings[key]=value;}}
class KazumiLogger {void w(String message,{Object? error}){}}
`,
);
fs.writeFileSync(
  dir + '/probe.dart',
  `import 'dart:convert';import 'dart:io';import 'source-state.dart';import 'source-repository.dart';import 'source-commit.dart';import 'adapters.dart' as adapter;
Future<Map<String,dynamic>> run(Map<String,dynamic> row)async{
 switch(row['kind']){
 case 'codec':try{var state=DanmakuShieldSyncState();for(final text in row['documents'] as List){state=state.merge(DanmakuShieldSyncState.decode(text));}return {'ok':true,'encoded':state.encode(),'rules':state.rules,'latest':state.latestTimestamp.toString()};}catch(_){return {'ok':false};}
 case 'repository':
  adapter.GStorage.settings={'id':'local','state':row['saved']??'','corrupt':''};adapter.GStorage.shieldList=adapter.RuleBox();for(final word in row['rules'] as List){adapter.GStorage.shieldList.data[word]=word;}
  final repository=DanmakuShieldRepository(),events=<String>[],steps=<Map<String,dynamic>>[];final subscription=repository.changes.listen((e)=>events.add(e.name));
  for(final raw in row['operations'] as List){final operation=raw as Map<String,dynamic>;adapter.DateTime.clock=operation['clock']??1000;dynamic changed;var ok=true;
   try{switch(operation['op']){case 'initialize':await repository.initialize();break;case 'set':changed=await repository.setRule(operation['rule'],deleted:operation['deleted']);break;case 'merge':await repository.mergeSyncState(DanmakuShieldSyncState.decode(operation['document']));break;}}catch(_){ok=false;}
   steps.add({'ok':ok,'changed':changed,'rules':repository.getRules(),'saved':adapter.GStorage.settings['state'],'corrupt':adapter.GStorage.settings['corrupt'],'events':[...events]});
  }
  await subscription.cancel();await repository.dispose();return {'steps':steps};
 case 'commit':
  final trace=<String>[],counts=<String,int>{};final files=<String,String>{if(row['temporary']==true)'tmp':'old-temp',if(row['destination']==true)'dest':'old-dest'};
  final faults=(row['faults']??{})as Map<String,dynamic>;
  void call(String key){trace.add(key);final count=(counts[key]??0)+1;counts[key]=count;if(((faults[key]??[])as List).contains(count))throw StateError('fault');}
  var ok=true;
  try{await const WebDavRemoteFileCommitter().replaceFile(sourceFilePath:'local',temporaryPath:'tmp',destinationPath:'dest',remove:(p)async{call('remove-'+p);files.remove(p);},uploadFromFile:(s,p)async{files[p]='partial';call('upload');files[p]='new';},rename:(a,b)async{call('rename');files[b]=files.remove(a)!;},exists:(p)async{call('exists-'+p);return files.containsKey(p);});}catch(_){ok=false;}
  return {'ok':ok,'trace':trace,'files':files};
 default:throw StateError('Unknown case');
 }
}
void main(List<String> args)async{final rows=jsonDecode(File(args.single).readAsStringSync())as List;final results=[];for(final row in rows){results.add(await run(Map<String,dynamic>.from(row)));}stdout.write(jsonEncode(results));}
`,
);
const cases = [];
const entry = (rule = 'a', at = '0', device = 'local', deleted = false) =>
  `{"rule":${JSON.stringify(rule)},"updatedAt":${at},"deviceId":${JSON.stringify(device)},"deleted":${deleted}}`;
const doc = (entries, version = '1') =>
  `{"version":${version},"entries":[${entries.join(',')}]}`;
const codec = documents => cases.push({ kind: 'codec', documents });
for (const rule of [
  'z',
  'a',
  '__proto__',
  'constructor',
  '中',
  '😀',
  '\ud800',
  '\udfff',
  '\u2028',
  'a/b',
  ' ',
  'x'.repeat(64),
  '😀'.repeat(32),
  '😀'.repeat(33),
  '',
  'x'.repeat(65),
])
  for (const deleted of [false, true])
    codec([doc([entry(rule, '0', 'local', deleted)])]);
for (const at of [
  '-1',
  '-0',
  '0',
  '1',
  '1.0',
  '1e0',
  '9007199254740993',
  '9223372036854775807',
  '9223372036854775808',
  '1e999',
  'null',
  'true',
  '"1"',
])
  codec([doc([entry('a', at)])]);
for (const version of ['1', '1.0', '1e0', '2', 'null', 'true', '"1"'])
  codec([doc([entry()], version)]);
for (const a of ['a', 'A', 'b', '😀', '\ud800'])
  for (const b of ['a', 'A', 'b', '😀', '\ud800'])
    for (const da of [false, true])
      for (const db of [false, true])
        codec([
          doc([entry('a', '10', a, da), entry('z', '0')]),
          doc([entry('a', '10', b, db), entry('new', '9')]),
        ]);
for (const raw of [
  'null',
  '[]',
  '{}',
  '{"version":1,"entries":null}',
  '{"version":1,"entries":[null]}',
  '{"version":1,"entries":[{}]}',
  '{"version":1,"entries":[]',
  '{"version":1,"entries":[],"extra":true}',
])
  codec([raw]);
const operations = (rule = 'a', clock = 1000) => [
  { op: 'initialize' },
  { op: 'set', rule, deleted: false, clock },
  { op: 'set', rule, deleted: false, clock },
  { op: 'set', rule, deleted: true, clock },
  { op: 'set', rule, deleted: true, clock },
  {
    op: 'merge',
    document: doc([
      entry(rule, '5000', 'remote', true),
      entry('restored', '5001', 'remote'),
    ]),
  },
  { op: 'set', rule, deleted: false, clock },
];
for (const rules of [[], ['z', 'a'], ['😀', 'x'], ['b', 'a']])
  for (const saved of [
    '',
    'broken',
    doc([entry('a', '10'), entry('b', '11'), entry('c', '20', 'remote')]),
    doc([entry('a', '9223372036854775807', 'remote', true)]),
  ])
    for (const clock of [0, 1000, 9000])
      cases.push({
        kind: 'repository',
        rules,
        saved,
        operations: operations('a', clock),
      });
for (const rule of [
  '😀',
  '__proto__',
  ' ',
  'x'.repeat(64),
  '😀'.repeat(33),
  '',
])
  cases.push({
    kind: 'repository',
    rules: ['z'],
    saved: '',
    operations: operations(rule),
  });
for (const faults of [
  {},
  { 'remove-tmp': [1] },
  { upload: [1] },
  { 'remove-dest': [1] },
  { rename: [1] },
  { upload: [1], 'remove-tmp': [2] },
  { upload: [1], 'remove-tmp': [2], 'exists-tmp': [1] },
  { 'remove-tmp': [1], 'exists-tmp': [1] },
  { 'remove-dest': [1], 'exists-dest': [1] },
  { rename: [1], 'remove-tmp': [2] },
])
  for (const temporary of [false, true])
    for (const destination of [false, true])
      cases.push({ kind: 'commit', temporary, destination, faults });
fs.writeFileSync(dir + '/cases.json', JSON.stringify(cases, null, 2) + '\n');
fs.writeFileSync(
  work + '/packages.json',
  JSON.stringify({ configVersion: 2, packages: [] }),
);
const dart = path.resolve('.htyf/tools/dart-3.13.7/dart-sdk/bin/dart');
const run = args => {
  const r = spawnSync(dart, args, {
    encoding: 'utf8',
    env: {
      ...process.env,
      PUB_CACHE: path.resolve(work + '/pub-cache'),
      DART_SUPPRESS_ANALYTICS: 'true',
    },
    maxBuffer: 8e6,
  });
  if (r.status !== 0) throw Error(r.stderr || r.error?.message);
  return r.stdout + r.stderr;
};
const sdk = run(['--version']).trim();
if (!sdk.includes('Dart SDK version: 3.13.7 ')) throw Error(sdk);
fs.writeFileSync(
  dir + '/results.json',
  JSON.stringify(
    JSON.parse(
      run([
        `--packages=${path.resolve(work + '/packages.json')}`,
        path.resolve(dir + '/probe.dart'),
        path.resolve(dir + '/cases.json'),
      ]),
    ),
    null,
    2,
  ) + '\n',
);
fs.writeFileSync(
  dir + '/provenance.json',
  JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      sdk,
      cases: cases.length,
      counts: Object.fromEntries(
        ['codec', 'repository', 'commit'].map(k => [
          k,
          cases.filter(x => x.kind === k).length,
        ]),
      ),
      sourceFiles: Object.fromEntries(
        Object.entries(sources).map(([, p]) => [
          p,
          sha(fs.readFileSync('../' + p)),
        ]),
      ),
      copies: Object.fromEntries(
        [...Object.keys(sources), 'probe.dart', 'adapters.dart'].map(p => [
          p,
          sha(fs.readFileSync(dir + '/' + p)),
        ]),
      ),
      scope:
        'Complete Source state/rule/repository/serial-queue/remote-committer bodies. Explicit in-memory Hive/settings/logger and fixed-clock adapters; supplied stable device ID means native Random.secure is not executed. No real WebDAV/Dio/Flutter widget/native crypto.',
    },
    null,
    2,
  ) + '\n',
);
console.log(
  JSON.stringify({
    cases: cases.length,
    counts: Object.fromEntries(
      ['codec', 'repository', 'commit'].map(k => [
        k,
        cases.filter(x => x.kind === k).length,
      ]),
    ),
  }),
);
