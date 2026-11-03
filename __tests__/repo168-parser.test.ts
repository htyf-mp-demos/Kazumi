import { fetchKazumiPluginList } from '@/collector/plugins/fetch-plugin-rule';
import { useSettingsStore } from '@/stores/settings-store';
const { FixtureXhr, instances } = require('../test-support/idle166-xhr.cjs');
const originalXhr = globalThis.XMLHttpRequest,
  originalFetch = globalThis.fetch;
jest.mock('@/services/logger', () => ({ log: jest.fn() }));
afterEach(() => {
  globalThis.XMLHttpRequest = originalXhr;
  globalThis.fetch = originalFetch;
  useSettingsStore.getState().reset();
  jest.restoreAllMocks();
});
test('actual catalog loading rejects JSON double timestamps as original Dart int fields, while retaining valid rows', async () => {
  globalThis.XMLHttpRequest = FixtureXhr;
  instances.length = 0;
  useSettingsStore.getState().set('rulesMirror', 'direct');
  const raw =
    '[{"name":"bad","version":"1","author":"a","useNativePlayer":true,"lastUpdate":1.0},{"name":"valid","version":"1","author":"a","useNativePlayer":true,"lastUpdate":1}]';
  globalThis.fetch = jest.fn(
    async () => ({ ok: true, json: async () => JSON.parse(raw) }) as Response,
  );
  const request = fetchKazumiPluginList();
  await Promise.resolve();
  if (instances[0]) {
    instances[0].headersArrived();
    instances[0].complete(
      Array.from(new Uint8Array(require('node:buffer').Buffer.from(raw))),
    );
  }
  expect((await request).map(row => row.name)).toEqual(['valid']);
});
