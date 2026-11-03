const { Buffer } = require('node:buffer');
import { toByteArray } from 'base64-js';
import { storage } from '@/services/storage';
import { useSettingsStore } from '@/stores/settings-store';
import { useHistoryStore } from '@/stores/history-store';
import { useCollectStore } from '@/stores/collect-store';
import { parseBangumiItem } from '@/types/bangumi';
import { syncSourceWebdavHistory, syncWebdav } from '@/services/webdav';
import {
  sourceHistoryJournal,
  sourceHistoryKeys,
  sourceHistoryRoot,
} from '@/services/source-history-journal';
import {
  decodeSourceHistoryEvents,
  decodeSourceHistorySnapshot,
} from '@/utils/source-history-sync';
import {
  historyFiles,
  historyFileText,
  historyNativeFs,
} from '../test-support/history-file-system';
import { davXml } from '../test-support/source-webdav-fixture';
import sourceHistoryRefs from '../test-support/source-history-sync/results.json';
import sourceHistoryCases from '../test-support/source-history-sync/cases.json';
import hiveRefs from '../test-support/source-history-hive/results.json';
jest.mock(
  '@dr.pogodin/react-native-fs',
  () => require('../test-support/history-file-system').historyNativeFs,
);
const remote = new Map<string, Uint8Array>();
let requests: {
  path: string;
  method: string;
  headers: Record<string, string>;
}[];
let onPut: ((path: string) => Promise<number | void>) | undefined;
let serial = 0;
const bytes = (text: string) => Uint8Array.from(Buffer.from(text));
const response = (status: number, value: Uint8Array = new Uint8Array()) =>
  ({
    status,
    ok: status < 400,
    text: async () => Buffer.from(value).toString('utf8'),
    arrayBuffer: async () => new Uint8Array(value).buffer,
  }) as Response;
const pathOf = (url: string) =>
  decodeURIComponent(new URL(url).pathname).replace(/^\/root/, '');
const subject = parseBangumiItem({ id: 7, name: 'local' });
const putLocal = (progress = 1000, at = 100) =>
  useHistoryStore.getState().upsert({
    bangumi: subject,
    pluginName: '源',
    episodeIndex: 0,
    episodeName: '第1集',
    episodeHref: 'https://example.test/1',
    sourceUrl: 'https://example.test/subject',
    roadIndex: 0,
    progressMs: progress,
    lastWatchTime: at,
  });
const sourceIndex = sourceHistoryCases.findIndex(
  (c: any) => c.kind === 'history',
);
const sourceSnapshot = JSON.stringify(
  (sourceHistoryRefs[sourceIndex] as any).snapshot,
);
function serve() {
  jest.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
    const path = pathOf(String(url)),
      method = init?.method ?? 'GET',
      headers = (init?.headers ?? {}) as Record<string, string>;
    requests.push({ path, method, headers });
    if (method === 'OPTIONS') return response(200);
    if (method === 'MKCOL') return response(201);
    if (method === 'DELETE') {
      const had = remote.delete(path);
      return response(had ? 204 : 404);
    }
    if (method === 'MOVE') {
      const target = pathOf(headers.destination);
      if (headers.overwrite === 'F' && remote.has(target)) return response(412);
      const value = remote.get(path);
      if (!value) return response(404);
      remote.set(target, value);
      remote.delete(path);
      return response(201);
    }
    if (method === 'PROPFIND') {
      const prefix = path.replace(/\/?$/, '/');
      const rows = [...remote.keys()]
        .filter(
          p => p.startsWith(prefix) && !p.slice(prefix.length).includes('/'),
        )
        .map(p => ({
          name: p.slice(prefix.length),
          extra: `<d:getcontentlength>${remote.get(p)!.length}</d:getcontentlength>`,
        }));
      return response(207, bytes(davXml('/root' + prefix, rows)));
    }
    if (method === 'GET')
      return remote.has(path) ? response(200, remote.get(path)) : response(404);
    if (method === 'PUT') {
      const status = await onPut?.(path);
      if (status) return response(status);
      remote.set(
        path,
        typeof init?.body === 'string'
          ? bytes(init.body)
          : new Uint8Array(init?.body as ArrayBuffer),
      );
      return response(201);
    }
    throw Error('Unexpected DAV request:' + method + ':' + path);
  });
}
beforeEach(async () => {
  await sourceHistoryJournal.settleWrites();
  historyFiles.clear();
  remote.clear();
  requests = [];
  onPut = undefined;
  for (const key of [
    ...Object.values(sourceHistoryKeys),
    'kazumi-history-source-migration',
  ])
    storage.remove(key);
  useHistoryStore.setState({ items: [], changes: {} });
  useCollectStore.setState({ items: [], changes: {}, sourceChanges: null });
  useSettingsStore.getState().reset();
  useSettingsStore.setState({
    settings: {
      ...useSettingsStore.getState().settings,
      webDavEnable: true,
      webDavEnableHistory: true,
      webDavURL: `https://history113-${serial++}.example/root`,
      danmakuShield: ['preserve'],
    },
  });
  serve();
});
afterEach(async () => {
  await sourceHistoryJournal.settleWrites();
  jest.restoreAllMocks();
  useSettingsStore.getState().reset();
});
test('first checkpoint uses Source paths/schema, coalesces history calls, and retires only published pending logs', async () => {
  putLocal();
  const first = syncWebdav({ scope: 'history' });
  expect(syncSourceWebdavHistory()).toBe(first);
  await first;
  const snapshot = decodeSourceHistorySnapshot(
    Buffer.from(remote.get('/kazumiSync/history/snapshot.json')!).toString(),
  );
  expect(snapshot.histories[0].lastWatchEpisode).toBe(1n);
  expect(snapshot.histories[0].progresses.get(1n)?.progressMs).toBe(1000n);
  expect(snapshot.itemVersions.has('源7::online')).toBe(true);
  expect(storage.getString(sourceHistoryKeys.initialized)).toBe('true');
  expect(
    [...historyFiles.keys()].some(p => p.includes('history.local.pending.')),
  ).toBe(false);
  expect(requests.some(r => r.path.includes('kazumi-htyf-v1'))).toBe(false);
});
test('later playback uploads only the device JSONL with progress and watch-state, retaining rewinds', async () => {
  putLocal(5000);
  await syncSourceWebdavHistory();
  requests = [];
  putLocal(400, 200);
  await syncSourceWebdavHistory();
  const own = `/kazumiSync/history/changes/${storage.getString(sourceHistoryKeys.device)}.jsonl`;
  const events = decodeSourceHistoryEvents(
    Buffer.from(remote.get(own)!).toString(),
  );
  expect(events.map(e => e.op)).toEqual(['upsertProgress', 'upsertWatchState']);
  expect(events[0].progressMs).toBe(400n);
  expect(requests.filter(r => r.method === 'PUT').map(r => r.path)).toEqual([
    own + '.cache',
  ]);
  expect(useHistoryStore.getState().items[0].progressMs).toBe(400);
});
test('bad remote files are atomic and quarantined with overwrite F while other devices still merge', async () => {
  remote.set('/kazumiSync/history/snapshot.json', bytes(sourceSnapshot));
  remote.set(
    '/kazumiSync/history/changes/bad.jsonl',
    bytes(
      JSON.stringify({
        eventId: 'bad:1',
        deviceId: 'bad',
        seq: 1,
        op: 'clearAll',
        updatedAt: 150,
      }) + '\n{broken',
    ),
  );
  remote.set(
    '/kazumiSync/history/changes/good.jsonl',
    bytes(
      JSON.stringify({
        eventId: 'good:1',
        deviceId: 'good',
        seq: 1,
        op: 'upsertWatchState',
        updatedAt: 160,
        bangumiItem: { id: 8, type: 2 },
        adapterName: '源',
        episode: 3,
      }) + '\n',
    ),
  );
  remote.set('/kazumiSync/history/changes/zero.jsonl', new Uint8Array());
  await syncSourceWebdavHistory();
  expect(
    useHistoryStore
      .getState()
      .items.map(i => i.bangumi.id)
      .sort(),
  ).toEqual([7, 8]);
  expect(
    requests.find(r => r.method === 'MOVE' && r.path.endsWith('bad.jsonl'))
      ?.headers.overwrite,
  ).toBe('F');
  expect([...remote.keys()].some(p => /bad.jsonl.invalid.\d+$/.test(p))).toBe(
    true,
  );
  expect(
    requests.some(r => r.method === 'GET' && r.path.endsWith('zero.jsonl')),
  ).toBe(false);
});
test('invalid snapshot repairs by checkpoint; failure retains merged local state and pending logs for retry', async () => {
  remote.set('/kazumiSync/history/snapshot.json', bytes('{broken'));
  storage.set(sourceHistoryKeys.initialized, 'true');
  putLocal();
  let fail = true;
  onPut = async () => {
    if (fail) {
      fail = false;
      return 503;
    }
  };
  await expect(syncSourceWebdavHistory()).rejects.toThrow('503');
  expect(useHistoryStore.getState().items).toHaveLength(1);
  expect(
    [...historyFiles.keys()].some(p => p.includes('history.local.pending.')),
  ).toBe(true);
  await syncSourceWebdavHistory();
  expect(
    decodeSourceHistorySnapshot(
      Buffer.from(remote.get('/kazumiSync/history/snapshot.json')!).toString(),
    ).histories,
  ).toHaveLength(1);
  expect(
    [...historyFiles.keys()].some(p => p.includes('history.local.pending.')),
  ).toBe(false);
});
test('an edit during snapshot publication survives retirement and is uploaded by the next pass', async () => {
  putLocal();
  let edit = true;
  onPut = async path => {
    if (edit && path.includes('snapshot.json')) {
      edit = false;
      putLocal(2222, 200);
      await sourceHistoryJournal.settleWrites();
    }
  };
  await syncSourceWebdavHistory();
  expect(useHistoryStore.getState().items[0].progressMs).toBe(2222);
  expect(
    decodeSourceHistoryEvents(historyFileText(sourceHistoryJournal.active))[0]
      .progressMs,
  ).toBe(2222n);
  await syncSourceWebdavHistory();
  const own = `/kazumiSync/history/changes/${storage.getString(sourceHistoryKeys.device)}.jsonl`;
  expect(
    decodeSourceHistoryEvents(Buffer.from(remote.get(own)!).toString())[0]
      .progressMs,
  ).toBe(2222n);
});
test('imports actual Source Dart legacy Hive and rebuilds a snapshot, retaining newer local entries', async () => {
  remote.set('/kazumiSync/histories.tmp', toByteArray(hiveRefs[0].encoded!));
  await syncSourceWebdavHistory();
  expect(useHistoryStore.getState().items[0]).toMatchObject({
    pluginName: '原版源',
    episodeIndex: 1,
    progressMs: 1234,
    sourceHistoryImported: true,
  });
  expect(remote.has('/kazumiSync/history/snapshot.json')).toBe(true);
});
test('legacy import keeps an already newer local record rather than replacing its progress', async () => {
  remote.set('/kazumiSync/histories.tmp', toByteArray(hiveRefs[0].encoded!));
  useHistoryStore.getState().upsert({
    bangumi: subject,
    pluginName: '原版源',
    episodeIndex: 1,
    episodeName: 'new',
    episodeHref: 'https://example.test/new',
    roadIndex: 2,
    progressMs: 9999,
    lastWatchTime: 200,
  });
  await syncSourceWebdavHistory();
  expect(useHistoryStore.getState().items[0]).toMatchObject({
    lastWatchTime: 200,
    progressMs: 9999,
    roadIndex: 2,
  });
});
test('aggregate sync reads Source history and shield files separately without reintroducing the old JSON snapshot', async () => {
  const device = 'a'.repeat(32);
  useSettingsStore.getState().set('webDavEnableDanmakuShield', true);
  useSettingsStore
    .getState()
    .set('danmakuShieldSyncDeviceId', '0'.repeat(31) + '1');
  remote.set('/kazumiSync/history/snapshot.json', bytes(sourceSnapshot));
  remote.set(
    `/kazumiSync/danmakuShield/${device}.json`,
    bytes(
      JSON.stringify({
        version: 1,
        entries: [
          { rule: 'remote', updatedAt: 20, deviceId: device, deleted: false },
        ],
      }),
    ),
  );
  await syncWebdav();
  expect(useHistoryStore.getState().items[0].progresses?.[0]).toBe(5000);
  expect(useSettingsStore.getState().settings.danmakuShield).toContain(
    'remote',
  );
  expect(useSettingsStore.getState().settings.danmakuShield).toContain(
    'preserve',
  );
  const puts = requests.filter(r => r.method === 'PUT');
  expect(puts.some(r => r.path.includes('/history/snapshot.json.'))).toBe(true);
  expect(puts.some(r => r.path.includes('/danmakuShield/'))).toBe(true);
  expect(requests.every(r => !r.path.includes('kazumi-htyf-v1'))).toBe(true);
});
test('known older HTYF deletion clocks migrate once and prevent a remote stale history from returning', async () => {
  useHistoryStore.setState({ items: [], changes: { '源:7::online': 200 } });
  remote.set('/kazumiSync/history/snapshot.json', bytes(sourceSnapshot));
  await syncSourceWebdavHistory();
  expect(useHistoryStore.getState().items).toEqual([]);
  const snapshot = decodeSourceHistorySnapshot(
    Buffer.from(remote.get('/kazumiSync/history/snapshot.json')!).toString(),
  );
  expect(snapshot.deletedVersions.has('源7::online')).toBe(true);
  const sequence = storage.getString(sourceHistoryKeys.sequence);
  await syncSourceWebdavHistory();
  expect(storage.getString(sourceHistoryKeys.sequence)).toBe(sequence);
});
test('corrupt legacy Hive is quarantined without blocking current local history', async () => {
  const invalid = toByteArray(hiveRefs[0].encoded!);
  invalid[invalid.length - 1] ^= 1;
  remote.set('/kazumiSync/histories.tmp', invalid);
  putLocal();
  await syncSourceWebdavHistory();
  expect(useHistoryStore.getState().items).toHaveLength(1);
  expect(
    [...remote.keys()].some(p => /histories.invalid.\d+.tmp$/.test(p)),
  ).toBe(true);
});
test('manual history ignores the automatic-content flag, preserves other domains and cleans only stale owned runs', async () => {
  useSettingsStore.getState().set('webDavEnableHistory', false);
  useCollectStore.setState({
    items: [{ bangumi: subject, type: 1, updatedAt: 10 }],
    changes: { '7': 10 },
  });
  await historyNativeFs.mkdir(sourceHistoryRoot);
  for (const [name, at] of [
    ['history-sync-run-old', Date.now() - 24 * 3600 * 1000 - 1],
    ['history-sync-run-recent', Date.now()],
    ['other-cache', 0],
  ] as const) {
    const path = sourceHistoryRoot + '/' + name;
    await historyNativeFs.mkdir(path);
    historyFiles.get(path)!.modified = at;
  }
  await syncWebdav({ scope: 'history' });
  expect(useSettingsStore.getState().settings.webDavEnableHistory).toBe(false);
  expect(useSettingsStore.getState().settings.danmakuShield).toEqual([
    'preserve',
  ]);
  expect(useCollectStore.getState().items).toHaveLength(1);
  expect(historyFiles.has(sourceHistoryRoot + '/history-sync-run-old')).toBe(
    false,
  );
  expect(historyFiles.has(sourceHistoryRoot + '/history-sync-run-recent')).toBe(
    true,
  );
  expect(historyFiles.has(sourceHistoryRoot + '/other-cache')).toBe(true);
});
