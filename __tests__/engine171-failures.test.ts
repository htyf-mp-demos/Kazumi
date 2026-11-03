import { RuleEngine } from '@/collector/engine/rule-engine';
import { parsePluginRule } from '@/collector/models/plugin-rule';
const oldFetch = globalThis.fetch;
jest.mock('@/services/logger', () => ({ log: jest.fn() }));
afterEach(() => (globalThis.fetch = oldFetch));
test('actual rule-test trace rejects empty successful HTTP results instead of publishing a false completed request', async () => {
  const rule = parsePluginRule({
    name: 'R',
    searchMode: 'api',
    searchApiConfig: { request: { url: 'https://fixture.test/search' } },
  });
  globalThis.fetch = jest.fn(
    async () =>
      ({
        ok: true,
        status: 200,
        text: async () => ' {"data":[]} ',
      }) as Response,
  );
  await expect(
    new RuleEngine().traceSearch(rule, 'keyword'),
  ).rejects.toMatchObject({ name: 'NoResultError', pluginName: 'R' });
});
