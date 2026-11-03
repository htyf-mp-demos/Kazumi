import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
const dir = 'test-support/source-rule-import';
fs.mkdirSync(dir, { recursive: true });
const read = p => fs.readFileSync(p, 'utf8'),
  sha = p =>
    crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex'),
  write = (p, v) =>
    fs.writeFileSync(
      path.join(dir, p),
      typeof v === 'string' ? v : JSON.stringify(v, null, 2) + '\n',
    );
const sources = [
  'lib/plugins/plugins.dart',
  'lib/plugins/api_rule_config.dart',
  'lib/plugins/anti_crawler_config.dart',
  'lib/services/plugin/plugin_import_parser.dart',
  'lib/utils/encoding.dart',
  'lib/request/config/api_endpoints.dart',
];
let model = read('../' + sources[0]);
model =
  model.slice(
    model.indexOf('String pluginNameKey'),
    model.indexOf('  RuleExecutionConfig get _executionConfig'),
  ) + '}\n';
model = model.replace(
  '  static final RuleEngine _ruleEngine = RuleEngine();\n',
  '',
);
const parts = {
  'source-plugin-model.dart': model,
  'source-api-config.dart': read('../' + sources[1]),
  'source-anti-config.dart': read('../' + sources[2]),
  'source-import.dart': read('../' + sources[3]).replace(/^import .*;\n/gm, ''),
  'source-encoding.dart': read('../' + sources[4]).replace(
    /^import .*;\n/gm,
    '',
  ),
};
for (const [n, s] of Object.entries(parts))
  write(n, "part of 'probe.dart';\n" + s);
write(
  'probe.dart',
  `import 'dart:convert';import 'dart:io';
${Object.keys(parts)
  .map(n => "part '" + n + "';")
  .join('')}
class ApiEndpoints {static const int apiLevel=9;}
Map<String,dynamic> dto(Plugin p){final result=<String,dynamic>{'ok':true};try{result['encoded']=jsonEncode(p.toJson());}catch(e){result['encodeError']=e.toString();}try{result['requiresNewer']=p.requiresNewerClient;}catch(e){result['requiresError']=e.toString();}return result;}
Object? run(Map<String,dynamic> c){try{switch(c['kind']){
 case 'dto':return dto(Plugin.fromJson(Map<String,dynamic>.from(jsonDecode(c['text']))));
 case 'template':return dto(Plugin.fromTemplate());
 case 'decode':return {'ok':true,'text':kazumiBase64ToJson(c['text'])};
 case 'encode':return {'ok':true,'text':jsonToKazumiBase64(c['text'])};
 case 'import':final r=PluginImportParser.parse(c['text']);final result=<String,dynamic>{'ok':true,'duplicates':r.duplicateCount,'failures':r.failures};try{result['encoded']=jsonEncode([for(final p in r.plugins)p.toJson()]);}catch(e){result['encodeError']=e.toString();}return result;
}}catch(e){return {'ok':false,'error':e.toString()};}throw StateError('unknown case');}
Future<void> main()async{final cases=jsonDecode(await stdin.transform(utf8.decoder).join()) as List;stdout.write(jsonEncode([for(final c in cases)run(Map<String,dynamic>.from(c))]));}
`,
);
const cases = [
  { kind: 'template' },
  { kind: 'dto', text: '{}' },
  { kind: 'dto', text: '{"name":"A"}' },
];
const add = json =>
  cases.push({
    kind: 'dto',
    text: typeof json === 'string' ? json : JSON.stringify(json),
  });
const values = [null, '', ' text ', 0, 1, true, [], {}, 'false'];
for (const key of [
  'type',
  'name',
  'userAgent',
  'baseURL',
  'searchURL',
  'searchList',
  'searchName',
  'searchResult',
  'chapterRoads',
  'chapterResult',
  'referer',
  'muliSources',
  'useWebview',
  'useNativePlayer',
  'usePost',
  'useLegacyParser',
  'adBlocker',
])
  for (const value of values) add({ name: 'A', [key]: value });
for (const key of ['api', 'version'])
  for (const raw of [
    'null',
    '9',
    '9.0',
    '-0.0',
    '1e-7',
    '1e21',
    '9223372036854775807',
    '9223372036854775808',
    'true',
    '[1,2.0]',
    '{"x":1.0}',
    '" 9 "',
    '"0x9"',
    '"9.0"',
  ])
    add(`{"name":"A","${key}":${raw}}`);
for (const value of [null, {}, [], 0, 'x', true])
  add({ name: 'A', antiCrawlerConfig: value });
for (const key of [
  'enabled',
  'captchaType',
  'captchaDetectType',
  'captchaImage',
  'captchaInput',
  'captchaButton',
  'captchaDetectValue',
  'captchaScript',
])
  for (const value of [null, 1, '1', false, {}, []])
    add({ name: 'A', antiCrawlerConfig: { [key]: value } });
for (const key of ['captchaType', 'captchaDetectType'])
  add(`{"name":"A","antiCrawlerConfig":{"${key}":1.0}}`);
for (const field of ['searchApiConfig', 'chapterApiConfig']) {
  for (const value of [null, {}, [], 0, 'x', true])
    add({ name: 'A', [field]: value, searchMode: 'api', chapterMode: 'api' });
  for (const key of [
    'request',
    'listPath',
    'namePath',
    'sourcePath',
    'sourceTemplate',
    'roadsPath',
    'roadNamePath',
    'episodesPath',
    'episodeNamePath',
    'episodeUrlPath',
    'roadNamesPath',
    'roadEpisodesPath',
    'roadSeparator',
    'episodeSeparator',
    'fieldSeparator',
    'variables',
    'episodePage',
  ])
    for (const value of [null, {}, [], 1, ' text '])
      add({
        name: 'A',
        searchMode: 'api',
        chapterMode: 'api',
        [field]: { [key]: value },
      });
  for (const key of ['method', 'url', 'headers', 'query', 'bodyType', 'body'])
    for (const value of [null, {}, [], 1, 'post', 'json'])
      add({
        name: 'A',
        searchMode: 'api',
        chapterMode: 'api',
        [field]: { request: { [key]: value } },
      });
}
for (const mode of ['api', 'xpath', 'API', ' api ', null, 1])
  for (const format of ['nested', 'delimited', 'unknown', null])
    add({
      name: 'A',
      searchMode: mode,
      chapterMode: mode,
      searchApiConfig: {
        request: { url: '/search' },
        sourceTemplate: '\u0085 @source \u0085',
      },
      chapterApiConfig: {
        request: { url: '/chapters' },
        format,
        roadNamesPath: '$.names',
        roadsPath: '$.inactive',
        variables: { id: null, n: 3, object: { a: 2 } },
      },
    });
add(
  '{"name":"A","searchMode":"api","searchApiConfig":{"request":{"url":"/x","query":{"2":1.0,"1":9223372036854775807},"body":{"n":-0.0},"bodyType":"json"}},"chapterMode":"api","chapterApiConfig":{"variables":{"2":1.0,"1":9007199254740993},"episodePage":{"url":"/e","query":{"x":3.0}}}}',
);
const link = (json, scheme = 'kazumi://') =>
  scheme +
  Buffer.from(typeof json === 'string' ? json : JSON.stringify(json)).toString(
    'base64',
  );
const a = link({ name: 'A', api: '9' }),
  b = link({ name: 'B' });
for (const text of [
  '',
  ' \u0085 ',
  '{}',
  '[]',
  'null',
  '42',
  '"text"',
  '[42,null]',
  JSON.stringify(a),
  JSON.stringify([a, { name: 'B' }, b]),
  JSON.stringify([
    { name: 'same', version: '1' },
    { name: 'SAME', version: '2' },
  ]),
  JSON.stringify([{ name: 'A' }, { name: ' A ' }]),
  JSON.stringify([{ name: 'İ' }, { name: 'i' }]),
  '{"name":"minimal"}',
  '{"name":"A","api":9.0}',
  '{"name":"A","api":"10"}',
  a,
  a.toUpperCase().replace(a.slice(9).toUpperCase(), a.slice(9)),
  a + ' thanks',
  a + ' 谢谢分享',
  a + '\n' + b,
  a + '、' + b,
  a.slice(0, 17) + '\n  ' + a.slice(17),
  'prefix ' + a + ' thanks ' + b + ' end',
  'kazumi://%zz\n' + b,
  'kazumi://not-base64!\n' + b,
  link([42]) + '\n' + b,
  'KAZUMI:' + a.slice(9),
  'kazumi://' + encodeURIComponent(a.slice(9)),
  a.replace(/=+$/, ''),
  a.replace(/=/g, '%3D'),
  a.replace(/=/g, '%253D'),
])
  cases.push({ kind: 'import', text });
for (const payload of [
  '',
  'A',
  'AA',
  'AAA',
  'AB==',
  'AA=',
  'AA===',
  '====',
  'A=AA',
  'A===',
  'AAAA=',
  'AA%3D%3D',
  'AA%253D%253D',
  '%zz',
  'YWJjZA',
  'YWJjZA=',
  'YWJjZA==',
  'YWJjZA===',
  'YWJjZA==thanks',
  '77u/YQ==',
  'wA==',
  '/w==',
  '4oA=',
])
  cases.push({ kind: 'decode', text: 'kazumi://' + payload });
for (const text of [
  'missing',
  'KAZUMI:',
  ' KAZUMI://YQ== ',
  'kazumi://Y Q==',
  'kazumi://Y\u0085Q==',
  'kazumi://YQ==\n',
  'kazumi://%EF%BF%BD',
  'kazumi://%',
  'kazumi://%E0%A4%A',
])
  cases.push({ kind: 'decode', text });
for (const text of [
  '',
  '中文 😀',
  '\ud800',
  '\udc00',
  '\ufeffabc',
  '{"n":1.0}',
])
  cases.push({ kind: 'encode', text });
for (const raw of [
  '1e400',
  '1e-400',
  '-0.0',
  '0.000001',
  '1e-7',
  '1e21',
  '1.2345678901234567',
  '9007199254740993',
  '9223372036854775807',
  '9223372036854775808',
  '-9223372036854775808',
  '-9223372036854775809',
]) {
  add(
    '{"name":"numbers","searchMode":"api","searchApiConfig":{"request":{"url":"/x","bodyType":"json","body":{"n":' +
      raw +
      '}}}}',
  );
}
for (const raw of [
  '9223372036854775807',
  '-9223372036854775808',
  '9223372036854775808',
])
  add('{"name":"int64","antiCrawlerConfig":{"captchaType":' + raw + '}}');
for (const api of [
  '',
  ' ',
  '+',
  '0x',
  '0xG',
  '0009.0',
  ' 0009.0 ',
  '9223372036854775808',
  '-9223372036854775809',
  '111111111111111111111x',
  '99999999999999999999999999999999999999999x',
])
  cases.push({
    kind: 'import',
    text: JSON.stringify({ name: 'API error', api }),
  });
for (const name of ['中文 😀', '\ud800', '\udc00', '\u2028', '\u0000'])
  add({ name });
const unicodeLink = link({ name: '中文 😀' });
cases.push({
  kind: 'import',
  text: unicodeLink
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace('kazumi:__', 'kazumi://')
    .replace(/=+$/, ''),
});
for (const payload of [
  '中文',
  '😀',
  '%C2%85',
  '%EF%BB%BFYQ==',
  '%41%42%3D%3D',
  'AA%',
  'AA%2',
  'AA%GG',
])
  cases.push({ kind: 'decode', text: 'kazumi://' + payload });
write(
  'uppercase-probe.dart',
  `import 'dart:convert';import 'dart:io';void main(){final rows=<List<int>>[];for(var n=0;n<=0x10ffff;n++){if(n>=0xd800&&n<=0xdfff)continue;final c=String.fromCharCode(n),upper=c.toUpperCase();if(c!=upper){if(upper.runes.length!=1)throw StateError('expansion');rows.add([n,upper.runes.single]);}}stdout.write(jsonEncode(rows));}`,
);
const caseDart = path.resolve('.htyf/tools/dart-3.13.7/dart-sdk/bin/dart');
const upperRun = spawnSync(
  caseDart,
  [path.resolve(dir, 'uppercase-probe.dart')],
  { encoding: 'utf8' },
);
if (upperRun.status !== 0) throw Error(upperRun.stderr);
const upper = JSON.parse(upperRun.stdout);
write('uppercase.json', upper);
fs.writeFileSync(
  'src/content/source-rule-uppercase.ts',
  '/** Generated installed Dart3.13.7 simple uppercase, all Unicode scalars. */\nconst mapping = new Map<number,number>(' +
    JSON.stringify(upper) +
    ');\nexport function sourceRuleUppercase(value:string):string {let result=\"\";for(const c of value){const n=c.codePointAt(0)!;result+=String.fromCodePoint(mapping.get(n)??n);}return result;}\n',
);
for (const method of ['poßt', 'ıget', 'İget', 'οσ', 'get'])
  add({
    name: 'A',
    searchMode: 'api',
    searchApiConfig: { request: { method } },
  });
write('cases.json', cases);
const dart = path.resolve('.htyf/tools/dart-3.13.7/dart-sdk/bin/dart'),
  result = spawnSync(dart, [path.resolve(dir, 'probe.dart')], {
    input: JSON.stringify(cases),
    encoding: 'utf8',
    maxBuffer: 30 * 1024 * 1024,
  });
if (result.status !== 0) throw Error(result.stderr);
write('results.json', JSON.parse(result.stdout));
write('provenance.json', {
  generatedAt: new Date().toISOString(),
  sdk: spawnSync(dart, ['--version'], { encoding: 'utf8' }).stdout.trim(),
  cases: cases.length,
  uppercase: {
    scalarsChecked: 1112064,
    changed: upper.length,
    sha256: sha(path.join(dir, 'uppercase.json')),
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
    ['probe.dart', 'uppercase-probe.dart', ...Object.keys(parts)].map(n => [
      n,
      sha(path.join(dir, n)),
    ]),
  ),
  sdkSources: Object.fromEntries(
    [
      '.htyf/tools/dart-3.13.7/dart-sdk/lib/_internal/vm_shared/lib/integers_patch.dart',
      '.htyf/tools/dart-3.13.7/dart-sdk/lib/convert/base64.dart',
      '.htyf/tools/dart-3.13.7/dart-sdk/lib/core/exceptions.dart',
    ].map(p => [p, sha(p)]),
  ),
  scope:
    'Actual complete Plugin model constructors/fromJson/fromTemplate/toJson/getters, API/anti-crawler config classes, encoding.dart and PluginImportParser. Non-model network methods/static engine excluded at the declared RuleExecutionConfig seam; only ApiEndpoints constant adapter. No model-field adapters, network, native UI or storage execution.',
});
console.log(
  JSON.stringify({
    cases: cases.length,
    uppercase: {
      scalarsChecked: 1112064,
      changed: upper.length,
      sha256: sha(path.join(dir, 'uppercase.json')),
    },
    counts: JSON.parse(read(path.join(dir, 'provenance.json'))).counts,
  }),
);
