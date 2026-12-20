import fs from 'node:fs';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';

// Run the complete Source codec/state/direct and bounded-stream merger. Only
// the BangumiItem data constructor is adapted; Flutter/Hive are not executed.
const dir = 'test-support/source-history-sync';
const work = '.htyf/history-sync-reference';
fs.mkdirSync(dir, { recursive: true });
fs.mkdirSync(work, { recursive: true });
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const originals = [
  '../../../github/Kazumi/lib/modules/history/history_sync.dart',
  '../../../github/Kazumi/lib/modules/history/history_module.dart',
  '../../../github/Kazumi/lib/modules/bangumi/bangumi_tag.dart',
];
const parts = [];
for (const original of originals) {
  const name = original.split('/').at(-1);
  const source = fs.readFileSync(original, 'utf8')
    .replace(/^import [^\n]+\n/gm, '')
    .replace(/^part [^\n]+\n/gm, '')
    .replace(/^[ \t]*@Hive(?:Type|Field)\([^\n]+\)\n/gm, '');
  fs.writeFileSync(`${dir}/${name}`, `part of 'probe.dart';\n${source}`);
  parts.push(`part '${name}';`);
}
const sourceAdapters = fs.readFileSync('test-support/source-hive-collect/adapters.dart', 'utf8');
const itemStart = sourceAdapters.indexOf('class BangumiItem ');
const itemEnd = sourceAdapters.indexOf('\nclass CollectedBangumi', itemStart);
fs.writeFileSync(`${dir}/item.dart`, `part of 'probe.dart';\n${sourceAdapters.slice(itemStart, itemEnd)}\n`);
fs.writeFileSync(`${dir}/probe.dart`, `import 'dart:convert';import 'dart:io';import 'dart:math';
${parts.join('\n')}
part 'item.dart';
Map stable(HistorySyncSnapshot value) => value.toJson()..['generatedAt']=0;
Map run(Map row) {
  try {
    switch(row['kind']) {
      case 'utf8':
        return {'ok':true,'decoded':utf8.decode((row['bytes'] as List).cast<int>(),allowMalformed:row['tolerate']==true)};
      case 'lines':
        final events=HistorySyncCodec.eventsFromJsonLines(row['content']);
        return {'ok':true,'events':events.map((e)=>e.toJson()).toList(),'encoded':HistorySyncCodec.eventsToJsonLines(events),'versions':events.map((e)=>e.version).toList()};
      case 'history':
        final history=HistorySyncCodec.historyFromJson(Map<String,dynamic>.from(row['value']));
        return {'ok':true,'history':HistorySyncCodec.historyToJson(history),'key':history.key,'snapshot':stable(HistorySyncSnapshot.fromHistories([history]))};
      case 'snapshot':
        final snapshot=HistorySyncSnapshot.fromJson(Map<String,dynamic>.from(row['value']));
        return {'ok':true,'snapshot':stable(HistorySyncState.fromSnapshot(snapshot).toSnapshot())};
      case 'merge':
        final snapshot=HistorySyncSnapshot.fromJson(Map<String,dynamic>.from(row['snapshot']??{'generatedAt':0}));
        final events=(row['events'] as List).map((e)=>HistorySyncEvent.fromJson(Map<String,dynamic>.from(e))).toList();
        if(row['mode']=='direct') return {'ok':true,'snapshot':stable(HistorySyncMerger.merge(snapshot:snapshot,events:events))};
        final merger=HistorySyncStreamMerger(snapshot)..addAll(events);
        return {'ok':true,'snapshot':stable(merger.snapshot())};
      default:throw StateError('Unknown fixture');
    }
  } catch(e) {return {'ok':false,'error':e.runtimeType.toString()};}
}
void main(List<String>args) {
 final rows=jsonDecode(File(args.single).readAsStringSync()) as List;
 stdout.write(jsonEncode(rows.map((r)=>run(r)).toList()));
}
`);

const subject = (id = 7, name = '原版番剧') => ({ id, type: 2, name });
const event = (op, seq = 1, at = 100) => ({
  eventId: `device:${seq}`, deviceId: 'device', seq, op, updatedAt: at,
  ...(op.startsWith('upsert') ? { bangumiItem: subject(), adapterName: '源', episode: 1 } : {}),
  ...(op === 'upsertProgress' ? { road: 0, progressMs: 1234 } : {}),
});
const history = (kind = 'online', id = 7) => ({
  bangumiItem: subject(id), lastWatchEpisode: 2, adapterName: '源',
  lastWatchTime: 90, lastSrc: 'https://example.test/subject',
  lastWatchEpisodeName: '第2集', entryKind: kind, episodePageUrl: '/episode/2',
  progresses: { 1: { episode: 1, road: 0, progressMs: 5000, updatedAtMs: 80 } },
});
const cases = [];
const pushMerge = row => {
  for (const mode of ['direct', 'stream']) cases.push({ kind: 'merge', mode, ...row });
};
for (const at of [0, -1, -100, 100, 1793145600123, 8640000000000000]) {
  for (const op of ['upsertProgress', 'upsertWatchState', 'deleteHistory', 'clearAll']) {
    const value = event(op, 1, at);
    if (op === 'deleteHistory') value.entityKey = '源7';
    cases.push({ kind: 'lines', content: `${JSON.stringify(value)}\r\n` });
    pushMerge({ events: [value] });
  }
}
for (const kind of ['online', 'offline', 'unknown', '']) {
  cases.push({ kind: 'history', value: history(kind) });
  const oldKey = '源7', scoped = `源7::${kind === 'offline' ? 'offline' : 'online'}`;
  cases.push({ kind: 'snapshot', value: {
    generatedAt: 0, histories: [history(kind)],
    itemVersions: { [oldKey]: '2', [scoped]: '1' },
    progressVersions: { [oldKey]: { 1: '4', 2: 3 }, [scoped]: { 1: '3', 3: null } },
    deletedVersions: { [oldKey]: '5', [scoped]: '6' },
  } });
}
// Sparse legacy fields and Source num.toInt conversion.
for (const omit of ['lastSrc', 'lastWatchEpisodeName', 'entryKind', 'episodePageUrl']) {
  const value = history(); delete value[omit]; cases.push({ kind: 'history', value });
}
cases.push({ kind: 'history', value: { ...history(), lastWatchEpisode: 2.9,
  progresses: { '+01': { episode: 2.8, road: 1.9, progressMs: -3.9 } } } });
for (const field of ['bangumiItem', 'lastWatchEpisode', 'adapterName', 'lastWatchTime', 'progresses']) {
  const value = history(); delete value[field]; cases.push({ kind: 'history', value });
}
for (const value of [null, [], 'invalid', { id: 7 }, { id: '7', type: 2 }])
  cases.push({ kind: 'history', value: { ...history(), bangumiItem: value } });
for (const invalid of ['', '{}', 'null', '[]', '{', JSON.stringify({ ...event('upsertProgress'), road: '0' }), JSON.stringify({ ...event('clearAll'), op: 'unknown' })])
  cases.push({ kind: 'lines', content: invalid });
cases.push({ kind: 'lines', content: ` \r\n\u0085${JSON.stringify(event('clearAll'))}\u0085\r${JSON.stringify(event('deleteHistory'))}\n` });
for(const value of ['9223372036854775807','-9223372036854775808','9223372036854775808','1e30','1.9','-1.9']) {
  cases.push({kind:'lines',content:`{"eventId":"large","deviceId":"large","seq":${value},"op":"clearAll","updatedAt":${value}}`});
}
cases.push({kind:'lines',content:'{"eventId":"aliases","deviceId":"d","seq":1,"op":"upsertWatchState","updatedAt":100,"adapterName":"源","episode":1,"bangumiItem":{"id":9223372036854775807,"type":2,"alias":[1.0,1e-7,1e21,-0.0,{"x":2.0}]}}'});
for(const text of ['0x7fffffffffffffff','0x8000000000000000','0xffffffffffffffff','-0x8000000000000000','18446744073709551615','  +1  ']) {
  cases.push({kind:'history',value:{...history(),progresses:{[text]:{episode:1,road:0,progressMs:1}}}});
}
for(const bytes of [[],[0xef,0xbb,0xbf],[0xef,0xbb,0xbf,65],[0xe4,0xb8,0xad],[0xf0,0x9f,0x8c,0xb8],[0xe0,0x80,0xaf],[0xed,0xa0,0x80],[0xf4,0x90,0x80,0x80],[0xf0,0x9f],[0xe4,0xb8,65],...Array.from({length:256},(_,i)=>[i,0x80,65])]) {
  for(const tolerate of [false,true])cases.push({kind:'utf8',bytes,tolerate});
}
for (const optional of [{ lastSrc: null }, { lastWatchEpisodeName: '' }, { carriesWatchState: false, lastSrc: 'legacy' }, { carriesWatchState: true }, { eventId: 'local-state:watch', lastSrc: 'local' }]) {
  const value = { ...event('upsertProgress'), ...optional };
  cases.push({ kind: 'lines', content: JSON.stringify(value) });
  pushMerge({ events: [value] });
}
// Deterministic mixtures cover scoped/legacy tombstones, online/offline
// separation, global clears, sparse watch state and equal-version collisions.
let seed = 741;
const next = n => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) % n; };
const ops = ['upsertProgress', 'upsertWatchState', 'deleteHistory', 'clearAll'];
for (let c = 0; c < 96; c++) {
  const events = [];
  for (let i = 0, size = next(45); i < size; i++) {
    const op = ops[next(ops.length)], id = next(3) + 7, kind = next(2) ? 'online' : 'offline';
    const value = event(op, next(16), next(20) + 80);
    value.eventId = `${['A', '中', '🌸', '\ue000'][next(4)]}:${value.seq}`;
    if (op.startsWith('upsert')) Object.assign(value, {
      bangumiItem: subject(id, `版本${i}`), adapterName: '源', episode: next(4) + 1,
      entryKind: kind, episodePageUrl: next(2) ? '' : '/new',
      ...(next(3) ? {} : { lastSrc: next(2) ? 'src' : '', lastWatchEpisodeName: '集' }),
    });
    if (op === 'deleteHistory') value.entityKey = `源${id}${next(2) ? '' : `::${kind}`}`;
    events.push(value);
  }
  pushMerge({ snapshot: {
    generatedAt: 0, histories: [history('online'), history('offline')],
    itemVersions: { '源7': '0000000000000090|import' },
    progressVersions: { '源7::online': { 1: '0000000000000080|progress' } },
    deletedVersions: { '源9': '0000000000000095|deleted' },
    ...(c % 3 ? {} : { clearVersion: '0000000000000082|clear' }),
  }, events });
}
for (const length of [0, 1, 2, 32, 33, 80]) {
  pushMerge({ events: Array.from({ length }, (_, i) => ({ ...event('upsertWatchState'),
    bangumiItem: subject(7 + i % 3, `同序${i}`), lastWatchEpisodeName: `${i}`,
  })) });
}
const config = `${work}/packages.json`;
fs.writeFileSync(config, JSON.stringify({ configVersion: 2, packages: [] }));
fs.writeFileSync(`${dir}/cases.json`, JSON.stringify(cases));
const sdk = '.htyf/tools/dart-3.13.7/dart-sdk/bin/dart';
const result = spawnSync(sdk, [`--packages=${config}`, `${dir}/probe.dart`, `${dir}/cases.json`], {
  encoding: 'utf8', env: { ...process.env, TZ: 'Asia/Shanghai' }, maxBuffer: 25e6,
});
if (result.status !== 0) throw Error(result.stderr);
const results = JSON.parse(result.stdout);
fs.writeFileSync(`${dir}/results.json`, JSON.stringify(results, null, 2) + '\n');
const copies = [...parts.map(p => p.match(/'(.+)'/)[1]), 'item.dart', 'probe.dart'];
fs.writeFileSync(`${dir}/provenance.json`, JSON.stringify({
  generatedAt: new Date().toISOString(), cases: cases.length,
  sdk: spawnSync(sdk, ['--version'], { encoding: 'utf8' }).stdout.trim(),
  sourceFiles: Object.fromEntries(originals.map(p => [p, sha(fs.readFileSync(p))])),
  itemConstructorAdapterSource: 'test-support/source-hive-collect/adapters.dart',
  copies: Object.fromEntries(copies.map(p => [p, sha(fs.readFileSync(`${dir}/${p}`))])),
  scope: 'Complete Source history JSON/JSONL codec, event/version factories, snapshot/state/direct and bounded-stream merger, actual History/Progress/Tag classes. Imports/Hive annotations removed; BangumiItem data constructor is an explicit adapter. generatedAt replaced with 0 only in output normalization. Not Flutter UI, filesystem, Hive backend or WebDAV service execution.',
}, null, 2) + '\n');
console.log(JSON.stringify({ cases: cases.length, successful: results.filter(r => r.ok).length }));
