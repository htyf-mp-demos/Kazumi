import { startAutomaticServices } from '@/services/automatic-services';
import {
  fetchKazumiPluginList,
  fetchSourceCatalogRule,
} from '@/collector/plugins/fetch-plugin-rule';
import { createEmptyPluginRule } from '@/collector/models/plugin-rule';
import { usePluginCatalog } from '@/stores/plugin-catalog-store';
import { usePluginStore } from '@/stores/plugin-store';
import { useSettingsStore } from '@/stores/settings-store';
import {
  activateSourceToast,
  removeSourceToast,
  useSourceToast,
} from '@/services/source-toast';
import { storage } from '@/services/storage';
import { reorderPluginWithFeedback } from '@/services/source-plugin-actions';
jest.mock('@/collector/plugins/fetch-plugin-rule', () => ({
  ...jest.requireActual('@/collector/plugins/fetch-plugin-rule'),
  fetchKazumiPluginList: jest.fn(),
  fetchSourceCatalogRule: jest.fn(),
}));
jest.mock('@/services/webdav', () => ({
  initWebdav: jest.fn(async () => {}),
  syncWebdav: jest.fn(async () => {}),
}));
jest.mock('@/services/source-shield-repository', () => ({
  initializeSourceShield: jest.fn(async () => {}),
}));
jest.mock('@/services/source-shield-sync-service', () => ({
  startSourceShieldSyncService: () => () => {},
  syncSourceShieldsIfEnabled: jest.fn(async () => {}),
}));
const rule = (name = 'A', version = '1') => ({
  ...createEmptyPluginRule(),
  name,
  version,
  api: '9',
  baseUrl: 'https://owned.test',
});
const catalog = (name = 'A', version = '2') => ({
  name,
  version,
  author: 'fixture',
  lastUpdate: 0,
  useNativePlayer: true,
  antiCrawlerEnabled: false,
});
const flush = async () => {
  for (let i = 0; i < 40; i++) await Promise.resolve();
};
let stop: (() => void) | undefined;
beforeEach(() => {
  jest.clearAllMocks();
  useSettingsStore.getState().reset();
  usePluginStore.setState({ installedRules: [rule()], activeRule: null });
  usePluginCatalog.setState({
    items: [],
    updatedAt: null,
    loading: false,
    failed: false,
  });
  removeSourceToast();
});
afterEach(async () => {
  stop?.();
  stop = undefined;
  await flush();
  removeSourceToast();
  jest.restoreAllMocks();
  useSettingsStore.getState().reset();
});
it('uses the exact 5s Source action toast, counts only newer case-folded entries and updates through the shared controller', async () => {
  usePluginStore.setState({ installedRules: [rule('A'), rule('B', '3')] });
  jest
    .mocked(fetchKazumiPluginList)
    .mockResolvedValue([catalog('a'), catalog('B', '2')]);
  jest.mocked(fetchSourceCatalogRule).mockResolvedValue(rule('A', '2'));
  const messages: string[] = [];
  const off = useSourceToast.subscribe(s => {
    if (s.current) messages.push(s.current.message);
  });
  stop = startAutomaticServices();
  await flush();
  const notice = useSourceToast.getState().current!;
  expect(notice).toMatchObject({
    message: '检测到 1 条规则可以更新',
    duration: 5000,
    actionLabel: '全部更新',
  });
  activateSourceToast(notice.revision);
  activateSourceToast(notice.revision);
  await flush();
  expect(fetchKazumiPluginList).toHaveBeenCalledTimes(1);
  expect(fetchSourceCatalogRule).toHaveBeenCalledTimes(1);
  expect(
    usePluginStore.getState().installedRules.map(r => r.name + ':' + r.version),
  ).toEqual(['a:2', 'B:3']);
  expect(messages.filter(m => m === '更新中')).toHaveLength(1);
  expect(useSourceToast.getState().current?.message).toBe('更新成功 1 条');
  off();
});
it('disabled startup does not refresh; enabled startup refreshes even a recent catalog with no installed rules', async () => {
  useSettingsStore.getState().set('checkPluginUpdateOnStartup', false);
  stop = startAutomaticServices();
  await flush();
  expect(fetchKazumiPluginList).not.toHaveBeenCalled();
  stop();
  useSettingsStore.getState().set('checkPluginUpdateOnStartup', true);
  usePluginStore.setState({ installedRules: [] });
  usePluginCatalog.setState({ items: [catalog()], updatedAt: Date.now() });
  jest.mocked(fetchKazumiPluginList).mockResolvedValue([]);
  stop = startAutomaticServices();
  await flush();
  expect(fetchKazumiPluginList).toHaveBeenCalledTimes(1);
  expect(useSourceToast.getState().current).toBeNull();
});
it('startup catalog failure preserves installed rules and does not open an update notice', async () => {
  jest.mocked(fetchKazumiPluginList).mockRejectedValue(Error('offline'));
  const before = usePluginStore.getState().installedRules;
  stop = startAutomaticServices();
  await flush();
  expect(usePluginStore.getState().installedRules).toBe(before);
  expect(useSourceToast.getState().current).toBeNull();
});
it('one failed durable batch write restores every prepared rule and leaves the Source failure toast', async () => {
  usePluginStore.setState({ installedRules: [rule('A'), rule('B')] });
  jest
    .mocked(fetchKazumiPluginList)
    .mockResolvedValue([catalog('A'), catalog('B')]);
  jest
    .mocked(fetchSourceCatalogRule)
    .mockImplementation(async url =>
      rule(url.includes('/A.json') ? 'A' : 'B', '2'),
    );
  stop = startAutomaticServices();
  await flush();
  const notice = useSourceToast.getState().current!;
  const set = jest.spyOn(storage, 'set').mockImplementation(key => {
    if (key === 'kazumi-plugins') throw Error('owned disk failure');
  });
  activateSourceToast(notice.revision);
  await flush();
  expect(usePluginStore.getState().installedRules.map(r => r.version)).toEqual([
    '1',
    '1',
  ]);
  expect(
    set.mock.calls.filter(([key]) => key === 'kazumi-plugins'),
  ).toHaveLength(1);
  expect(useSourceToast.getState().current?.message).toBe('更新规则失败');
});
it('disposed app does not post an old startup result into the next root instance', async () => {
  let release!: (rows: ReturnType<typeof catalog>[]) => void;
  jest.mocked(fetchKazumiPluginList).mockReturnValue(
    new Promise(done => {
      release = done;
    }),
  );
  stop = startAutomaticServices();
  stop();
  release([catalog()]);
  await flush();
  expect(useSourceToast.getState().current).toBeNull();
});

it('page reorder feedback catches both an immediate index error and a queued durable-write failure', async () => {
  await reorderPluginWithFeedback(-1, 0);
  expect(useSourceToast.getState().current?.message).toBe('保存规则顺序失败');
  const first = useSourceToast.getState().current!.revision;
  usePluginStore.setState({ installedRules: [rule('A'), rule('B')] });
  jest.spyOn(storage, 'set').mockImplementation(key => {
    if (key === 'kazumi-plugins') throw Error('owned disk failure');
  });
  await reorderPluginWithFeedback(0, 1);
  expect(useSourceToast.getState().current?.message).toBe('保存规则顺序失败');
  expect(useSourceToast.getState().current!.revision).toBeGreaterThan(first);
  expect(usePluginStore.getState().installedRules.map(r => r.name)).toEqual([
    'A',
    'B',
  ]);
});
