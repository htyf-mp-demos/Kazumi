import {
  createEmptyPluginRule,
  parsePluginRule,
  pluginRuleToJson,
} from '@/collector/models/plugin-rule';
import {
  apiRequest,
  jsonPath,
  parseApiSearch,
  parseApiChapters,
} from '@/collector/engine/api-stage';
import { RuleEngine } from '@/collector/engine/rule-engine';
import { parseRuleInput } from '@/services/rules';
import { base64 } from '@/utils/base64';
const rule = {
  ...createEmptyPluginRule(),
  name: 'API fixture',
  api: '9',
  baseUrl: 'https://example.com/',
  searchMode: 'api' as const,
  chapterMode: 'api' as const,
  searchApiConfig: {
    request: { url: 'https://example.com/search', query: { q: '@keyword' } },
    listPath: '$.data[*]',
    namePath: '$.name',
    sourcePath: '$.id',
  },
  chapterApiConfig: { request: { url: 'https://example.com/videos/@source' } },
};
afterEach(() => jest.restoreAllMocks());
describe('API 9 parity', () => {
  it('supports only the source restricted JSONPath grammar', () => {
    expect(
      jsonPath(
        { data: [{ 'odd-key': { name: 'A' } }] },
        '$.data[*]["odd-key"].name',
      ),
    ).toEqual(['A']);
    expect(jsonPath({ a: [1, 2] }, '$.a[1]')).toEqual([2]);
    for (const path of ['data', '$.a..name', '$.a[?(@.x)]', '$.a[0:2]']) {
      expect(() => jsonPath({}, path)).toThrow();
    }
  });
  it('maps numeric source identifiers and sourceTemplate without losing the raw source', () => {
    const r = {
      ...rule,
      searchApiConfig: {
        ...rule.searchApiConfig,
        sourceTemplate: 'https://example.com/GV@source',
      },
    };
    expect(
      parseApiSearch({ data: [{ name: 'A', id: 'a/b' }, { id: 'skip' }] }, r)
        .data,
    ).toEqual([{ name: 'A', src: 'https://example.com/GVa%2Fb' }]);
  });
  it('preserves API configuration even while XPath mode is active', () => {
    const r = { ...rule, searchMode: 'xpath' as const };
    const restored = parsePluginRule(pluginRuleToJson(r));
    expect(restored.searchApiConfig).toEqual({
      ...rule.searchApiConfig,
      request: {
        method: 'GET',
        headers: {},
        bodyType: 'none',
        body: null,
        ...rule.searchApiConfig!.request,
      },
      sourceTemplate: '',
    });
  });
  it('renders JSON bodies as typed values and URL variables exactly once', async () => {
    const mock = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue({ ok: true, text: async () => '{}' } as Response);
    await apiRequest(
      rule,
      {
        method: 'post',
        url: 'https://example.com/videos/@source',
        query: { q: '@keyword', page: 1 },
        bodyType: 'json',
        body: { source: '@source', count: '@count' },
      },
      { source: 'a/b', keyword: '测试', count: 4 },
    );
    const [url, init] = mock.mock.calls[0];
    expect(String(url)).toContain('/videos/a%2Fb');
    expect(String(url)).toContain('q=%E6%B5%8B%E8%AF%95');
    expect(JSON.parse(String(init?.body))).toEqual({ source: 'a/b', count: 4 });
  });
  it('ignores inactive GET bodies and rejects unsupported methods', async () => {
    const mock = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue({ ok: true, text: async () => '{}' } as Response);
    await apiRequest(
      rule,
      { url: 'https://example.com/search', bodyType: 'json', body: '@missing' },
      {},
    );
    expect(mock.mock.calls[0][1]?.body).toBeUndefined();
    await expect(
      apiRequest(rule, { url: 'https://example.com', method: 'DELETE' }, {}),
    ).rejects.toThrow('仅支持 GET/POST，当前为 DELETE');
  });
  it('uses Source site defaults and explicit API headers instead of playback-only headers', async () => {
    jest.spyOn(Math, 'random').mockReturnValue(0);
    const mock = jest.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      text: async () => '{"2":"two","1":"one"}',
    } as Response);
    const data = await apiRequest(
      { ...rule, userAgent: 'Playback/1', referer: 'https://playback.test' },
      { url: 'https://example.com/api', headers: { 'X-Keyword': '@keyword' } },
      { keyword: 'fixture' },
    );
    const headers = mock.mock.calls[0][1]!.headers as Record<string, string>;
    expect(headers.referer).toBe('https://example.com//');
    expect(headers['user-agent']).toContain('Chrome/141.0.0.0');
    expect(headers['Accept-Language']).toBe('zh-CN,zh;q=0.9');
    expect(headers['X-Keyword']).toBe('fixture');
    expect(jsonPath(data, '$[*]')).toEqual(['two', 'one']);
    await apiRequest(
      rule,
      {
        url: 'https://example.com/api',
        headers: { Referer: 'https://api.test', 'User-Agent': 'API/1' },
      },
      {},
    );
    const overridden = mock.mock.calls[1][1]!.headers as Record<string, string>;
    expect(overridden.Referer).toBe('https://api.test');
    expect(overridden['User-Agent']).toBe('API/1');
    expect(
      Object.keys(overridden).filter(k => k.toLowerCase() === 'user-agent'),
    ).toHaveLength(1);
  });
  it('keeps the raw response for diagnostics and reports Source JSON decoder errors', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      text: async () => '{"data":]',
    } as Response);
    const raw = jest.fn();
    await expect(
      apiRequest(rule, { url: 'https://example.com/api' }, {}, undefined, raw),
    ).rejects.toThrow('API 响应不是有效 JSON: Unexpected character');
    expect(raw).toHaveBeenCalledWith('{"data":]');
  });
  it('parses nested roads, response captures, and zero/one-based episode variables', () => {
    const r = {
      ...rule,
      chapterApiConfig: {
        ...rule.chapterApiConfig,
        variables: { vid: '$.id' },
        episodePage: {
          url: '/play/@vid/@roadNumber/@episodeNumber',
          query: { raw: '@episodeUrl', zero: '@episodeIndex' },
        },
      },
    };
    const roads = parseApiChapters(
      {
        id: 'ab',
        data: {
          roads: [
            { name: '线路一', episodes: [{ name: '第一集', url: 'token/1' }] },
          ],
        },
      },
      r,
      'source-id',
    );
    expect(roads[0].data[0]).toBe(
      'https://example.com/play/ab/1/1?raw=token%2F1&zero=0',
    );
    expect(roads[0].identifier).toEqual(['第一集']);
  });
  it('parses source delimited response format without truncating dollar signs in URLs', () => {
    const r = {
      ...rule,
      chapterApiConfig: {
        ...rule.chapterApiConfig,
        format: 'delimited' as const,
        roadNamesPath: '$.names',
        roadEpisodesPath: '$.urls',
      },
    };
    expect(
      parseApiChapters(
        {
          names: '一$$$二',
          urls: '第1集$https://cdn.test/1?sig=$abc#第2集$/2$$$第1集$/a',
        },
        r,
        'id',
      ),
    ).toEqual([
      {
        name: '一',
        data: ['https://cdn.test/1?sig=$abc', 'https://example.com/2'],
        identifier: ['第1集', '第2集'],
      },
      { name: '二', data: ['https://example.com/a'], identifier: ['第1集'] },
    ]);
  });
  it('dispatches API and XPath stages independently', async () => {
    const searchStage = {
      search: jest.fn(async () => ({ pluginName: rule.name, data: [] })),
    };
    const roadStage = {
      fetchRoadHtml: jest.fn(async () => 'chapter body'),
      parseRoadTrace: jest.fn(() => ({
        roads: [
          {
            name: '播放线路1',
            data: ['https://example.com/play'],
            identifier: ['第1集'],
          },
        ],
        diagnostics: [],
      })),
    };
    const engine = new RuleEngine(searchStage as never, roadStage as never);
    jest.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      text: async () => '{"data":[{"name":"A","id":2}]}',
    } as Response);
    expect(
      (await engine.search({ ...rule, chapterMode: 'xpath' }, 'test')).data[0]
        .src,
    ).toBe('2');
    await engine.fetchRoads({ ...rule, chapterMode: 'xpath' }, '/x');
    expect(roadStage.fetchRoadHtml).toHaveBeenCalled();
    expect(roadStage.parseRoadTrace).toHaveBeenCalledWith(
      expect.anything(),
      'chapter body',
    );
    expect(searchStage.search).not.toHaveBeenCalled();
  });
  it('imports JSON arrays and wrapped/url-safe Kazumi links with failure reporting', () => {
    const json = JSON.stringify(pluginRuleToJson(rule));
    expect(
      parseRuleInput(`kazumi://${encodeURIComponent(base64(json))}`).rules,
    ).toHaveLength(1);
    const result = parseRuleInput(`[${json},${json},null]`);
    expect(result.rules).toHaveLength(1);
    expect(result.duplicates).toBe(1);
    expect(result.failures).toHaveLength(1);
  });
});
