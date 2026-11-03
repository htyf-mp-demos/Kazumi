import {
  apiEditorDraft,
  buildEditorRule,
  ruleEditorErrorText,
} from '@/utils/rule-editor';
import { createEmptyPluginRule } from '@/collector/models/plugin-rule';
import { PLUGIN_API_LEVEL } from '@/collector/constants';
import { usePluginStore } from '@/stores/plugin-store';
import { storage } from '@/services/storage';
const empty = () => createEmptyPluginRule();
const drafts = () => ({ search: apiEditorDraft(), chapter: apiEditorDraft() });
const displayedError = (run: () => unknown) => {
  try {
    run();
  } catch (reason) {
    return ruleEditorErrorText(reason);
  }
  throw Error('expected editor validation to fail');
};
afterEach(() => jest.restoreAllMocks());
it('retains but does not evaluate a valid inactive GET body, and validates the same template on POST', () => {
  const { search, chapter } = drafts(),
    rule = { ...empty(), searchMode: 'api' as const };
  search.url = 'https://example.com/@keyword';
  search.bodyType = 'json';
  search.body = '{"unused":"@missing"}';
  expect(
    buildEditorRule(rule, search, chapter).searchApiConfig?.request.body,
  ).toEqual({ unused: '@missing' });
  search.method = 'POST';
  expect(displayedError(() => buildEditorRule(rule, search, chapter))).toBe(
    'ApiRuleFormatException: 缺少模板变量 @missing',
  );
  search.method = 'GET';
  search.body = '“@missing”';
  expect(displayedError(() => buildEditorRule(rule, search, chapter))).toBe(
    'FormatException: 搜索请求体 不是有效 JSON：Unexpected character',
  );
});
it('shows Source exception prefixes and reports search validation before an invalid hidden chapter draft', () => {
  const { search, chapter } = drafts(),
    rule = { ...empty(), searchMode: 'api' as const };
  chapter.variables = '[]';
  const build = () => buildEditorRule(rule, search, chapter);
  expect(displayedError(build)).toBe('FormatException: 搜索请求地址不能为空');
  search.url = 'https://example.com/@keyword';
  search.listPath = 'bad';
  expect(displayedError(build)).toBe(
    'ApiRuleFormatException: JSONPath 必须以 $ 开头: bad',
  );
  search.listPath = '$.data[*]';
  expect(displayedError(build)).toBe(
    'FormatException: 选集响应变量 必须是 JSON 对象',
  );
});
it('preserves Source constructor evaluation order when several API JSON fields are invalid', () => {
  const { search, chapter } = drafts();
  search.headers = '[]';
  search.query = 'null';
  search.bodyType = 'form';
  search.body = '[1]';
  chapter.variables = '[]';
  const build = () => buildEditorRule(empty(), search, chapter);
  expect(displayedError(build)).toBe(
    'FormatException: 搜索请求头 必须是 JSON 对象',
  );
  search.headers = '{}';
  expect(displayedError(build)).toBe(
    'FormatException: 搜索查询参数 必须是 JSON 对象',
  );
  search.query = '{}';
  expect(displayedError(build)).toBe(
    'FormatException: 搜索请求体 在表单模式下必须是 JSON 对象',
  );
  search.body = '{}';
  chapter.headers = '[]';
  expect(displayedError(build)).toBe(
    'FormatException: 选集响应变量 必须是 JSON 对象',
  );
});
it('retains both hidden API configurations and unvalidated XPath/basic fields exactly as the Flutter editor', () => {
  const rule = {
    ...empty(),
    name: '  Draft  ',
    searchMode: 'xpath' as const,
    chapterMode: 'xpath' as const,
  };
  const { search, chapter } = drafts();
  search.url = '  https://example.com/@missing  ';
  search.listPath = ' invalid hidden path ';
  search.bodyType = 'json';
  search.body = '42';
  chapter.url = ' https://chapter.test/@source ';
  chapter.roadSeparator = ' | ';
  chapter.variables =
    '{"string":" $.name ","null":null,"list":[1,true],"map":{"a":2}}';
  chapter.pageQuery = 'invalid but unused';
  const result = buildEditorRule(rule, search, chapter);
  expect(result.name).toBe('  Draft  ');
  expect(result.baseUrl).toBe('');
  expect(result.api).toBe(rule.api);
  expect(result.searchApiConfig?.request).toEqual({
    method: 'GET',
    url: search.url,
    headers: {},
    query: {},
    bodyType: 'json',
    body: 42,
  });
  expect(result.searchApiConfig?.listPath).toBe(search.listPath);
  expect(result.chapterApiConfig?.request.url).toBe(
    'https://chapter.test/@source',
  );
  expect(result.chapterApiConfig?.roadSeparator).toBe(' | ');
  expect(result.chapterApiConfig?.variables).toEqual({
    string: ' $.name ',
    null: 'null',
    list: '[1, true]',
    map: '{a: 2}',
  });
  expect(result.chapterApiConfig?.episodePage).toBeUndefined();
});
it('parses JSON even in inactive modes, preserves non-object JSON bodies and rejects non-object form bodies', () => {
  const { search, chapter } = drafts();
  search.headers = '[]';
  expect(() => buildEditorRule(empty(), search, chapter)).toThrow(
    '搜索请求头 必须是 JSON 对象',
  );
  search.headers = '{}';
  chapter.query = '{';
  expect(displayedError(() => buildEditorRule(empty(), search, chapter))).toBe(
    'FormatException: Unexpected end of input (at character 2)\n{\n ^\n',
  );
  chapter.query = '';
  search.bodyType = 'form';
  search.body = '[1]';
  expect(() => buildEditorRule(empty(), search, chapter)).toThrow(
    '在表单模式下必须是 JSON 对象',
  );
  search.body = '';
  expect(
    buildEditorRule(empty(), search, chapter).searchApiConfig?.request.body,
  ).toEqual({});
});
it('validates active request templates and JSONPath without making network requests, and upgrades the API level', () => {
  const fetchSpy = jest
    .spyOn(globalThis, 'fetch')
    .mockRejectedValue(Error('network must not run'));
  const { search, chapter } = drafts();
  const rule = { ...empty(), searchMode: 'api' as const };
  expect(() => buildEditorRule(rule, search, chapter)).toThrow(
    '搜索请求地址不能为空',
  );
  search.url = ' https://example.com/search/@keyword ';
  search.query = '{"q":"@keyword"}';
  search.headers = '{"X-Test":"prefix @keyword"}';
  const result = buildEditorRule(rule, search, chapter);
  expect(result.api).toBe(String(PLUGIN_API_LEVEL));
  expect(result.searchApiConfig?.request.url).toBe(search.url.trim());
  search.listPath = 'bad';
  expect(() => buildEditorRule(rule, search, chapter)).toThrow('JSONPath');
  search.listPath = '$.data[*]';
  search.headers = '{"X-Test":"@missing"}';
  expect(() => buildEditorRule(rule, search, chapter)).toThrow('缺少模板变量');
  expect(fetchSpy).not.toHaveBeenCalled();
});
it('roundtrips nested and delimited mappings, body types and episode-page query independently', () => {
  const { search, chapter } = drafts();
  chapter.url = 'https://example.com/chapter/@source';
  chapter.format = 'delimited';
  chapter.roadNamesPath = ' $.names ';
  chapter.roadEpisodesPath = '$.urls';
  chapter.bodyType = 'form';
  chapter.body = '{"id":"@source"}';
  chapter.pageUrl = ' https://example.com/play/@episodeUrl ';
  chapter.pageQuery = '{"road":"@roadNumber"}';
  const result = buildEditorRule(
    { ...empty(), chapterMode: 'api' },
    search,
    chapter,
  );
  expect(result.chapterApiConfig).toMatchObject({
    format: 'delimited',
    roadNamesPath: '$.names',
    roadsPath: '$.data.roads[*]',
    request: { bodyType: 'form', body: { id: '@source' } },
    episodePage: {
      url: chapter.pageUrl.trim(),
      query: { road: '@roadNumber' },
    },
  });
  expect(apiEditorDraft(result.chapterApiConfig)).toMatchObject({
    format: 'delimited',
    bodyType: 'form',
    roadsPath: '$.data.roads[*]',
    roadNamesPath: '$.names',
  });
});
it('matches editor rename/replacement ordering and persists before making the changed list visible', () => {
  const first = { ...empty(), name: 'A' },
    second = { ...empty(), name: 'B' };
  usePluginStore.setState({
    installedRules: [first, second],
    activeRule: first,
  });
  const store = usePluginStore.getState();
  store.saveEditorRule({ ...first, name: 'C' });
  expect(usePluginStore.getState().installedRules.map(r => r.name)).toEqual([
    'A',
    'B',
    'C',
  ]);
  expect(usePluginStore.getState().activeRule).toBe(first);
  store.saveEditorRule({ ...second, name: 'b', version: '2' });
  expect(usePluginStore.getState().installedRules.map(r => r.name)).toEqual([
    'A',
    'b',
    'C',
  ]);
  expect(
    JSON.parse(storage.getString('kazumi-plugins')!).state.installedRules[1]
      .version,
  ).toBe('2');
  store.saveEditorRule({ ...second, name: ' b ' });
  expect(usePluginStore.getState().installedRules.map(r => r.name)).toEqual([
    'A',
    'b',
    'C',
    ' b ',
  ]);
  const before = usePluginStore.getState();
  jest.spyOn(storage, 'set').mockImplementation(() => {
    throw Error('disk unavailable');
  });
  expect(() => store.saveEditorRule({ ...first, version: '3' })).toThrow(
    'disk unavailable',
  );
  expect(usePluginStore.getState()).toBe(before);
});
