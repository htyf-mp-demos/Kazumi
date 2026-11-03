import { parseRuleInput, validateRule } from '@/services/rules';
import {
  pluginRuleToJson,
  parsePluginRule,
  type PluginRule,
} from '@/collector/models/plugin-rule';
import {
  decodeSourceRuleJson,
  encodeSourceRuleJson,
} from '@/collector/parse/source-rule-values';
import {
  serializeRuleShare,
  kazumiRuleLinkToJson,
} from '@/services/source-rule-import';
import {
  encodeSourcePluginState,
  decodeSourcePluginState,
  sourcePluginPersistence,
} from '@/services/source-plugin-persistence';
import { sourcePluginController } from '@/stores/plugin-catalog-store';
import { usePluginStore } from '@/stores/plugin-store';
import { storage } from '@/services/storage';
import { apiRequest } from '@/collector/engine/api-stage';
import { apiEditorDraft, buildEditorRule } from '@/utils/rule-editor';
const raw =
  '{"api":"9","name":"Numeric","baseURL":"https://owned.test","searchMode":"api","searchApiConfig":{"request":{"url":"https://owned.test/search","method":"POST","headers":{"X-Number":1.0},"query":{"2":1.0,"1":9223372036854775807},"bodyType":"json","body":{"n":1.0,"large":9223372036854775807,"neg":-0.0,"1":"a","0":"b"}}},"antiCrawlerConfig":{"captchaType":9223372036854775807}}';
const parse = (text = raw) =>
  parsePluginRule(decodeSourceRuleJson(text) as Record<string, unknown>);
const encoded = (rule: PluginRule) =>
  encodeSourceRuleJson(pluginRuleToJson(rule));
afterEach(() => jest.restoreAllMocks());
it('public importer accepts Source partial rules and mixed links while editor validation remains explicit', () => {
  const link = serializeRuleShare(
    pluginRuleToJson(parsePluginRule({ name: 'linked' })),
  );
  const result = parseRuleInput(
    JSON.stringify([
      { name: 'A' },
      { name: ' A ' },
      link,
      { name: 'İ', version: '1' },
      { name: 'i', version: '2' },
    ]),
  );
  expect(result.failures).toEqual([]);
  expect(result.rules.map(r => r.name)).toEqual(['A', ' A ', 'linked', 'i']);
  expect(result.duplicates).toBe(1);
  expect(() => validateRule(result.rules[0])).toThrow('BaseURL');
  expect(
    parseRuleInput('{"name":"double API","api":9.0}').failures[0],
  ).toContain('Invalid radix-10 number');
});
it('sharing and canonical local persistence retain int64/double/negative-zero tokens and field order', () => {
  const rule = parse(),
    before = encoded(rule),
    share = serializeRuleShare(pluginRuleToJson(rule));
  expect(kazumiRuleLinkToJson(share)).toBe(before);
  expect(before).toContain('"query":{"2":1.0,"1":9223372036854775807}');
  expect(before).toContain('"captchaType":9223372036854775807');
  const snapshot = encodeSourcePluginState({
    state: { installedRules: [rule], activeRule: rule },
    version: 0,
  });
  const restored = decodeSourcePluginState(snapshot);
  expect(encoded(restored.state.installedRules[0])).toBe(before);
  expect(encoded(restored.state.activeRule!)).toBe(before);
  expect(JSON.parse(snapshot).ruleSchema).toBe(1);
});
it('actual queued repository and persistence reader use the canonical codec with one write', async () => {
  usePluginStore.setState({ installedRules: [], activeRule: null });
  const set = jest.spyOn(storage, 'set');
  await sourcePluginController.updatePlugins([parse()]);
  expect(
    set.mock.calls.filter(([key]) => key === 'kazumi-plugins'),
  ).toHaveLength(1);
  const restored = await sourcePluginPersistence.getItem('kazumi-plugins');
  expect(encoded(restored!.state.installedRules[0])).toBe(encoded(parse()));
});
it('known former HTYF envelope adapts baseUrl only at local hydration, preserving Source import semantics', () => {
  const old =
    '{ "state":{"installedRules":[{"api":"9","name":"old","baseUrl":"https://legacy.test","searchMode":"api","searchApiConfig":{"request":{"url":"/search","bodyType":"json","body":{"n":1.0}}}}],"activeRule":null},"version":0}';
  const restored = decodeSourcePluginState(old);
  expect(restored.state.installedRules[0].baseUrl).toBe('https://legacy.test');
  expect(encoded(restored.state.installedRules[0])).toContain(
    '"body":{"n":1.0}',
  );
  expect(
    parseRuleInput('{"name":"source","baseUrl":"https://ignored.test"}')
      .rules[0].baseUrl,
  ).toBe('');
});
it('Source serialization drops inactive body/config data at restart using its exact inclusion conditions', () => {
  const rule = parsePluginRule(
    decodeSourceRuleJson(
      '{"name":"inactive","searchMode":"api","searchApiConfig":{"request":{"url":"/x","bodyType":"none","body":{"n":1.0}}},"chapterApiConfig":{"request":{"url":""},"variables":{"id":"$.id"}}}',
    ) as Record<string, unknown>,
  );
  expect(rule.searchApiConfig!.request.body).not.toBeNull();
  const restored = decodeSourcePluginState(
    encodeSourcePluginState({
      state: { installedRules: [rule], activeRule: null },
    }),
  ).state.installedRules[0];
  expect(restored.searchApiConfig!.request.body).toBeNull();
  expect(restored.chapterApiConfig!.variables).toEqual({});
});
it('API request serialization preserves Source numeric tokens after template rendering', async () => {
  const rule = parse(),
    fetch = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue({
        ok: true,
        text: async () => '{"data":[]}',
      } as Response);
  await apiRequest(rule, rule.searchApiConfig!.request, {});
  const [url, init] = fetch.mock.calls[0];
  expect(String(url)).toBe(
    'https://owned.test/search?2=1.0&1=9223372036854775807',
  );
  expect(init!.headers).toMatchObject({ 'X-Number': '1.0' });
  expect(init!.body).toBe(
    '{"n":1.0,"large":9223372036854775807,"neg":-0.0,"1":"a","0":"b"}',
  );
});
it('editor numeric drafts round-trip without changing the Source body lexemes', () => {
  const rule = parse(),
    search = apiEditorDraft(rule.searchApiConfig),
    chapter = apiEditorDraft(rule.chapterApiConfig);
  expect(search.body).toContain('"n": 1.0');
  expect(search.body).toContain('9223372036854775807');
  const built = buildEditorRule(rule, search, chapter);
  expect(encodeSourceRuleJson(built.searchApiConfig!.request.body)).toBe(
    encodeSourceRuleJson(rule.searchApiConfig!.request.body),
  );
});
