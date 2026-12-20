import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
const dir = 'test-support/source-webdav-xml',
  work = '.htyf/webdav108-xml';
fs.mkdirSync(dir, { recursive: true });
fs.mkdirSync(work, { recursive: true });
const vendor = '.htyf/vendor-reference/webdav108/';
fs.writeFileSync(
  dir + '/source-xml.dart',
  fs
    .readFileSync(vendor + 'xml.dart', 'utf8')
    .replace('package:xml/xml.dart', 'adapters.dart')
    .replace("'file.dart'", "'source-file.dart'")
    .replace("'utils.dart'", "'source-helpers.dart'"),
);
fs.copyFileSync(vendor + 'file.dart', dir + '/source-file.dart');
const utils = fs.readFileSync(
  '.htyf/vendor-reference/webdav107/utils.dart',
  'utf8',
);
const fn = prefix => {
  const start = utils.indexOf(prefix);
  if (start < 0) throw Error(prefix);
  return utils.slice(start, utils.indexOf('\n}', start) + 2);
};
const months = utils.slice(
  utils.indexOf('const months ='),
  utils.indexOf('\n};', utils.indexOf('const months =')) + 3,
);
fs.writeFileSync(
  dir + '/source-helpers.dart',
  months +
    '\n' +
    fn('DateTime? str2LocalTime') +
    '\n' +
    fn('String rtrim') +
    '\n' +
    fn('String path2Name') +
    '\nStateError newXmlError(dynamic err)=>StateError(err.toString());\n',
);
fs.writeFileSync(
  dir + '/adapters.dart',
  `import 'dart:convert';
// Structural XmlElement adapter: reference traversal/metadata only, not raw XML parsing.
class XmlElement {XmlElement(Map<String,dynamic> row):name=row['name'],value=row['text']??'',children=[for(final c in row['children']??[])XmlElement(Map<String,dynamic>.from(c))];final String name,value;final List<XmlElement>children;String get text=>value+children.map((c)=>c.text).join();String get local=>name.split(':').last;Iterable<XmlElement>findElements(String tag,{String?namespace})=>children.where((c)=>c.local==tag);Iterable<XmlElement>all()sync*{yield this;for(final c in children)yield*c.all();}}
class XmlDocument {XmlDocument(this.root);final XmlElement root;factory XmlDocument.parse(String source)=>XmlDocument(XmlElement(Map<String,dynamic>.from(jsonDecode(source))));Iterable<XmlElement>findAllElements(String tag,{String?namespace})=>root.all().where((e)=>e.local==tag);}
`,
);
const webdavSource = fs.readFileSync(
  '../../../github/Kazumi/lib/services/sync/webdav.dart',
  'utf8',
);
const pattern = webdavSource.match(
  /RegExp\((r'[^']+')\)\.hasMatch\(name\)/,
)?.[1];
if (!pattern) throw Error('Source filename expression missing');
fs.writeFileSync(
  dir + '/probe.dart',
  String.raw`import 'dart:convert';import 'dart:io';import 'source-xml.dart';
void main(List<String>args){final rows=jsonDecode(File(args.single).readAsStringSync())as List;stdout.write(jsonEncode(rows.map((row){try{final files=WebdavXml.toFiles('/root/',jsonEncode(row['tree']));return {'ok':true,'files':[for(final f in files){'name':f.name,'isDir':f.isDir}],'selected':[for(final f in files)if(f.isDir!=true&&RegExp(SOURCE_FILENAME_PATTERN).hasMatch(f.name??''))f.name]};}catch(_){return {'ok':false};}}).toList()));}
`.replace('SOURCE_FILENAME_PATTERN', () => pattern),
);
const element = (name, text = '', children = []) => ({
  name: 'd:' + name,
  text,
  children,
});
const response = (href, isDir, extra = [], status = 'HTTP/1.1 200 OK') =>
  element('response', '', [
    element('href', href),
    element('propstat', '', [
      element('prop', '', [
        element('resourcetype', '', isDir ? [element('collection')] : []),
        ...extra,
      ]),
      element('status', status),
    ]),
  ]);
const self = response('/root/', true),
  defaultName = 'a'.repeat(32) + '.json',
  cases = [];
const add = (responses, name) =>
  cases.push({ name, tree: element('multistatus', '', responses) });
for (const name of [
  defaultName,
  'A'.repeat(32) + '.json',
  '0'.repeat(31) + '.json',
  '0'.repeat(33) + '.json',
  defaultName + '.cache',
  defaultName + '\n',
  '\n' + defaultName,
  'notes.txt',
  '%E4%B8%AD',
  '中',
  '%FF',
  '%ZZ',
  'a%2Fb',
  'a%00b',
  '',
  defaultName + '///',
])
  for (const isDir of [false, true])
    add([self, response('/root/' + name, isDir)], 'name/' + cases.length);
for (const size of [
  '',
  '0',
  '1',
  '-1',
  ' 80 ',
  '\u008510\u0085',
  '0x10',
  '0xffffffffffffffff',
  '-0xffffffffffffffff',
  '9223372036854775807',
  '9223372036854775808',
  '-9223372036854775808',
  '-9223372036854775809',
  '0x10000000000000000',
  '1.0',
  'foo',
])
  for (const isDir of [false, true])
    add(
      [
        self,
        response('/root/' + defaultName, isDir, [
          element('getcontentlength', size),
        ]),
      ],
      'size/' + cases.length,
    );
for (const date of [
  '2026-10-28T00:00:00Z',
  '2026-02-31',
  '20261028',
  '2026-99-99T99:99:99.123456Z',
  '+999999-01-01',
  'bad',
  '',
  '2026-01-01T00:00:00.123456789Z',
])
  add(
    [
      self,
      response('/root/' + defaultName, false, [element('creationdate', date)]),
    ],
    'creation/' + cases.length,
  );
for (const date of [
  'Wed, 28 Oct 2026 10:20:00 GMT',
  'wed, 99 oct 2026 99:99:99 gmt',
  'Wed, 28 Bad 2026 10:20:00 GMT',
  'Wed, 28 Oct 2026 bad GMT',
  'Wed,  28 Oct 2026 10:20:00 GMT',
  'x',
  '',
])
  add(
    [
      self,
      response('/root/' + defaultName, false, [
        element('getlastmodified', date),
      ]),
    ],
    'modified/' + cases.length,
  );
for (const status of [
  'HTTP/1.1 200 OK',
  '2000',
  'HTTP/1.1 404 Not Found',
  '207',
  '',
])
  for (const selfDir of [false, true])
    add(
      [
        response('/root/', selfDir, [], status),
        response('/root/' + defaultName, false),
      ],
      'status/' + cases.length,
    );
add([response('/root/' + defaultName, false)], 'missing-self');
add([], 'empty');
add(
  [
    self,
    response('/root/' + defaultName, false, [
      element('getcontenttype', 'x'),
      element('getcontenttype', 'y'),
    ]),
  ],
  'duplicate-mimetype',
);
add(
  [
    self,
    response('/root/' + defaultName, false, [
      element('getcontentlength', '0'),
      element('getcontentlength', '1'),
    ]),
  ],
  'duplicate-size',
);
const foreign = JSON.parse(
  JSON.stringify(response('/root/' + defaultName, false)),
);
foreign.name = 'q:response';
foreign.children[1].name = 'q:propstat';
add([self, foreign], 'other-namespace');
const mult = JSON.parse(
  JSON.stringify(response('/root/' + defaultName, false)),
);
mult.children.push(...JSON.parse(JSON.stringify(mult.children.slice(1))));
add([self, mult], 'two-success-propstats');
fs.writeFileSync(dir + '/cases.json', JSON.stringify(cases, null, 2) + '\n');
fs.writeFileSync(
  work + '/packages.json',
  JSON.stringify({ configVersion: 2, packages: [] }),
);
const dart = path.resolve('.htyf/tools/dart-3.13.7/dart-sdk/bin/dart'),
  r = spawnSync(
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
fs.writeFileSync(
  dir + '/provenance.json',
  JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      cases: cases.length,
      sourceFiles: {
        '../../../github/Kazumi/lib/services/sync/webdav.dart': sha(
          '../../../github/Kazumi/lib/services/sync/webdav.dart',
        ),
        [vendor + 'xml.dart']: sha(vendor + 'xml.dart'),
        [vendor + 'file.dart']: sha(vendor + 'file.dart'),
        '.htyf/vendor-reference/webdav107/utils.dart': sha(
          '.htyf/vendor-reference/webdav107/utils.dart',
        ),
      },
      copies: Object.fromEntries(
        [
          'source-xml.dart',
          'source-file.dart',
          'source-helpers.dart',
          'probe.dart',
          'adapters.dart',
        ].map(p => [p, sha(dir + '/' + p)]),
      ),
      scope:
        'Complete installed WebdavXml.toFiles/File and unchanged path/time helpers. Explicit structural XML-tree adapter and error-class adapter; actual Dart core Uri/int/DateTime/RegExp. No raw XML parser/Dio/network/native claims.',
    },
    null,
    2,
  ) + '\n',
);
console.log(
  cases.length + ' actual Source WebDAV structural XML/core scenarios',
);
