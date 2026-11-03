import { syncSourceWebdavShield } from '@/services/webdav';
import { setSourceShieldRule } from '@/services/source-shield-repository';
import { useSettingsStore } from '@/stores/settings-store';
import { useCollectStore } from '@/stores/collect-store';
import { useHistoryStore } from '@/stores/history-store';
import { storage } from '@/services/storage';
import { decodeSourceShield, sourceShieldRules } from '@/utils/source-shield';
import { davXml } from '../test-support/source-webdav-fixture';
const own = '00000000000000000000000000000001',
  remote = '00000000000000000000000000000002',
  dir = '/kazumiSync/danmakuShield';
const document = (
  rule: string,
  updatedAt = 10,
  deleted = false,
  deviceId = remote,
) =>
  JSON.stringify({
    version: 1,
    entries: [{ rule, updatedAt, deviceId, deleted }],
  });
const response = (status: number, text = '') =>
  ({
    status,
    ok: status >= 200 && status < 300,
    text: async () => text,
  }) as Response;
let files: Map<string, string>,
  calls: { path: string; method: string; body?: string; headers: any }[];
let handler: (path: string, init?: RequestInit) => Promise<Response>;
function server() {
  const base = async (path: string, init?: RequestInit): Promise<Response> => {
    const method = init?.method ?? 'GET';
    if (method === 'OPTIONS') return response(200);
    if (method === 'MKCOL') return response(405);
    if (method === 'PROPFIND')
      return response(
        207,
        davXml(
          '/dav' + dir,
          [...files.keys()]
            .filter(p => p.startsWith(dir + '/'))
            .map(p => ({ name: p.slice(dir.length + 1) }))
            .concat([
              { name: 'A'.repeat(32) + '.json' },
              { name: 'f'.repeat(32) + '.json', isDir: true } as any,
            ]),
        ),
      );
    if (method === 'GET')
      return response(files.has(path) ? 200 : 404, files.get(path));
    if (method === 'DELETE') {
      files.delete(path);
      return response(204);
    }
    if (method === 'PUT') {
      files.set(path, String(init?.body));
      return response(201);
    }
    if (method === 'MOVE') {
      const destination = new URL(
        (init?.headers as any).destination,
      ).pathname.replace(/^\/dav/, '');
      files.set(destination, files.get(path)!);
      files.delete(path);
      return response(201);
    }
    throw Error('Unexpected method ' + method);
  };
  handler = base;
  const fetch = jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async (url, init) => {
      const path = new URL(String(url)).pathname.replace(/^\/dav/, '');
      calls.push({
        path,
        method: init?.method ?? 'GET',
        body: init?.body as string | undefined,
        headers: init?.headers,
      });
      return handler(path, init);
    });
  return { fetch, base };
}
beforeEach(() => {
  files = new Map([
    [dir + '/' + remote + '.json', document('remote')],
    [dir + '/notes.txt', 'ignored'],
    [dir + '/' + remote + '.json.cache', 'ignored'],
  ]);
  calls = [];
  useSettingsStore.getState().reset();
  useSettingsStore.setState({
    settings: {
      ...useSettingsStore.getState().settings,
      webDavURL: 'https://shield108.example/dav/',
      webDavEnable: true,
      webDavEnableDanmakuShield: true,
      webDavEnableCollect: true,
      webDavEnableHistory: true,
      danmakuShieldSyncDeviceId: own,
      danmakuShield: ['local'],
    },
  });
  storage.remove('kazumi-shield-changes');
});
afterEach(() => {
  jest.restoreAllMocks();
  useSettingsStore.getState().reset();
  storage.remove('kazumi-shield-changes');
});
test('Source per-device path/OPTIONS/PROPFIND/DELETE-cache/PUT/MOVE sequence merges local before publishing and leaves other domains untouched', async () => {
  server();
  const collect = useCollectStore.getState(),
    history = useHistoryStore.getState();
  await syncSourceWebdavShield();
  expect(useSettingsStore.getState().settings.danmakuShield).toEqual([
    'local',
    'remote',
  ]);
  expect(useCollectStore.getState()).toBe(collect);
  expect(useHistoryStore.getState()).toBe(history);
  const upload = files.get(dir + '/' + own + '.json')!;
  expect(sourceShieldRules(decodeSourceShield(upload))).toEqual([
    'local',
    'remote',
  ]);
  expect(files.has(dir + '/' + own + '.json.cache')).toBe(false);
  expect(calls.some(c => c.path.includes('kazumi-htyf'))).toBe(false);
  expect(calls.filter(c => c.method === 'GET').map(c => c.path)).toEqual([
    dir + '/' + remote + '.json',
  ]);
  const publish = calls.findIndex(
    c => c.method === 'DELETE' && c.path === dir + '/' + own + '.json.cache',
  );
  expect(calls.slice(publish).map(c => [c.method, c.path])).toEqual([
    ['DELETE', dir + '/' + own + '.json.cache'],
    ['OPTIONS', dir + '/' + own + '.json.cache'],
    ['MKCOL', dir + '/'],
    ['PUT', dir + '/' + own + '.json.cache'],
    ['DELETE', dir + '/' + own + '.json'],
    ['MOVE', dir + '/' + own + '.json.cache'],
  ]);
  expect(calls.find(c => c.method === 'MOVE')!.headers).toMatchObject({
    destination: 'https://shield108.example/dav' + dir + '/' + own + '.json',
    overwrite: 'T',
  });
  expect(calls.find(c => c.method === 'PROPFIND')!.headers).toMatchObject({
    Depth: '1',
    'Content-Type': 'application/xml;charset=UTF-8',
  });
  expect(
    Number(calls.find(c => c.method === 'PUT')!.headers['Content-Length']),
  ).toBe(new (require('node:util').TextEncoder)().encode(upload).length);
});
test('malformed qualifying remote document aborts before local merge and upload; ignored files do not get decoded', async () => {
  server();
  files.set(dir + '/' + remote + '.json', 'broken');
  const before = useSettingsStore.getState().settings;
  await expect(syncSourceWebdavShield()).rejects.toThrow();
  expect(useSettingsStore.getState().settings.danmakuShield).toEqual(
    before.danmakuShield,
  );
  expect(useSettingsStore.getState().settings.danmakuShieldSyncState).toBe(
    before.danmakuShieldSyncState,
  );
  expect(calls.some(c => ['PUT', 'MOVE', 'DELETE'].includes(c.method))).toBe(
    false,
  );
});
test('upload failure retains merged local metadata/rules and removes partial cache; a later retry publishes it', async () => {
  const { base } = server();
  handler = async (path, init) => {
    if (init?.method === 'PUT') {
      files.set(path, 'partial');
      return response(503);
    }
    return base(path, init);
  };
  await expect(syncSourceWebdavShield()).rejects.toThrow('HTTP 503');
  expect(useSettingsStore.getState().settings.danmakuShield).toContain(
    'remote',
  );
  expect(
    decodeSourceShield(
      useSettingsStore.getState().settings.danmakuShieldSyncState,
    ).has('remote'),
  ).toBe(true);
  expect(files.has(dir + '/' + own + '.json.cache')).toBe(false);
  handler = base;
  await syncSourceWebdavShield();
  expect(
    decodeSourceShield(files.get(dir + '/' + own + '.json')!).has('remote'),
  ).toBe(true);
});
test('every request queues; an edit during upload appears in the second upload instead of being coalesced away', async () => {
  const { base } = server();
  let release!: () => void;
  const gate = new Promise<void>(done => (release = done));
  let writes = 0;
  handler = async (path, init) => {
    if (init?.method === 'PUT' && writes++ === 0) await gate;
    return base(path, init);
  };
  const first = syncSourceWebdavShield();
  for (let i = 0; i < 100 && !calls.some(c => c.method === 'PUT'); i++)
    await Promise.resolve();
  expect(calls.some(c => c.method === 'PUT')).toBe(true);
  await setSourceShieldRule('late-edit', false);
  const second = syncSourceWebdavShield();
  expect(second).not.toBe(first);
  for (let i = 0; i < 20; i++) await Promise.resolve();
  expect(calls.filter(c => c.method === 'PROPFIND')).toHaveLength(1);
  release();
  await Promise.all([first, second]);
  expect(calls.filter(c => c.method === 'PUT')).toHaveLength(2);
  expect(
    decodeSourceShield(files.get(dir + '/' + own + '.json')!).has('late-edit'),
  ).toBe(true);
});
test('disabling the shield while remote downloads are in flight skips merge/publication', async () => {
  const { base } = server();
  handler = async (path, init) => {
    if (init?.method === 'GET')
      useSettingsStore.getState().set('webDavEnableDanmakuShield', false);
    return base(path, init);
  };
  await syncSourceWebdavShield();
  expect(useSettingsStore.getState().settings.danmakuShield).toEqual(['local']);
  expect(calls.some(c => c.method === 'PUT')).toBe(false);
  calls = [];
  await syncSourceWebdavShield();
  expect(calls).toHaveLength(0);
});
