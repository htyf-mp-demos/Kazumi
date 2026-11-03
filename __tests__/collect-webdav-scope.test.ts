import { historyFiles } from '../test-support/history-file-system';
import {
  sourceHistoryJournal,
  sourceHistoryKeys,
} from '@/services/source-history-journal';
jest.mock(
  '@dr.pogodin/react-native-fs',
  () => require('../test-support/history-file-system').historyNativeFs,
);
import { initWebdav, syncWebdav } from '@/services/webdav';
import { runCollectSyncStep } from '@/services/source-collect-actions';
import { storage } from '@/services/storage';
import { useCollectStore } from '@/stores/collect-store';
import { useHistoryStore } from '@/stores/history-store';
import { useSettingsStore } from '@/stores/settings-store';
import { parseBangumiItem } from '@/types/bangumi';
import {
  decodeSourceCollectFile,
  decodeSourceCollectChangesFile,
} from '@/utils/source-collect-file';
import references from '../test-support/source-hive-collect/results.json';
import { toByteArray } from 'base64-js';
import { davXml } from '../test-support/source-webdav-fixture';
const bangumi = parseBangumiItem({ id: 2, name: 'local' });
const own = {
  version: 1,
  device: 'htyf-own',
  collections: [],
  collectionChanges: {},
  history: [],
  historyChanges: { 'preserve-own-history': 42 },
  shields: ['previous-own-shield'],
  shieldChanges: {},
  shieldUpdatedAt: 200,
};
const xml =
  '<d:multistatus xmlns:d="DAV:"><d:response><d:href>/root/kazumi-htyf-v1/htyf-own.json</d:href></d:response></d:multistatus>';
const collectibleBytes = toByteArray(references[1].encoded!);
const changesBytes = toByteArray(
  references.find((r: any) => r.values?.[0]?.value?.kind === 'change')!
    .encoded!,
);
let puts: any[],
  binaryPuts: { path: string; bytes: Uint8Array }[],
  serial = 0;
const response = (
  status = 200,
  text = '',
  bytes: Uint8Array = new Uint8Array(),
) =>
  ({
    status,
    ok: status < 400,
    text: async () => text,
    arrayBuffer: async () => new Uint8Array(bytes).buffer,
    json: async () => own,
  }) as Response;
function server() {
  return jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async (url, init) => {
      const path = new URL(String(url)).pathname,
        method = init?.method;
      if (method === 'OPTIONS') return response();
      if (method === 'DELETE' || method === 'MOVE') return response(204);
      if (method === 'MKCOL') return response(201);
      if (method === 'PROPFIND')
        return response(
          207,
          path.includes('/history')
            ? davXml(path)
            : path.includes('danmakuShield')
              ? davXml('/root/kazumiSync/danmakuShield')
              : path.includes('kazumi-htyf')
                ? xml
                : davXml('/root/kazumiSync', [
                    { name: 'collectibles.tmp' },
                    { name: 'collectchanges.tmp' },
                  ]),
        );
      if (method === 'GET')
        return path.endsWith('collectibles.tmp')
          ? response(200, '', collectibleBytes)
          : path.endsWith('collectchanges.tmp')
            ? response(200, '', changesBytes)
            : response();
      if (method === 'PUT') {
        if (init?.body instanceof ArrayBuffer) {
          binaryPuts.push({ path, bytes: new Uint8Array(init.body) });
          return response(201);
        }
        puts.push(JSON.parse(String(init?.body)));
        return response(201);
      }
      throw Error('Unexpected request');
    });
}
beforeEach(async () => {
  await sourceHistoryJournal.settleWrites();
  historyFiles.clear();
  for (const key of [
    ...Object.values(sourceHistoryKeys),
    'kazumi-history-source-migration',
  ])
    storage.remove(key);
  puts = [];
  binaryPuts = [];
  storage.set('kazumi-sync-device', 'htyf-own');
  storage.set(
    'kazumi-shield-changes',
    JSON.stringify({ 'local-shield': { at: 100, deleted: false } }),
  );
  useSettingsStore.getState().reset();
  useSettingsStore.setState({
    settings: {
      ...useSettingsStore.getState().settings,
      webDavEnable: true,
      webDavURL: 'https://collection111-' + serial++ + '.example/root',
      webDavEnableCollect: true,
      webDavEnableHistory: true,
      webDavEnableDanmakuShield: true,
      danmakuShield: ['local-shield'],
    },
  });
  useCollectStore.setState({
    items: [{ bangumi, type: 1, updatedAt: 100 }],
    changes: { '2': 100 },
    sourceChanges: null,
  });
  useHistoryStore.setState({
    items: [],
    changes: { 'local-only-history': 300 },
  });
});
afterEach(() => {
  jest.restoreAllMocks();
  useCollectStore.setState({ items: [], changes: {}, sourceChanges: null });
  useHistoryStore.setState({ items: [], changes: {} });
  useSettingsStore.getState().reset();
  storage.remove('kazumi-sync-device');
  storage.remove('kazumi-shield-changes');
});
test('collection sync reads actual Dart Hive files, merges Source changes and publishes both binaries without touching history/shields', async () => {
  const fetch = server(),
    history = useHistoryStore.getState().changes;
  await syncWebdav({ collectOnly: true });
  expect(useCollectStore.getState().items.map(r => r.bangumi.id)).toEqual([
    1, 2,
  ]);
  expect(useHistoryStore.getState().changes).toEqual(history);
  expect(useSettingsStore.getState().settings.danmakuShield).toEqual([
    'local-shield',
  ]);
  expect(binaryPuts.map(p => p.path.split('/').at(-1))).toEqual([
    'collectibles.tmp.cache',
    'collectchanges.tmp.cache',
  ]);
  expect(
    decodeSourceCollectFile(binaryPuts[0].bytes).map(r => r.bangumi.id),
  ).toEqual([1, 2]);
  expect(
    decodeSourceCollectChangesFile(binaryPuts[1].bytes).map(c => [
      c.bangumiID,
      c.action,
    ]),
  ).toEqual([
    [123, 3],
    [2, 1],
  ]);
  expect(puts).toEqual([]);
  expect(
    fetch.mock.calls.every(([url]) => !String(url).includes('kazumi-htyf')),
  ).toBe(true);
  expect(
    fetch.mock.calls.find(([, init]) => init?.method === 'PUT')![1]!.headers,
  ).toMatchObject({ 'Content-Length': String(binaryPuts[0].bytes.length) });
});
test('post-Bangumi upload publishes current Hive state without a remote read/merge', async () => {
  const fetch = server();
  await syncWebdav({ collectOnly: true, uploadOnly: true });
  expect(useCollectStore.getState().items.map(r => r.bangumi.id)).toEqual([2]);
  expect(
    decodeSourceCollectFile(binaryPuts[0].bytes).map(r => r.bangumi.id),
  ).toEqual([2]);
  expect(
    fetch.mock.calls.some(
      ([, init]) => init?.method === 'GET' || init?.method === 'PROPFIND',
    ),
  ).toBe(false);
  expect(puts).toEqual([]);
});
test('every collection request queues a separate pass, including identical calls during upload', async () => {
  const fetch = server(),
    base = fetch.getMockImplementation()!;
  let release!: () => void, observed!: () => void;
  const gate = new Promise<void>(r => (release = r)),
    sent = new Promise<void>(r => (observed = r));
  let firstUpload = true;
  fetch.mockImplementation(async (url, init) => {
    if (init?.method === 'PUT' && firstUpload) {
      firstUpload = false;
      observed();
      await gate;
    }
    return base(url, init);
  });
  const first = syncWebdav({ collectOnly: true }),
    again = syncWebdav({ collectOnly: true }),
    upload = syncWebdav({ collectOnly: true, uploadOnly: true });
  expect(again).not.toBe(first);
  await sent;
  const calls = fetch.mock.calls.length;
  await Promise.resolve();
  expect(fetch).toHaveBeenCalledTimes(calls);
  release();
  await Promise.all([first, again, upload]);
  expect(binaryPuts).toHaveLength(6);
});
test('invalid Hive backup rejects before restoring or publishing, keeping local records and change history', async () => {
  const fetch = server(),
    base = fetch.getMockImplementation()!,
    before = useCollectStore.getState();
  fetch.mockImplementation(async (url, init) =>
    init?.method === 'GET' && String(url).endsWith('collectibles.tmp')
      ? response(200, '', Uint8Array.from([1, 2, 3]))
      : base(url, init),
  );
  await expect(syncWebdav({ collectOnly: true })).rejects.toThrow();
  expect(useCollectStore.getState().items).toBe(before.items);
  expect(useCollectStore.getState().sourceChanges).toBeNull();
  expect(binaryPuts).toEqual([]);
});
test('failed publish retains the Source merge locally and cleans the temporary remote file', async () => {
  const fetch = server(),
    base = fetch.getMockImplementation()!;
  fetch.mockImplementation(async (url, init) =>
    init?.method === 'PUT' ? response(500) : base(url, init),
  );
  await expect(syncWebdav({ collectOnly: true })).rejects.toThrow('500');
  expect(useCollectStore.getState().items.map(r => r.bangumi.id)).toEqual([
    1, 2,
  ]);
  expect(useCollectStore.getState().sourceChanges).toHaveLength(2);
  expect(
    fetch.mock.calls
      .filter(([, init]) => init?.method === 'DELETE')
      .map(([url]) => new URL(String(url)).pathname),
  ).toEqual([
    '/root/kazumiSync/collectibles.tmp.cache',
    '/root/kazumiSync/collectibles.tmp.cache',
  ]);
});
test('edits made while downloads are in flight are included in the later Source merge', async () => {
  const fetch = server(),
    base = fetch.getMockImplementation()!;
  let release!: () => void, observed!: () => void;
  const gate = new Promise<void>(r => (release = r)),
    sent = new Promise<void>(r => (observed = r));
  fetch.mockImplementation(async (url, init) => {
    if (init?.method === 'GET') {
      observed();
      await gate;
    }
    return base(url, init);
  });
  const sync = syncWebdav({ collectOnly: true });
  await sent;
  useCollectStore.getState().setCollectType({ ...bangumi, id: 3 }, 4);
  release();
  await sync;
  expect(useCollectStore.getState().items.map(r => r.bangumi.id)).toEqual([
    1, 2, 3,
  ]);
  expect(
    decodeSourceCollectFile(binaryPuts[0].bytes).map(r => r.bangumi.id),
  ).toEqual([1, 2, 3]);
});
test('manual history scope preserves saved collection/shield domains, including shield timestamp', async () => {
  server();
  useSettingsStore.getState().set('webDavEnableHistory', false);
  const collections = useCollectStore.getState().items;
  await syncWebdav({ scope: 'history' });
  expect(useCollectStore.getState().items).toEqual(collections);
  expect(useSettingsStore.getState().settings.webDavEnableHistory).toBe(false);
  expect(puts[0]).toMatchObject({ schemaVersion: 1, histories: [] });
  expect(puts[0].collections).toBeUndefined();
  expect(puts[0].shields).toBeUndefined();
  expect(useSettingsStore.getState().settings.danmakuShield).toEqual([
    'local-shield',
  ]);
});
test('shield-only scope preserves collection/history and does not run when shield flag is disabled', async () => {
  const fetch = server(),
    collections = useCollectStore.getState().items,
    history = useHistoryStore.getState().changes;
  await syncWebdav({ scope: 'shield' });
  expect(useCollectStore.getState().items).toEqual(collections);
  expect(useHistoryStore.getState().changes).toEqual(history);
  expect(puts[0]).toMatchObject({
    version: 1,
    entries: [{ rule: 'local-shield', updatedAt: 100, deleted: false }],
  });
  expect(useSettingsStore.getState().settings.danmakuShield).toEqual([
    'local-shield',
  ]);
  expect(
    fetch.mock.calls.some(([url]) => String(url).includes('kazumi-htyf')),
  ).toBe(false);
  const calls = fetch.mock.calls.length;
  useSettingsStore.getState().set('webDavEnableDanmakuShield', false);
  await syncWebdav({ scope: 'shield' });
  expect(fetch).toHaveBeenCalledTimes(calls);
});

test('ordinary collection dialog requires Source initialization and pings before each sync/upload step', async () => {
  const fetch = server();
  await expect(runCollectSyncStep('webDav', () => {})).rejects.toThrow(
    'WebDAV 未连接，请检查配置',
  );
  expect(fetch).not.toHaveBeenCalled();
  await initWebdav();
  fetch.mockClear();
  await runCollectSyncStep('webDav', () => {});
  expect(fetch.mock.calls[0][1]?.method).toBe('OPTIONS');
  expect(new URL(String(fetch.mock.calls[0][0])).pathname).toBe('/root/');
  const before = binaryPuts.length,
    base = fetch.getMockImplementation()!;
  fetch.mockImplementation(async (url, init) =>
    init?.method === 'OPTIONS' && new URL(String(url)).pathname === '/root/'
      ? response(503)
      : base(url, init),
  );
  await expect(runCollectSyncStep('upload', () => {})).rejects.toThrow(
    'WebDAV 连接失败，请检查网络或配置',
  );
  expect(binaryPuts).toHaveLength(before);
  fetch.mockImplementation(base);
  await runCollectSyncStep('upload', () => {});
  expect(binaryPuts).toHaveLength(before + 2);
});

test('a failed download waits for the other in-flight download before releasing the shared queue', async () => {
  const fetch = server(),
    base = fetch.getMockImplementation()!;
  let release!: () => void, observed!: () => void;
  const gate = new Promise<void>(r => (release = r)),
    sent = new Promise<void>(r => (observed = r));
  fetch.mockImplementation(async (url, init) => {
    if (init?.method === 'GET' && String(url).endsWith('collectibles.tmp'))
      return response(500);
    if (init?.method === 'GET' && String(url).endsWith('collectchanges.tmp')) {
      observed();
      await gate;
    }
    return base(url, init);
  });
  let settled = false;
  const result = syncWebdav({ collectOnly: true }).then(
    () => {
      settled = true;
      return null;
    },
    e => {
      settled = true;
      return e;
    },
  );
  await sent;
  await new Promise(resolve => setTimeout(resolve, 0));
  try {
    expect(settled).toBe(false);
  } finally {
    release();
    await result;
  }
  expect(binaryPuts).toEqual([]);
});
