import {
  fetchKazumiPluginList,
  fetchSourceCatalogRule,
  parseKazumiPluginList,
} from '@/collector/plugins/fetch-plugin-rule';
import { createEmptyPluginRule } from '@/collector/models/plugin-rule';
import { usePluginStore } from '@/stores/plugin-store';
import {
  ensurePluginCatalog,
  installCatalogRule,
  remoteRuleIsNewer,
  sourcePluginController,
  setRuleRepository,
  usePluginCatalog,
} from '@/stores/plugin-catalog-store';
jest.mock('@/collector/plugins/fetch-plugin-rule', () => ({
  ...jest.requireActual('@/collector/plugins/fetch-plugin-rule'),
  fetchKazumiPluginList: jest.fn(),
  fetchSourceCatalogRule: jest.fn(),
}));
const fetchList = jest.mocked(fetchKazumiPluginList),
  fetchRule = jest.mocked(fetchSourceCatalogRule);
const item = {
  name: 'A',
  version: '2.0',
  author: 'author',
  useNativePlayer: true,
  lastUpdate: 123,
  antiCrawlerConfig: { enabled: true },
};
const rule = (name = 'A', version = '1.0') => ({
  ...createEmptyPluginRule(),
  name,
  version,
  baseUrl: 'https://example.com',
  searchURL: '/?q=@keyword',
  searchList: '//li',
  searchName: '//a',
  searchResult: '//a',
  chapterRoads: '//ul',
  chapterResult: '//a',
});
beforeEach(() => {
  jest.clearAllMocks();
  usePluginCatalog.setState({
    items: [],
    updatedAt: null,
    loading: false,
    failed: false,
  });
  usePluginStore.setState({ installedRules: [], activeRule: null });
});
it('skips malformed catalog records and retains source anti-crawler metadata', () => {
  expect(parseKazumiPluginList([null, { name: 'broken' }, item])).toEqual([
    {
      name: 'A',
      version: '2.0',
      author: 'author',
      useNativePlayer: true,
      lastUpdate: 123,
      antiCrawlerEnabled: true,
    },
  ]);
  expect(() => parseKazumiPluginList([{ name: 'broken' }])).toThrow();
});
it('shares concurrent refreshes, caches for five minutes and retains stale items on failure', async () => {
  const items = parseKazumiPluginList([item]);
  let release!: (value: typeof items) => void;
  fetchList.mockImplementationOnce(
    () =>
      new Promise(resolve => {
        release = resolve;
      }),
  );
  const a = ensurePluginCatalog(),
    b = ensurePluginCatalog();
  expect(a).toBe(b);
  expect(fetchList).toHaveBeenCalledTimes(1);
  release(items);
  await a;
  await ensurePluginCatalog();
  expect(fetchList).toHaveBeenCalledTimes(1);
  usePluginCatalog.setState({ updatedAt: Date.now() - 300001 });
  fetchList.mockRejectedValueOnce(new Error('offline'));
  await expect(ensurePluginCatalog()).rejects.toThrow('offline');
  expect(usePluginCatalog.getState()).toMatchObject({
    items,
    failed: true,
    loading: false,
  });
});
it('rejects a mismatched payload without replacing an installed rule', async () => {
  usePluginStore.getState().saveRule(rule());
  fetchRule.mockResolvedValueOnce(rule('Other', '2.0'));
  expect(await installCatalogRule('A')).toBe('failed');
  expect(usePluginStore.getState().installedRules[0].version).toBe('1.0');
});
it('never downgrades an installed rule from a lagging mirror', async () => {
  usePluginStore.getState().saveRule(rule('A', '3.0'));
  fetchRule.mockResolvedValueOnce(rule('A', '2.0'));
  expect(await installCatalogRule('A')).toBe('notNewer');
  expect(usePluginStore.getState().installedRules[0].version).toBe('3.0');
  expect(remoteRuleIsNewer('1.2', '1.2.0')).toBe(false);
  expect(remoteRuleIsNewer('1.2', '1.2.1')).toBe(true);
});
it('retains a complete installed rule when its newer download lacks search configuration', async () => {
  usePluginStore.getState().saveRule(rule());
  fetchRule.mockResolvedValueOnce({ ...rule('A', '2.0'), searchURL: '' });
  expect(await installCatalogRule('A')).toBe('failed');
  expect(usePluginStore.getState().installedRules[0]).toMatchObject({
    version: '1.0',
    searchURL: '/?q=@keyword',
  });
});

it('retains a complete installed rule when its newer download lacks episodes', async () => {
  usePluginStore.getState().saveRule(rule());
  fetchRule.mockResolvedValueOnce({ ...rule('A', '2.0'), chapterResult: '' });
  expect(await installCatalogRule('A')).toBe('failed');
  expect(usePluginStore.getState().installedRules[0]).toMatchObject({
    version: '1.0',
    chapterResult: '//a',
  });
});

it('updates other rules in the same batch while keeping an incomplete update out', async () => {
  usePluginStore.setState({ installedRules: [rule('A'), rule('B')] });
  usePluginCatalog.setState({
    items: parseKazumiPluginList([item, { ...item, name: 'B' }]),
    updatedAt: Date.now(),
  });
  fetchRule.mockImplementation(async name =>
    name === 'A'
      ? { ...rule('A', '2.0'), searchList: '' }
      : rule('B', '2.0'),
  );
  await expect(sourcePluginController.tryUpdateAll(false)).resolves.toMatchObject({
    candidates: 2,
    updated: 1,
    failed: 1,
  });
  expect(usePluginStore.getState().installedRules.map(entry => entry.version))
    .toEqual(['1.0', '2.0']);
});

it('still permits a newer update to an already incomplete legacy rule', async () => {
  usePluginStore.setState({
    installedRules: [{ ...rule(), searchList: '' }],
  });
  fetchRule.mockResolvedValueOnce({ ...rule('A', '2.0'), searchList: '' });
  expect(await installCatalogRule('A')).toBe('updated');
  expect(usePluginStore.getState().installedRules[0].version).toBe('2.0');
});

it('preserves a working chapter stage even when the old search is incomplete', async () => {
  usePluginStore.setState({
    installedRules: [{ ...rule(), searchList: '' }],
  });
  fetchRule.mockResolvedValueOnce({
    ...rule('A', '2.0'),
    chapterResult: '',
  });
  expect(await installCatalogRule('A')).toBe('failed');
  expect(usePluginStore.getState().installedRules[0]).toMatchObject({
    version: '1.0',
    chapterResult: '//a',
  });
});

it('accepts a complete switch from XPath search to API search', async () => {
  usePluginStore.getState().saveRule(rule());
  fetchRule.mockResolvedValueOnce({
    ...rule('A', '2.0'),
    searchMode: 'api',
    searchApiConfig: { request: { url: 'https://example.com/search' } },
  });
  expect(await installCatalogRule('A')).toBe('updated');
  expect(usePluginStore.getState().installedRules[0].searchMode).toBe('api');
});

it('rejects an API switch whose search request has no URL', async () => {
  usePluginStore.getState().saveRule(rule());
  fetchRule.mockResolvedValueOnce({
    ...rule('A', '2.0'),
    searchMode: 'api',
    searchApiConfig: { request: { url: '' } },
  });
  expect(await installCatalogRule('A')).toBe('failed');
  expect(usePluginStore.getState().installedRules[0].version).toBe('1.0');
});

it('discards stale catalog results and fetches rules from the selected repository', async () => {
  const old = parseKazumiPluginList([item]);
  let resolveOld!: (items: typeof old) => void;
  fetchList.mockImplementationOnce(() => new Promise(resolve => { resolveOld = resolve; }));
  fetchList.mockResolvedValueOnce([{ ...old[0], name: 'B' }]);
  fetchRule.mockResolvedValueOnce(rule('B', '2.0'));
  const stale = ensurePluginCatalog();
  try {
    setRuleRepository('https://rules.test/custom/index.json');
    await ensurePluginCatalog();
    resolveOld(old);
    await stale;
    expect(usePluginCatalog.getState().items.map(row => row.name)).toEqual(['B']);
    expect(fetchList).toHaveBeenLastCalledWith('https://rules.test/custom/index.json');
    expect(await installCatalogRule('B')).toBe('updated');
    expect(fetchRule).toHaveBeenLastCalledWith('B', undefined, 'https://rules.test/custom/');
  } finally {
    setRuleRepository('');
  }
});
