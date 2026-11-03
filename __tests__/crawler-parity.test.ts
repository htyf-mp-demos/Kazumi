import { parsePluginRule } from '@/collector/models/plugin-rule';
import { SearchStage } from '@/collector/engine/search-stage';
import { RoadStage, resolveRuleUrl } from '@/collector/engine/road-stage';
import { HttpClient, HttpResponseError } from '@/collector/http/http-client';
import {
  parseApiChapterTrace,
  parseApiSearchTrace,
  parseApiSearch,
} from '@/collector/engine/api-stage';
const base = parsePluginRule({
  name: 'parity',
  baseURL: 'https://example.com/',
  searchURL: 'https://example.com/?q=@keyword',
  searchList: '//li',
  searchName: '//a',
  searchResult: '//a',
  chapterRoads: '//ul',
  chapterResult: '//li/a',
});
afterEach(() => jest.restoreAllMocks());
// Expected semantics are taken from source test/episode_url_test.dart and test/api_rule_engine_test.dart.
it.each([
  [
    'https://example.com',
    'http://example.com/play/1///?',
    'https://example.com/play/1',
  ],
  [
    'http://example.com',
    'https://example.com/play/1/',
    'http://example.com/play/1',
  ],
  [
    'https://example.com',
    'http://example.com:8080/a/',
    'http://example.com:8080/a',
  ],
  [
    'https://example.com',
    '//cdn.test/a/?x=1#part',
    'https://cdn.test/a?x=1#part',
  ],
  ['', '  /play/1  ', '/play/1'],
  ['https://example.com', '   ', ''],
])(
  'matches Flutter episode identity normalization: %s %s',
  (root, raw, expected) => {
    const result = resolveRuleUrl(root, raw);
    expect(result).toBe(expected);
    expect(resolveRuleUrl(root, result)).toBe(result);
  },
);
it('repairs omitted HTML tags, decodes entities and keeps diagnostics/fragments aligned with valid results', () => {
  const trace = new SearchStage().parseSearchTrace(
    base,
    '<ul><li><a href="/a"> A &amp; B <li><a>No URL<li><a href="/c">C</ul>',
  );
  expect(trace.response.data).toEqual([
    { name: 'A & B', src: '/a' },
    { name: 'C', src: '/c' },
  ]);
  expect(trace.diagnostics).toHaveLength(1);
  expect(trace.fragments).toHaveLength(2);
  expect(trace.fragments[1]).toContain('/c');
});
it('retains original episode index for fallback titles and gapless road names', () => {
  const stage = new RoadStage();
  const parsed = stage.parseRoadTrace(
    base,
    '<ul><li><a>bad</a></ul><ul><li><a>missing</a><li><a href="/2"></a></ul>',
  );
  expect(parsed.roads).toEqual([
    {
      name: '播放线路1',
      data: ['https://example.com/2'],
      identifier: ['第2集'],
    },
  ]);
  expect(parsed.diagnostics).toHaveLength(3);
  const api = {
    ...base,
    chapterApiConfig: {
      request: { url: 'https://example.com' },
      roadNamePath: '',
      episodeUrlPath: '',
      episodePage: { url: '/play', query: { source: '@roadIndex' } },
    },
  };
  expect(
    parseApiChapterTrace(
      {
        data: { roads: [{ episodes: [] }, { episodes: [{ name: '第1集' }] }] },
      },
      api,
      'id',
    ).roads,
  ).toEqual([
    {
      name: '播放线路1',
      data: ['https://example.com/play?source=1'],
      identifier: ['第1集'],
    },
  ]);
});
it('validates API relative paths before mapping an empty response and trims source text', () => {
  const api = {
    ...base,
    searchApiConfig: {
      request: { url: 'https://example.com' },
      namePath: '$..name',
    },
  };
  expect(() => parseApiSearch({ data: [] }, api)).toThrow('JSONPath');
  const parsed = parseApiSearchTrace(
    {
      data: [
        { name: '  A  ', url: ' 42 ' },
        { name: '  ', url: 'bad' },
      ],
    },
    { ...api, searchApiConfig: { request: { url: 'https://example.com' } } },
  );
  expect(parsed.response.data).toEqual([{ name: 'A', src: '42' }]);
  expect(parsed.diagnostics).toHaveLength(1);
});
it('reports malformed delimited chapters and gives surviving unnamed roads consecutive labels', () => {
  const rule = {
    ...base,
    chapterApiConfig: {
      request: { url: 'https://example.com' },
      format: 'delimited' as const,
      roadNamesPath: '$.names',
      roadEpisodesPath: '$.episodes',
    },
  };
  const parsed = parseApiChapterTrace(
    { names: '$$$', episodes: 'bad$$$  $ /2  #missing' },
    rule,
    'id',
  );
  expect(parsed.roads).toEqual([
    {
      name: '播放线路1',
      data: ['https://example.com/2'],
      identifier: ['第1集'],
    },
  ]);
  expect(parsed.diagnostics).toHaveLength(3);
});
it.each([403, 429, 503])(
  'recognizes an HTTP %i configured challenge response instead of returning a generic network failure',
  async status => {
    const r = {
      ...base,
      antiCrawlerConfig: {
        ...base.antiCrawlerConfig,
        enabled: true,
        captchaDetectType: 2,
        captchaDetectValue: 'verify please',
      },
    };
    const http = new HttpClient();
    jest
      .spyOn(http, 'getText')
      .mockRejectedValue(
        new HttpResponseError(
          r.searchURL,
          status,
          'verify please',
          new Headers(),
        ),
      );
    await expect(
      new SearchStage(http).search(r, 'x', { shouldRethrow: true }),
    ).rejects.toMatchObject({ name: 'CaptchaRequiredError' });
  },
);
it('recognizes cf-mitigated even with an empty body and propagates user cancellation', async () => {
  const r = {
    ...base,
    antiCrawlerConfig: { ...base.antiCrawlerConfig, enabled: true },
  };
  const http = new HttpClient();
  jest
    .spyOn(http, 'getText')
    .mockRejectedValue(
      new HttpResponseError(
        r.searchURL,
        403,
        '',
        new Headers({ 'cf-mitigated': 'challenge' }),
      ),
    );
  await expect(
    new SearchStage(http).search(r, 'x', { shouldRethrow: true }),
  ).rejects.toMatchObject({ name: 'CaptchaRequiredError' });
  const controller = new AbortController();
  controller.abort();
  await expect(
    new SearchStage(http).search(r, 'x', {
      signal: controller.signal,
      shouldRethrow: true,
    }),
  ).rejects.toBeDefined();
});
it('retains Source partial-token XPath acceptance and distinguishes empty results', () => {
  const stage = new SearchStage();
  expect(
    stage.parseSearchHtml(
      { ...base, searchName: '//a[' },
      '<li><a href="/a">A</a>',
    ).data,
  ).toEqual([{ name: 'A', src: '/a' }]);
  expect(() => stage.parseSearchHtml(base, '<p>No items</p>')).toThrow(
    'NoResultError',
  );
});

it('keeps verification User-Agent bound to a rule and uses it with matched cookies on retry', async () => {
  const { CookieStore } = require('@/collector/http/cookie-store');
  const jar = new CookieStore();
  jar.saveFromDocumentCookie(
    'parity',
    'https://example.com/verify',
    'clearance=ok',
    'Verified/1.0',
  );
  expect(jar.getUserAgent('parity', 'https://example.com/search')).toBe(
    'Verified/1.0',
  );
  expect(jar.getUserAgent('other', 'https://example.com')).toBeUndefined();
  expect(jar.getUserAgent('parity', 'https://another.test')).toBe(
    'Verified/1.0',
  );
  const http = new HttpClient();
  const get = jest
    .spyOn(http, 'getText')
    .mockResolvedValue({ status: 200, text: '<li><a href="/a">A</a></li>' });
  await new SearchStage(http, jar).search(base, 'x', { shouldRethrow: true });
  expect(get.mock.calls[0][1]).toMatchObject({
    'user-agent': 'Verified/1.0',
    Cookie: 'clearance=ok',
  });
});
it('keeps harvested HTML explicit to its root owner and always performs an ordinary search', async () => {
  const { RuleEngine } = require('@/collector/engine/rule-engine');
  const stage = new SearchStage();
  const fetchHtml = jest
    .spyOn(stage, 'fetchSearchHtml')
    .mockResolvedValue('<li><a href="/network">Network</a>');
  const engine = new RuleEngine(stage);
  expect(
    engine.tryParseHarvestedSearch(base, '<li><a href="/verified">Verified</a>')
      ?.data[0].src,
  ).toBe('/verified');
  expect(fetchHtml).not.toHaveBeenCalled();
  expect((await engine.search(base, 'x')).data[0].src).toBe('/network');
  expect(fetchHtml).toHaveBeenCalledTimes(1);
  expect(
    engine.tryParseHarvestedSearch(
      { ...base, usePost: true },
      '<li><a href="/a">A</a>',
    ),
  ).toBeNull();
});
