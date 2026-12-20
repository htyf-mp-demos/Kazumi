import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
const dir = 'test-support/source-plugin-controller';
fs.mkdirSync(dir, { recursive: true });
const read = p => fs.readFileSync(p, 'utf8'),
  sha = p =>
    crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const sources = [
  'lib/plugins/plugins_controller.dart',
  'lib/plugins/plugins.dart',
  'lib/modules/plugin/plugin_http_module.dart',
  'lib/utils/version.dart',
  'lib/utils/async_serial_queue.dart',
  'lib/utils/async_single_flight.dart',
  'lib/pages/plugin_editor/plugin_update_actions.dart',
];
const write = (p, v) =>
  fs.writeFileSync(
    path.join(dir, p),
    typeof v === 'string' ? v : JSON.stringify(v, null, 2) + '\n',
  );
let controller = read('../' + sources[0])
  .replace(/^import .*;\n/gm, '')
  .replace(/^part .*;\n/gm, '')
  .replaceAll('@observable', '');
const alias =
  'class PluginsController = _PluginsController with _$PluginsController;';
if (!controller.includes(alias)) throw Error('Controller alias changed');
controller = controller.replace(
  alias,
  `class PluginsController extends _PluginsController {
 PluginsController({PluginCatalogLoader? catalogLoader,PluginLoader? pluginLoader,PluginJsonWriter? pluginJsonWriter,PluginErrorReporter? errorReporter}):super(catalogLoader:catalogLoader,pluginLoader:pluginLoader,pluginJsonWriter:pluginJsonWriter,errorReporter:errorReporter);
}`,
);
write('source-controller.dart', controller);
write(
  'source-catalog-item.dart',
  read('../../../github/Kazumi/lib/modules/plugin/plugin_http_module.dart'),
);
write(
  'source-version.dart',
  read('../../../github/Kazumi/lib/utils/version.dart').replace(/^import .*;\n/gm, ''),
);
for (const [n, f] of [
  ['source-queue.dart', 'async_serial_queue'],
  ['source-single-flight.dart', 'async_single_flight'],
])
  write(n, read('../../../github/Kazumi/lib/utils/' + f + '.dart').replace(/^import .*;\n/gm, ''));
write(
  'source-feedback.dart',
  read('../../../github/Kazumi/lib/pages/plugin_editor/plugin_update_actions.dart').replace(
    /^import .*;\n/gm,
    '',
  ),
);
write(
  'adapters.dart',
  `mixin Store {}
class ObservableList<T> extends ListBase<T> {
 final List<T> _items;
 ObservableList.of(Iterable<T> items):_items=List<T>.of(items);
 int get length=>_items.length;
 set length(int n){_items.length=n;}
 T operator[](int i)=>_items[i];
 void operator[]=(int i,T v){_items[i]=v;}
 void add(T value)=>_items.add(value);
 void addAll(Iterable<T> values)=>_items.addAll(values);
 void insert(int index,T value)=>_items.insert(index,value);
 void insertAll(int index,Iterable<T> values)=>_items.insertAll(index,values);
}
class Plugin {
 String name,version,api,baseUrl;
 Plugin(this.name,this.version,this.api,this.baseUrl);
 factory Plugin.fromJson(Map<String,dynamic> m)=>Plugin(m['name']??'',m['version']??'',m['api']??'1',m['baseUrl']??'');
 bool get requiresNewerClient => int.parse(api) > ApiEndpoints.apiLevel;
 Map<String,dynamic> toJson()=>{'name':name,'version':version,'api':api,'baseUrl':baseUrl};
}
String pluginNameKey(String name)=>name.toLowerCase();
class ApiEndpoints {static const apiLevel=9;}
class PluginValidityTracker {}
class PluginCatalogApi {
 static Future<List<PluginHTTPItem>> getPluginList() async=>throw UnimplementedError('injected catalog required');
 static Future<Plugin> getPlugin(String name) async=>throw UnimplementedError('injected rule required');
}
class KazumiLogger {void i(Object v){} void e(String m,{Object? error,StackTrace? stackTrace}){}}
class File {File(String path);Future<bool> exists()async=>throw UnimplementedError('no native IO');Future<String> readAsString()async=>throw UnimplementedError('no native IO');Future<File> writeAsString(String s)async=>throw UnimplementedError('no native IO');Future<File> delete()async=>throw UnimplementedError('no native IO');String get path=>throw UnimplementedError('no native IO');}
class Directory {final String path;Directory(this.path);Future<Directory> create({bool recursive=false})async=>throw UnimplementedError('no native IO');List<Object> listSync()=>throw UnimplementedError('no native IO');}
Future<Directory> getApplicationSupportDirectory()async=>throw UnimplementedError('no native IO');
class KazumiDialog {static void showToast({required String message}){}}
`,
);
write(
  'probe.dart',
  `import 'dart:async';import 'dart:collection';import 'dart:convert';import 'dart:io';import 'dart:math';
part 'adapters.dart';part 'source-controller.dart';part 'source-catalog-item.dart';part 'source-version.dart';part 'source-queue.dart';part 'source-single-flight.dart';part 'source-feedback.dart';
Future<Object?> run(Map<String,dynamic> c) async {
 if(c['kind']=='version'){final p=PluginsController();return p._remoteIsNewer(c['local'],c['remote']);}
 if(c['kind']=='name')return pluginNameKey(c['value']);
 if(c['kind']=='message'){final r=c['value'];return _batchUpdateMessage(PluginBatchUpdateResult(candidates:r['candidates'],updated:r['updated'],requiresNewerClient:r['requiresNewerClient'],failed:r['failed'],notNewer:r['notNewer']));}
 final writes=<Object?>[],errors=<String>[],downloads=<String>[],steps=<Object?>[];var catalogCalls=0,writeIndex=0;
 final p=PluginsController(catalogLoader:()async{catalogCalls++;if(c['catalogFailure']==true)throw StateError('catalog');return [for(final row in c['catalog']??[])PluginHTTPItem.fromJson(Map<String,dynamic>.from(row))];},pluginLoader:(name)async{downloads.add(name);final raw=c['payloads'][name];if(raw==null||raw=='error')throw StateError('download');return Plugin.fromJson(Map<String,dynamic>.from(raw));},pluginJsonWriter:(json)async{writeIndex++;writes.add(jsonDecode(json));if((c['failWrites']??[]).contains(writeIndex))throw StateError('disk');},errorReporter:(m,e,s){errors.add(m);});
 p.pluginList.addAll([for(final row in c['rules']??[])Plugin.fromJson(Map<String,dynamic>.from(row))]);
 if(c['refresh']==true){try{await p.refreshPluginCatalog();}catch(_){}}
 for(final op in c['operations']){try{switch(op['kind']){
 case 'startup':steps.add(await p.checkPluginUpdatesOnStartup(enabled:op['enabled']));
 case 'status':steps.add(p.pluginUpdateStatus(Plugin.fromJson(Map<String,dynamic>.from(op['rule']))).name);
 case 'single':steps.add((await p.tryUpdatePluginByName(op['name'])).name);
 case 'batch':final r=await p.tryUpdateAllPlugin(ensureCatalog:op['ensure']??true);steps.add({'candidates':r.candidates,'updated':r.updated,'requiresNewerClient':r.requiresNewerClient,'failed':r.failed,'notNewer':r.notNewer});
 case 'import':await p.updatePlugins([for(final row in op['rules'])Plugin.fromJson(Map<String,dynamic>.from(row))]);steps.add(null);
 case 'remove':await p.removePlugins(Set<String>.from(op['names']));steps.add(null);
 case 'reorder':await p.onReorder(op['from'],op['to']);steps.add(null);
 }}catch(_){steps.add('error');}}
 return {'steps':steps,'rules':[for(final r in p.pluginList)r.toJson()],'writes':writes,'errors':errors,'downloads':downloads,'catalogCalls':catalogCalls};
}
Future<void> main()async{final data=jsonDecode(await stdin.transform(utf8.decoder).join()) as List;final out=<Object?>[];for(final c in data)out.add(await run(Map<String,dynamic>.from(c)));stdout.write(jsonEncode(out));}
`,
);
// Parts share one library so complete private Source methods remain callable.
for (const name of [
  'adapters.dart',
  'source-controller.dart',
  'source-catalog-item.dart',
  'source-version.dart',
  'source-queue.dart',
  'source-single-flight.dart',
  'source-feedback.dart',
]) {
  const value = read(path.join(dir, name));
  write(name, "part of 'probe.dart';\n" + value);
}
const versions = [
  '',
  '0',
  '1',
  '1.0',
  '1.0.0',
  '1.2',
  '1.10',
  '2.bad',
  '1.bad',
  'bad',
  '-1',
  '+1',
  ' 1 ',
  '1.',
  '1..2',
  '0x10',
  '+0xffffffffffffffff',
  '-0x8000000000000000',
  '9223372036854775807',
  '9223372036854775808',
  '18446744073709551616',
  '1.9007199254740993',
  '1.9007199254740992',
  '1.0x10000000000000000',
  '\u00851\u0085',
];
const cases = versions.flatMap(local =>
  versions.map(remote => ({ kind: 'version', local, remote })),
);
for (const value of [
  'ABC',
  ' A ',
  'İ',
  'ΟΣ',
  'Σ',
  'ẞ',
  '𝔄',
  'Rule\u0130',
  '中文',
])
  cases.push({ kind: 'name', value });
for (let updated = 0; updated < 3; updated++)
  for (let incompatible = 0; incompatible < 2; incompatible++)
    for (let failed = 0; failed < 2; failed++)
      for (let skipped = 0; skipped < 2; skipped++)
        cases.push({
          kind: 'message',
          value: {
            candidates: updated + incompatible + failed + skipped,
            updated,
            requiresNewerClient: incompatible,
            failed,
            notNewer: skipped,
          },
        });
const rule = (
  name = 'A',
  version = '1',
  api = '9',
  baseUrl = 'https://owned.test',
) => ({ name, version, api, baseUrl });
const catalog = (name = 'A', version = '2') => ({
  name,
  version,
  author: 'fixture',
  useNativePlayer: true,
  lastUpdate: 0,
});
for (const api of [
  '1',
  '9',
  '10',
  '9.0',
  'invalid',
  '+9',
  ' 9 ',
  '0x9',
  '0xffffffffffffffff',
  '-1',
  '9223372036854775808',
  '\u00859\u0085',
])
  cases.push({
    kind: 'scenario',
    rules: [rule()],
    refresh: true,
    catalog: [catalog('a')],
    payloads: { a: rule('A', '2', api) },
    operations: [{ kind: 'single', name: 'A' }],
  });
for (const [name, version] of [
  ['Other', '2'],
  ['', '2'],
  [' a ', '2'],
  ['A', '1'],
  ['A', '0'],
  ['A', '2.bad'],
  ['A', '1.bad'],
])
  cases.push({
    kind: 'scenario',
    rules: [rule()],
    refresh: true,
    catalog: [catalog()],
    payloads: { A: rule(name, version) },
    operations: [{ kind: 'single', name: 'A' }],
  });
cases.push({
  kind: 'scenario',
  rules: [],
  catalog: [],
  payloads: {},
  operations: [
    { kind: 'startup', enabled: false },
    { kind: 'status', rule: rule() },
    { kind: 'batch', ensure: false },
  ],
});
cases.push({
  kind: 'scenario',
  rules: [rule('a')],
  catalog: [catalog('A', '0'), catalog('a', '2')],
  payloads: { a: rule('a', '2') },
  operations: [
    { kind: 'startup', enabled: true },
    { kind: 'status', rule: rule('A') },
    { kind: 'batch', ensure: false },
  ],
});
for (const fail of [[], [1], [2]])
  cases.push({
    kind: 'scenario',
    rules: [rule(), rule('B')],
    refresh: true,
    catalog: [catalog(), catalog('B')],
    payloads: { A: rule('A', '2'), B: rule('B', '2') },
    failWrites: fail,
    operations: [
      { kind: 'batch', ensure: false },
      { kind: 'import', rules: [rule('c')] },
      { kind: 'remove', names: ['A'] },
      { kind: 'reorder', from: 0, to: 1 },
    ],
  });
for (let n = 0; n < 7; n++)
  cases.push({
    kind: 'scenario',
    rules: Array.from({ length: n }, (_, i) => rule('R' + i)),
    refresh: true,
    catalog: Array.from({ length: n }, (_, i) => catalog('R' + i)),
    payloads: Object.fromEntries(
      Array.from({ length: n }, (_, i) => [
        'R' + i,
        i % 4 === 0
          ? rule('R' + i, '2')
          : i % 4 === 1
            ? rule('R' + i, '2', '10')
            : i % 4 === 2
              ? 'error'
              : rule('R' + i, '1'),
      ]),
    ),
    operations: [{ kind: 'batch', ensure: false }],
  });
for (const name of ['A', 'a', ' A '])
  cases.push({
    kind: 'scenario',
    rules: [rule(), rule('B')],
    catalog: [],
    payloads: {},
    operations: [
      { kind: 'import', rules: [rule(name, '2'), rule('C')] },
      { kind: 'remove', names: ['a'] },
      { kind: 'reorder', from: 0, to: 2 },
    ],
  });
write('cases.json', cases);
const dart =
  process.env.DART ?? path.resolve('.htyf/tools/dart-3.13.7/dart-sdk/bin/dart');
write(
  'lowercase-probe.dart',
  "import 'dart:convert';\nimport 'dart:io';\nvoid main(){final rows=<List<int>>[];for(var n=0;n<=0x10ffff;n++){if(n>=0xd800&&n<=0xdfff)continue;final c=String.fromCharCode(n),lower=c.toLowerCase();if(lower!=c){if(lower.runes.length!=1)throw StateError('Expansion at $n');if(('X'+c+'\u03a3').toLowerCase()!=('x'+lower+'\u03c3'))throw StateError('Context at $n');rows.add([n,lower.runes.single]);}}stdout.write(jsonEncode(rows));}\n",
);
const lowerRun = spawnSync(dart, [path.resolve(dir, 'lowercase-probe.dart')], {
  encoding: 'utf8',
});
if (lowerRun.status !== 0) throw Error(lowerRun.stderr);
const lower = JSON.parse(lowerRun.stdout);
write('lowercase.json', lower);
const lowerTs =
  '/** Generated from installed Dart3.13.7 String.toLowerCase over all Unicode scalars.\n * Source uses simple mapping (including İ→i and Σ→σ), without JS context folding.\n * Reproduce with scripts/generate-plugin-controller-reference.mjs. */\nconst lowercase = new Map<number, number>(' +
  JSON.stringify(lower) +
  ');\nexport function sourcePluginNameKey(value: string): string {\n  let result = \"\";\n  for (const character of value) {\n    const n = character.codePointAt(0)!;\n    result += String.fromCodePoint(lowercase.get(n) ?? n);\n  }\n  return result;\n}\n';
fs.writeFileSync('src/content/source-plugin-lowercase.ts', lowerTs);
const result = spawnSync(dart, [path.resolve(dir, 'probe.dart')], {
  input: JSON.stringify(cases),
  encoding: 'utf8',
  maxBuffer: 20 * 1024 * 1024,
});
if (result.status !== 0) throw Error(result.stderr || result.stdout);
const results = JSON.parse(result.stdout);
write('results.json', results);
write('provenance.json', {
  generatedAt: new Date().toISOString(),
  sdk: spawnSync(dart, ['--version'], { encoding: 'utf8' }).stdout.trim(),
  cases: cases.length,
  lowercase: {
    scalarsChecked: 1112064,
    changed: lower.length,
    contextChecks: lower.length,
    sha256: sha(path.join(dir, 'lowercase.json')),
  },
  counts: Object.fromEntries(
    [...new Set(cases.map(c => c.kind))].map(k => [
      k,
      cases.filter(c => c.kind === k).length,
    ]),
  ),
  sourceFiles: Object.fromEntries(
    sources.map(p => ['../' + p, sha('../' + p)]),
  ),
  copies: Object.fromEntries(
    fs
      .readdirSync(dir)
      .filter(n => n.endsWith('.dart'))
      .map(n => [n, sha(path.join(dir, n))]),
  ),
  scope:
    'Actual complete PluginsController class, AsyncSerialQueue/SingleFlight, needUpdate, PluginHTTPItem and feedback functions. Only imports/generated MobX alias/annotation boundaries replaced. Explicit ObservableList/Plugin-field model, file/provider/logger/dialog adapters; injected loaders/writer are used. No network, full Plugin DTO, native MMKV/UI/frame validation.',
});
console.log(
  JSON.stringify({
    cases: cases.length,
    counts: JSON.parse(read(path.join(dir, 'provenance.json'))).counts,
  }),
);
