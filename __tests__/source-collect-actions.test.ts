import {
  changeSourceCollect,
  collectSyncPlan,
  runCollectSyncStep,
} from '@/services/source-collect-actions';
import {
  parseSourceRemoteCollect,
  planSourceCollectSync,
  syncSourceCollectibles,
  writeSourceCollectStatus,
} from '@/services/source-collect-sync';
import { useCollectStore } from '@/stores/collect-store';
import { useSettingsStore } from '@/stores/settings-store';
import { parseBangumiItem, type CollectedBangumi } from '@/types/bangumi';
import { AppState } from 'react-native';
import { startAutomaticServices } from '@/services/automatic-services';
jest.mock('@/components/DialogHost', () => ({ dialogs: { alert: jest.fn() } }));
const item = parseBangumiItem({
  id: 42,
  name: '本地',
  images: { large: 'local' },
});
const row = (
  id: number,
  type: CollectedBangumi['type'],
  updatedAt = 10,
): CollectedBangumi => ({ bangumi: { ...item, id }, type, updatedAt });
const remote = (id: number, type = 3, date = '2026-01-01T00:00:00Z') => ({
  subject_id: id,
  subject: {
    id,
    name: `remote-${id}`,
    short_summary: '简介',
    score: 8.3,
    images: { large: 'remote' },
  },
  type,
  updated_at: date,
  rate: 9,
  comment: 'do not upload',
  ep_status: 12,
});
const response = (value: unknown, status = 200) =>
  ({ ok: status < 400, status, json: async () => value }) as Response;
function configure(token = 'collect-test') {
  useSettingsStore.setState({
    settings: {
      ...useSettingsStore.getState().settings,
      bangumiAccessToken: token,
      bangumiSyncEnable: true,
      bangumiImmediateSyncToastEnable: true,
    },
  });
}
async function complete<T>(promise: Promise<T>) {
  const outcome = promise.then(
    value => ({ value }),
    error => ({ error }),
  );
  await jest.runAllTimersAsync();
  const result = await outcome;
  if ('error' in result) throw result.error;
  return result.value;
}
beforeEach(() => {
  jest.useFakeTimers();
  useSettingsStore.getState().reset();
  useCollectStore.setState({ items: [row(42, 1)], changes: {} });
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
  useSettingsStore.getState().reset();
  useCollectStore.setState({ items: [], changes: {} });
});
test('local-only status changes and uncollect never contact an account or ask for a fabricated confirmation', async () => {
  const fetch = jest.spyOn(globalThis, 'fetch'),
    host = { toast: jest.fn(), chooseDelete: jest.fn() };
  await changeSourceCollect(item, 4, host);
  expect(useCollectStore.getState().getCollectType(42)).toBe(4);
  await changeSourceCollect(item, 0, host);
  expect(useCollectStore.getState().items).toEqual([]);
  expect(fetch).not.toHaveBeenCalled();
  expect(host.chooseDelete).not.toHaveBeenCalled();
});
test('status POST finishes before local commit and contains only Source type, preserving evaluation/progress remotely', async () => {
  configure('single-status-order');
  let release!: () => void;
  const gate = new Promise<void>(done => (release = done)),
    host = { toast: jest.fn(), chooseDelete: jest.fn() };
  const fetch = jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async (url, init) => {
      if (String(url).endsWith('/v0/me')) return response({ username: 'user' });
      expect(useCollectStore.getState().getCollectType(42)).toBe(1);
      expect(JSON.parse(String(init?.body))).toEqual({ type: 2 });
      await gate;
      return response(null, 204);
    });
  const job = changeSourceCollect(item, 4, host);
  for (let i = 0; i < 10; i++) await Promise.resolve();
  expect(useCollectStore.getState().getCollectType(42)).toBe(1);
  release();
  await complete(job);
  expect(useCollectStore.getState().getCollectType(42)).toBe(4);
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(host.toast.mock.calls.map(x => x[0])).toEqual([
    '正在同步到 Bangumi...',
    '已同步到 Bangumi',
  ]);
});
test('HTTP write failure cancels local mutation; invalid token/user errors retain the original row', async () => {
  configure('failed-status');
  const host = { toast: jest.fn(), chooseDelete: jest.fn() };
  const fetch = jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async url =>
      String(url).endsWith('/v0/me')
        ? response({ username: 'user' })
        : response(null, 503),
    );
  await complete(changeSourceCollect(item, 2, host));
  expect(useCollectStore.getState().getCollectType(42)).toBe(1);
  expect(host.toast).toHaveBeenLastCalledWith(
    '同步到 Bangumi 失败，已取消本次状态修改',
  );
  configure('invalid-user');
  fetch.mockResolvedValue(response({ username: ' ' }));
  await complete(changeSourceCollect(item, 2, host));
  expect(host.toast).toHaveBeenLastCalledWith(
    '同步到 Bangumi 失败，已取消本次状态修改：Bangumi 返回的用户信息格式异常，请稍后重试',
  );
  expect(useCollectStore.getState().getCollectType(42)).toBe(1);
});
test('Bangumi warning supports cancel, local delete before open-web, and remote abandonment before local status', async () => {
  configure('delete-options');
  const host = {
    toast: jest.fn(),
    chooseDelete: jest.fn<Promise<'cancel' | 'openWeb' | 'abandoned'>, []>(),
    openWeb: jest.fn(async () => {
      expect(useCollectStore.getState().getCollectType(42)).toBe(0);
      throw Error('no browser');
    }),
  };
  const fetch = jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async url =>
      String(url).endsWith('/v0/me')
        ? response({ username: 'user' })
        : response(null, 204),
    );
  host.chooseDelete.mockResolvedValueOnce('cancel');
  await changeSourceCollect(item, 0, host);
  expect(useCollectStore.getState().getCollectType(42)).toBe(1);
  expect(fetch).not.toHaveBeenCalled();
  host.chooseDelete.mockResolvedValueOnce('openWeb');
  await changeSourceCollect(item, 0, host);
  expect(host.openWeb).toHaveBeenCalledWith('https://bangumi.tv/subject/42');
  expect(host.toast).toHaveBeenLastCalledWith('无法打开 Bangumi 网页');
  useCollectStore.setState({ items: [row(42, 1)] });
  host.chooseDelete.mockResolvedValueOnce('abandoned');
  await complete(changeSourceCollect(item, 0, host));
  expect(useCollectStore.getState().getCollectType(42)).toBe(5);
  expect(JSON.parse(String(fetch.mock.calls.at(-1)![1]!.body))).toEqual({
    type: 5,
  });
});
test('Source merge considers status differences only, sorts all operation groups by ID, and local wins timestamp ties', () => {
  const a = [
    row(8, 2),
    row(5, 1, 50),
    row(2, 1, 40),
    row(6, 3),
    row(1, 4, 100),
  ];
  const b = [
    row(5, 4, 50),
    row(3, 1),
    row(2, 2, 60),
    {
      ...row(1, 4, 1000),
      bangumi: { ...item, id: 1, name: 'changed metadata' },
    },
  ];
  const plan = planSourceCollectSync(a, b, 'newest');
  expect(
    Object.fromEntries(
      Object.entries(plan).map(([key, v]) => [
        key,
        Array.isArray(v) ? v.map(x => x.bangumi.id) : v,
      ]),
    ),
  ).toEqual({
    localOnly: [6, 8],
    remoteOnly: [3],
    uploads: [5],
    updates: [2],
    total: 5,
  });
  expect(
    planSourceCollectSync(a, b, 'local').uploads.map(x => x.bangumi.id),
  ).toEqual([2, 5]);
  expect(
    planSourceCollectSync(a, b, 'remote').updates.map(x => x.bangumi.id),
  ).toEqual([2, 5]);
});
test('remote DTO reads Source flattened collection fields and ignores review data; malformed rows are skipped', () => {
  const value = parseSourceRemoteCollect(remote(3, 2))!;
  expect(value).toMatchObject({
    type: 4,
    bangumi: {
      id: 3,
      summary: '简介',
      ratingScore: 8.3,
      images: { large: 'remote' },
    },
  });
  expect(value.rating).toBeUndefined();
  expect(value.progress).toBeUndefined();
  for (const value of [
    null,
    [],
    { ...remote(3), updated_at: 'bad' },
    remote(0),
    { ...remote(3), subject: { id: 3, images: { large: 4 } } },
    { ...remote(3), type: 0 },
  ])
    expect(parseSourceRemoteCollect(value)).toBeNull();
});
test('full Source sync performs ordered status-only writes, retains same-state metadata, and logs remote mutations for WebDAV', async () => {
  configure('source-full');
  useSettingsStore.getState().set('bangumiSyncPriority', 'remote');
  const keep = {
    ...row(9, 1, 10),
    bangumi: { ...item, id: 9, name: 'keep local' },
  };
  useCollectStore.setState({
    items: [row(8, 2), row(2, 1), keep],
    changes: { '77': 1 },
  });
  const fetched = [remote(9, 3), remote(3, 1), remote(2, 2)];
  const fetch = jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async (url, init) => {
      if (String(url).endsWith('/v0/me')) return response({ username: 'user' });
      if (init?.method === 'POST') return response(null, 204);
      return response({ data: fetched, total: 3, limit: 50 });
    });
  const progress = jest.fn();
  await complete(syncSourceCollectibles(progress));
  expect(
    fetch.mock.calls
      .filter(x => x[1]?.method === 'POST')
      .map(x => [
        String(x[0]).split('/').at(-1),
        JSON.parse(String(x[1]?.body)),
      ]),
  ).toEqual([['8', { type: 1 }]]);
  expect(
    useCollectStore.getState().items.find(x => x.bangumi.id === 9),
  ).toEqual(keep);
  expect(useCollectStore.getState().getCollectType(2)).toBe(4);
  expect(useCollectStore.getState().getCollectType(3)).toBe(2);
  expect(Object.keys(useCollectStore.getState().changes).sort()).toEqual([
    '2',
    '3',
    '77',
  ]);
  expect(progress.mock.calls.map(x => x[0])).toEqual([
    '开始同步 Bangumi 状态',
    '正在拉取 Bangumi 收藏',
    '正在上传本地新增状态',
    '正在上传本地新增状态',
    '正在补全本地缺失状态',
    '正在补全本地缺失状态',
    'Bangumi优先：正在更新本地冲突状态',
    'Bangumi优先：正在更新本地冲突状态',
    'Bangumi 状态同步完成',
  ]);
});
test('full sync stops on write failure after preserving earlier completed local puts, and queued individual writes recover', async () => {
  configure('partial-full');
  useSettingsStore.getState().set('bangumiSyncPriority', 'local');
  useCollectStore.setState({ items: [row(2, 1)], changes: {} });
  const fetch = jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async (url, init) => {
      if (String(url).endsWith('/v0/me')) return response({ username: 'user' });
      if (init?.method === 'POST') return response(null, 503);
      return response({
        data: [remote(3, 1), remote(2, 2)],
        total: 2,
        limit: 50,
      });
    });
  await expect(complete(syncSourceCollectibles())).rejects.toThrow('条目 2');
  expect(useCollectStore.getState().getCollectType(3)).toBe(2);
  fetch.mockResolvedValue(response(null, 204));
  await expect(complete(writeSourceCollectStatus(2, 5))).resolves.toBe(true);
});
test('collection entry points respect enabled services, empty tokens, account changes and optional immediate toasts', async () => {
  expect(useSettingsStore.getState().settings.bangumiSyncPriority).toBe(
    'local',
  );
  expect(collectSyncPlan()).toEqual({ webDav: false, bangumi: false });
  useSettingsStore.getState().set('webDavEnable', true);
  useSettingsStore.getState().set('webDavEnableCollect', false);
  expect(collectSyncPlan().webDav).toBe(false);
  await expect(runCollectSyncStep('bangumi', jest.fn())).rejects.toThrow(
    '请先开启 Bangumi 同步',
  );
  configure('');
  const host = { toast: jest.fn(), chooseDelete: jest.fn() };
  await complete(changeSourceCollect(item, 2, host));
  expect(host.toast).toHaveBeenLastCalledWith(
    '同步到 Bangumi 失败，已取消本次状态修改：请先连接 Bangumi 账号',
  );
  configure('account-before');
  useSettingsStore.getState().set('bangumiImmediateSyncToastEnable', false);
  host.toast.mockClear();
  jest.spyOn(globalThis, 'fetch').mockImplementation(async () => {
    useSettingsStore.getState().set('bangumiAccessToken', 'account-after');
    return response({ username: 'user' });
  });
  await complete(changeSourceCollect(item, 2, host));
  expect(host.toast.mock.calls).toEqual([
    ['同步到 Bangumi 失败，已取消本次状态修改：账号已改变，同步已取消'],
  ]);
  expect(useCollectStore.getState().getCollectType(42)).toBe(1);
});
test('Source pagination uses server limits and reserved 200ms slots, preserves offset order across concurrent pages and skips malformed entries', async () => {
  configure('source-pages');
  useCollectStore.setState({ items: [], changes: {} });
  const calls: { offset: number; at: number }[] = [];
  jest.spyOn(globalThis, 'fetch').mockImplementation(async url => {
    if (String(url).endsWith('/v0/me')) return response({ username: 'user' });
    const offset = Number(new URL(String(url)).searchParams.get('offset'));
    calls.push({ offset, at: Date.now() });
    if (offset)
      await new Promise<void>(done => setTimeout(done, (8 - offset) * 100));
    const pages: Record<number, unknown[]> = {
      0: [remote(1), remote(2)],
      2: [remote(3), remote(4)],
      4: [remote(3, 2), { subject_id: 5, type: 3, updated_at: 'invalid' }],
      6: [remote(7), remote(8)],
    };
    return response({ data: pages[offset], total: 8, limit: 2 });
  });
  const progress = jest.fn();
  await complete(syncSourceCollectibles(progress));
  expect(calls.map(x => x.offset)).toEqual([0, 2, 4, 6]);
  expect(calls.slice(1).every((x, i) => x.at - calls[i].at >= 200)).toBe(true);
  expect(useCollectStore.getState().items.map(x => x.bangumi.id)).toEqual([
    1, 2, 3, 4, 7, 8,
  ]);
  expect(useCollectStore.getState().getCollectType(3)).toBe(1);
  expect(
    progress.mock.calls.filter(x => x[0] === '正在拉取 Bangumi 收藏').at(-1),
  ).toEqual(['正在拉取 Bangumi 收藏', 8, 8]);
});
test('startup validates the account once; collection-change debounce and background events never invoke an automatic Bangumi full sync', async () => {
  configure('no-background-overwrite');
  useSettingsStore.getState().set('checkPluginUpdateOnStartup', false);
  const fetch = jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(response({ username: 'user' }));
  const listen = jest.spyOn(AppState, 'addEventListener');
  const stop = startAutomaticServices();
  useCollectStore.getState().setCollectType(item, 4);
  await jest.advanceTimersByTimeAsync(15000);
  await jest.runAllTimersAsync();
  expect(fetch.mock.calls.map(([url]) => String(url))).toEqual([
    'https://api.bgm.tv/v0/me',
  ]);
  expect(fetch.mock.calls[0][1]?.method ?? 'GET').toBe('GET');
  stop();
  expect(listen).not.toHaveBeenCalled();
});
