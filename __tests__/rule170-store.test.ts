import { installCatalogRule } from '@/stores/plugin-catalog-store';
import { usePluginStore } from '@/stores/plugin-store';
import { useSettingsStore } from '@/stores/settings-store';
const { FixtureXhr, instances } = require('../test-support/idle166-xhr.cjs');
const oldXhr = globalThis.XMLHttpRequest;
jest.mock('@/services/logger', () => ({ log: jest.fn() }));
afterEach(() => {
  globalThis.XMLHttpRequest = oldXhr;
  useSettingsStore.getState().reset();
  usePluginStore.setState({ installedRules: [], activeRule: null });
});
test('actual catalog install keeps original getPlugin nested filename instead of encoding its slash', async () => {
  globalThis.XMLHttpRequest = FixtureXhr;
  instances.length = 0;
  useSettingsStore.getState().set('rulesMirror', 'direct');
  const pending = installCatalogRule('dir/child');
  for (let i = 0; i < 12; i++) await Promise.resolve();
  const x = instances[0];
  expect(x).toBeDefined();
  x.headersArrived();
  x.complete(
    Array.from(
      new Uint8Array(
        require('node:buffer').Buffer.from('{"name":"dir/child","api":"9"}'),
      ),
    ),
  );
  expect(await pending).toBe('updated');
  expect(x.url).toBe(
    'https://raw.githubusercontent.com/Predidit/KazumiRules/main/dir/child.json',
  );
  expect(usePluginStore.getState().installedRules[0].name).toBe('dir/child');
});

import { createEmptyPluginRule } from '@/collector/models/plugin-rule';
import { updatePluginWithFeedback } from '@/services/source-plugin-actions';
import { useSourceToast } from '@/services/source-toast';
import { storage } from '@/services/storage';
async function reply(raw: string) {
  for (let i = 0; i < 12; i++) await Promise.resolve();
  const x = instances.at(-1);
  expect(x).toBeDefined();
  x.headersArrived();
  x.complete(
    Array.from(new Uint8Array(require('node:buffer').Buffer.from(raw))),
  );
}
function setup() {
  globalThis.XMLHttpRequest = FixtureXhr;
  instances.length = 0;
  useSettingsStore.getState().set('rulesMirror', 'direct');
  const previous = { ...createEmptyPluginRule(), name: 'A', version: '1' };
  usePluginStore.setState({ installedRules: [previous], activeRule: previous });
  return previous;
}
test.each([
  [
    '{"name":"A","api":"10","version":"2"}',
    'requiresNewerClient',
    '规则需要更高版本客户端',
  ],
  ['{"name":"A","api":9.0,"version":"2"}', 'failed', '更新规则失败'],
  ['{"name":"mismatch","api":"9","version":"2"}', 'failed', '更新规则失败'],
  ['{"name":123}', 'failed', '更新规则失败'],
])(
  'actual downloaded payload %s preserves the installed rule on rejection',
  async (raw, result, message) => {
    const previous = setup(),
      pending = updatePluginWithFeedback('A', false);
    await reply(raw);
    expect(await pending).toBe(result);
    expect(usePluginStore.getState().installedRules).toEqual([previous]);
    expect(usePluginStore.getState().activeRule).toBe(previous);
    expect(useSourceToast.getState().current?.message).toBe(message);
  },
);
test('successful download followed by persistence failure rolls back state and leaves stored bytes intact', async () => {
  const previous = setup(),
    stored = storage.getString('kazumi-plugins');
  const original = storage.set.bind(storage);
  const write = jest.spyOn(storage, 'set').mockImplementation((key, value) => {
    if (key === 'kazumi-plugins') throw Error('fixture-disk-full');
    return original(key, value);
  });
  try {
    const pending = updatePluginWithFeedback('A', false);
    await reply('{"name":"A","api":"9","version":"2"}');
    expect(await pending).toBe('failed');
    expect(usePluginStore.getState().installedRules).toEqual([previous]);
    expect(usePluginStore.getState().activeRule).toBe(previous);
    expect(storage.getString('kazumi-plugins')).toBe(stored);
    expect(useSourceToast.getState().current?.message).toBe('保存规则失败');
  } finally {
    write.mockRestore();
  }
});

test('actual downloaded incomplete update keeps the installed usable configuration', async () => {
  const previous = {
    ...setup(),
    baseUrl: 'https://example.test',
    searchURL: 'https://example.test/search?q=@keyword',
    searchList: '//li',
    searchName: './/a',
    searchResult: './/a',
    chapterRoads: '//ul',
    chapterResult: './/a',
  };
  usePluginStore.setState({ installedRules: [previous], activeRule: previous });
  const pending = updatePluginWithFeedback('A', false);
  await reply('{"name":"A","api":"9","version":"2","baseURL":"https://example.test"}');
  expect(await pending).toBe('failed');
  expect(usePluginStore.getState().installedRules).toEqual([previous]);
  expect(usePluginStore.getState().activeRule).toBe(previous);
  expect(useSourceToast.getState().current?.message).toBe('更新规则失败');
});
