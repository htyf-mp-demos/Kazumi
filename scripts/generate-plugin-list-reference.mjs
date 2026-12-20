import fs from 'node:fs';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
const dir = 'test-support/source-plugin-list',
  work = '.htyf/plugin-list-reference';
fs.mkdirSync(dir, { recursive: true });
fs.mkdirSync(work, { recursive: true });
const read = p => fs.readFileSync(p, 'utf8'),
  sha = p =>
    crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex'),
  write = (p, v) =>
    fs.writeFileSync(
      `${dir}/${p}`,
      typeof v === 'string' ? v : JSON.stringify(v, null, 2) + '\n',
    );
const catalogPath = '../../../github/Kazumi/lib/pages/plugin_editor/plugin_catalog_view.dart',
  managePath = '../../../github/Kazumi/lib/pages/plugin_editor/plugin_view_page.dart';
const catalog = read(catalogPath),
  manage = read(managePath);
const visible = catalog.slice(
  catalog.indexOf('  List<PluginHTTPItem> _visibleItems()'),
  catalog.indexOf('  Widget _sortButton()'),
);
const selection = manage.slice(
  manage.indexOf('                  final query = _search.text.trim()'),
  manage.indexOf('                  return ReorderableListView.builder('),
);
write(
  'source-catalog-method.dart',
  "part of 'probe.dart';\nclass CatalogHarness {final Search _search;final Controller _controller;final _CatalogFilter _filter;final _CatalogSort _sort;CatalogHarness(Map c):_search=Search(c['query']),_controller=Controller(c['items']),_filter=_CatalogFilter.values.byName(c['filter']),_sort=_CatalogSort.values.byName(c['sort']);\n" +
    visible +
    '}\n',
);
write(
  'source-manage-selection.dart',
  "part of 'probe.dart';\nMap manageSelection(Map c){final _search=Search(c['query']);final _controller=Controller(c['items']);final all=_controller.pluginHTTPList;final _updatesOnly=c['updatesOnly'];final _selecting=c['selecting'];\n" +
    selection +
    "return {'ids':[for(final p in visible)p.id],'canReorder':canReorder};}\n",
);
write(
  'probe.dart',
  `import 'dart:convert';import 'dart:io';part 'source-catalog-method.dart';part 'source-manage-selection.dart';
enum _CatalogFilter {all,installed,updates} enum _CatalogSort{lastUpdate,name} enum PluginCatalogItemStatus {install,update,installed} enum PluginUpdateAvailability {unknown,notInCatalog,latest,updatable}
class Search{final String text;Search(this.text);}
class PluginHTTPItem{final int id,lastUpdate;final String name,author,baseUrl;final PluginCatalogItemStatus status;PluginHTTPItem(Map m):id=m['id'],lastUpdate=m['lastUpdate'],name=m['name'],author=m['author'],baseUrl=m['baseUrl'],status=PluginCatalogItemStatus.values.byName(m['status']);}
class Controller{final List<PluginHTTPItem> pluginHTTPList;Controller(List items):pluginHTTPList=[for(final row in items)PluginHTTPItem(row)];PluginCatalogItemStatus pluginStatus(PluginHTTPItem item)=>item.status;PluginUpdateAvailability pluginUpdateStatus(PluginHTTPItem item)=>item.status==PluginCatalogItemStatus.update?PluginUpdateAvailability.updatable:PluginUpdateAvailability.latest;}
Future<void> main()async{final cases=jsonDecode(await stdin.transform(utf8.decoder).join()) as List;stdout.write(jsonEncode([for(final c in cases)c['kind']=='catalog'?[for(final p in CatalogHarness(c)._visibleItems())p.id]:manageSelection(c)]));}
`,
);
const cases = [],
  names = [
    'A',
    'a',
    'Z',
    'ä',
    'İ',
    'i',
    'ΟΣ',
    'ος',
    'οσ',
    'ß',
    'SS',
    '𐐨',
    '𐐀',
    '😀',
    '\ue000',
    ' source ',
    'sour ce',
    'α',
    '中',
    '10',
    '2',
  ];
for (const n of [0, 1, 2, 31, 32, 33, 34, 35, 64, 97]) {
  const items = Array.from({ length: n }, (_, id) => ({
    id,
    name: names[(id * 7) % names.length],
    author: names[(id * 11 + 2) % names.length],
    baseUrl: id % 2 ? 'https://a.test/search' : 'abc',
    lastUpdate: (id * 13) % 5,
    status: ['install', 'update', 'installed'][id % 3],
  }));
  for (const query of [
    '',
    ' \u0085 ',
    'i',
    'i\u0307',
    'ΟΣ',
    'ος',
    'οσ',
    '𐐀',
    'ä',
    'a https',
    'ce',
    ' abc ',
  ]) {
    for (const filter of ['all', 'installed', 'updates'])
      for (const sort of ['name', 'lastUpdate'])
        cases.push({ kind: 'catalog', items, query, filter, sort });
    for (const updatesOnly of [false, true])
      for (const selecting of [false, true])
        cases.push({ kind: 'manage', items, query, updatesOnly, selecting });
  }
}
write('cases.json', cases);
fs.writeFileSync(
  work + '/package_config.json',
  JSON.stringify({ configVersion: 2, packages: [] }),
);
const dart = '.htyf/tools/dart-3.13.7/dart-sdk/bin/dart',
  env = {
    ...process.env,
    DART_SUPPRESS_ANALYTICS: 'true',
    PUB_CACHE: process.cwd() + '/.htyf/tools/pub-cache',
  };
const result = spawnSync(
  dart,
  ['--packages=' + work + '/package_config.json', dir + '/probe.dart'],
  {
    input: JSON.stringify(cases),
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
    env,
  },
);
if (result.error || result.status !== 0)
  throw Error(result.error?.message ?? result.stderr);
write('results.json', JSON.parse(result.stdout));
const sdk = spawnSync(dart, ['--version'], {
  encoding: 'utf8',
  env,
}).stdout.trim();
if (!sdk.includes('Dart SDK version: 3.13.7 ')) throw Error(sdk);
write('provenance.json', {
  generatedAt: new Date().toISOString(),
  sdk,
  cases: cases.length,
  counts: {
    catalog: cases.filter(c => c.kind === 'catalog').length,
    manage: cases.filter(c => c.kind === 'manage').length,
  },
  sourceFiles: Object.fromEntries(
    [catalogPath, managePath].map(p => [p, sha(p)]),
  ),
  copies: Object.fromEntries(
    [
      'probe.dart',
      'source-catalog-method.dart',
      'source-manage-selection.dart',
      'cases.json',
      'results.json',
    ].map(p => [p, sha(dir + '/' + p)]),
  ),
  scope:
    'Unmodified Source _visibleItems and manage build selection/reorder expression; explicit lightweight catalog-row/status/TextEditingController adapters. Actual Dart String trim/simple lower/UTF16 compareTo/List.sort. No Flutter geometry, actual controller network/storage or native input.',
});
console.log(JSON.stringify({ cases: cases.length, catalog: 720, manage: 480 }));
