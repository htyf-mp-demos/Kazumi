import {
  ensurePluginCatalog,
  installCatalogRule,
  sourcePluginController,
  usePluginCatalog,
} from '@/stores/plugin-catalog-store';
import { usePluginStore } from '@/stores/plugin-store';
import { useSettingsStore } from '@/stores/settings-store';
import {
  fetchKazumiPluginList,
  fetchPluginRuleFromUrl,
} from '@/collector/plugins/fetch-plugin-rule';
import { sourceUserAgents } from '@/content/source-user-agents';
import { log } from '@/services/logger';
import { updatePluginWithFeedback } from '@/services/source-plugin-actions';
import { useSourceToast } from '@/services/source-toast';
jest.mock('@/services/logger', () => ({ log: jest.fn() }));
const { FixtureXhr, instances } = require('../test-support/idle166-xhr.cjs');
const oldXhr = globalThis.XMLHttpRequest,
  oldFetch = globalThis.fetch;
const metadata = {
  name: 'A',
  version: '2',
  author: '作者',
  useNativePlayer: true,
  lastUpdate: 1,
};
const bytes = (text: string) =>
  Array.from(new Uint8Array(require('node:buffer').Buffer.from(text)));
async function flush() {
  for (let i = 0; i < 12; i++) await Promise.resolve();
}
async function response(text: string, status = 200) {
  await flush();
  const x = instances.at(-1);
  expect(x).toBeDefined();
  x.headersArrived(status);
  x.complete(bytes(text));
  return x;
}
beforeEach(() => {
  globalThis.XMLHttpRequest = FixtureXhr;
  globalThis.fetch = jest.fn();
  instances.length = 0;
  useSettingsStore.getState().reset();
  useSettingsStore.getState().set('rulesMirror', 'direct');
  usePluginStore.setState({ installedRules: [], activeRule: null });
  usePluginCatalog.setState({
    items: [],
    updatedAt: null,
    loading: false,
    failed: false,
  });
  jest.clearAllMocks();
});
afterEach(() => {
  globalThis.XMLHttpRequest = oldXhr;
  globalThis.fetch = oldFetch;
  jest.useRealTimers();
});
test('real catalog-store refresh publishes parsed rows and Source skipped-item warning through byte XHR', async () => {
  const pending = ensurePluginCatalog();
  expect(usePluginCatalog.getState().loading).toBe(true);
  const x = await response(JSON.stringify([null, metadata]));
  await pending;
  expect(usePluginCatalog.getState()).toMatchObject({
    items: [{ ...metadata, antiCrawlerEnabled: false }],
    loading: false,
    failed: false,
  });
  expect(log).toHaveBeenCalledWith(
    'Plugin: skipped 1 invalid rule catalog item(s)',
    'warning',
  );
  expect(x.method).toBe('GET');
  expect(x.url).toBe(
    'https://raw.githubusercontent.com/Predidit/KazumiRules/main/index.json',
  );
  expect(Object.keys(x.headers)).toEqual(['user-agent']);
  expect(sourceUserAgents).toContain(x.headers['user-agent']);
  expect(x.responseType).toBe('arraybuffer');
  expect(x.withCredentials).toBe(false);
  expect(x.timeout).toBe(0);
  expect(globalThis.fetch).not.toHaveBeenCalled();
});
test('failed explicit refresh keeps previous catalog and can retry without leaving loading stuck', async () => {
  let pending = ensurePluginCatalog();
  const first = await response(JSON.stringify([metadata]));
  await pending;
  const previous = usePluginCatalog.getState();
  const failed = ensurePluginCatalog(true).catch(e => e);
  await response('captcha body', 503);
  expect(await failed).toMatchObject({
    type: 'badResponse',
    statusCode: 503,
    body: 'captcha body',
  });
  expect(usePluginCatalog.getState()).toMatchObject({
    items: previous.items,
    updatedAt: previous.updatedAt,
    loading: false,
    failed: true,
  });
  pending = ensurePluginCatalog(true);
  const last = await response(JSON.stringify([{ ...metadata, version: '3' }]));
  await pending;
  expect(usePluginCatalog.getState()).toMatchObject({
    loading: false,
    failed: false,
    items: [expect.objectContaining({ version: '3' })],
  });
  expect(first.headers['user-agent']).toBe(last.headers['user-agent']);
});
test('actual catalog install downloads and persists the rule with real controller/action feedback', async () => {
  const load = ensurePluginCatalog();
  await response(JSON.stringify([metadata]));
  await load;
  const pending = updatePluginWithFeedback('A', true);
  await flush();
  expect(useSourceToast.getState().current?.message).toBe('导入中');
  const x = await response(
    '{"name":"A","version":"2","api":"9","baseURL":"https://fixture.test"}',
  );
  expect(x.url).toBe(
    'https://raw.githubusercontent.com/Predidit/KazumiRules/main/A.json',
  );
  expect(await pending).toBe('updated');
  expect(usePluginStore.getState().installedRules).toEqual([
    expect.objectContaining({
      name: 'A',
      version: '2',
      baseUrl: 'https://fixture.test',
    }),
  ]);
  expect(
    sourcePluginController.updateStatus(
      usePluginStore.getState().installedRules[0],
    ),
  ).toBe('latest');
  expect(useSourceToast.getState().current?.message).toBe('导入成功');
  expect(instances).toHaveLength(2);
});
test('invalid downloaded map fails install without publishing a partial rule', async () => {
  const pending = installCatalogRule('A');
  await response('[]');
  expect(await pending).toBe('failed');
  expect(usePluginStore.getState().installedRules).toEqual([]);
});
test('catalog caller cancellation suppresses late body and preserves Source nullable status', async () => {
  const owner = new AbortController();
  const pending = fetchKazumiPluginList(
    'https://fixture.test/index.json',
    owner.signal,
  ).catch(e => e);
  await flush();
  const x = instances[0];
  x.headersArrived();
  const late = x.onload;
  owner.abort('departed');
  expect(await pending).toMatchObject({ type: 'cancel', statusCode: null });
  x.response = Uint8Array.from(bytes(JSON.stringify([metadata]))).buffer;
  late();
  expect(x.aborts).toBe(1);
  expect(x.onload).toBeNull();
});
test('actual repository receive idle clock fails first-body gap and continuous bytes keep it alive', async () => {
  jest.useFakeTimers();
  const pending = fetchKazumiPluginList(
    'https://fixture.test/index.json',
  ).catch(e => e);
  await flush();
  instances[0].headersArrived();
  await jest.advanceTimersByTimeAsync(12000);
  expect(await pending).toMatchObject({
    type: 'receiveTimeout',
    statusCode: null,
  });
  const next = fetchKazumiPluginList('https://fixture.test/index.json');
  await flush();
  const x = instances[1];
  x.headersArrived();
  await jest.advanceTimersByTimeAsync(9000);
  x.bytes(1);
  await jest.advanceTimersByTimeAsync(9000);
  x.complete(bytes(JSON.stringify([metadata])));
  expect(await next).toHaveLength(1);
  expect(x.aborts).toBe(0);
  expect(jest.getTimerCount()).toBe(0);
});
test('single-rule raw JSON parsing preserves lexical numbers and does not invent JSON Accept headers', async () => {
  const pending = fetchPluginRuleFromUrl('https://fixture.test/rule.json');
  const x = await response('{"name":"A","api":9.0,"version":1.0}');
  expect(await pending).toMatchObject({
    name: 'A',
    api: '9.0',
    version: '1.0',
  });
  expect(Object.keys(x.headers)).toEqual(['user-agent']);
});
