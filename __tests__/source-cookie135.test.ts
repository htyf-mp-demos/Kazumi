import cases from '../test-support/source-cookie135/cases.json';
import results from '../test-support/source-cookie135/results.json';
import { CookieStore, globalCookieStore } from '@/collector/http/cookie-store';
import { SearchStage } from '@/collector/engine/search-stage';
import { RoadStage } from '@/collector/engine/road-stage';
import { HttpClient } from '@/collector/http/http-client';
import { parsePluginRule } from '@/collector/models/plugin-rule';
import { apiRequest } from '@/collector/engine/api-stage';
import { storage } from '@/services/storage';

const expected = new Map(results.map(c => [c.id, c.reads]));
const rule = parsePluginRule({
  name: 'session135',
  baseURL: 'https://example.test',
  searchURL: 'https://sub.example.test/search?q=@keyword',
  userAgent: 'Playback/only',
  searchList: '//li',
  searchName: '//a',
  searchResult: '//a',
});
afterEach(() => {
  jest.restoreAllMocks();
  globalCookieStore.clear(rule.name);
});

it.each(cases)(
  'matches the actual Source CookieManager and cookie_jar4.0.9: $id',
  c => {
    const jar = new CookieStore();
    const reads: { header: string; ua: string | null }[] = [];
    for (const a of c.actions) {
      if (a.op === 'save')
        jar.saveFromDocumentCookie(
          a.rule!,
          a.url!,
          a.cookie!,
          a.ua ?? undefined,
        );
      else if (a.op === 'read')
        reads.push({
          header: jar.getCookieHeader(a.rule!, a.url!),
          ua: jar.getUserAgent(a.rule!) ?? null,
        });
      else if (a.op === 'restart') {
        const fresh = new CookieStore();
        reads.push({
          header: fresh.getCookieHeader('rule', 'https://example.test/search'),
          ua: fresh.getUserAgent('rule') ?? null,
        });
      }
    }
    expect(reads).toEqual(expected.get(c.id));
  },
);

it('XPath search uses the most recent rule UA with matching child-domain cookies', async () => {
  const jar = new CookieStore();
  jar.saveFromDocumentCookie(
    rule.name,
    'https://example.test/verify',
    'a=1',
    'First',
  );
  jar.saveFromDocumentCookie(
    rule.name,
    'https://unrelated.test/verify',
    '',
    'Latest',
  );
  const http = new HttpClient(),
    get = jest
      .spyOn(http, 'getText')
      .mockResolvedValue({ status: 200, text: '' });
  await new SearchStage(http, jar).fetchSearchHtml(rule, 'x');
  expect(get.mock.calls[0][1]).toMatchObject({
    Cookie: 'a=1',
    'user-agent': 'Latest',
  });
});
it('XPath search without matching cookies omits verified and playback-only UA', async () => {
  const jar = new CookieStore();
  jar.saveFromDocumentCookie(
    rule.name,
    'https://unrelated.test',
    'a=1',
    'Verified',
  );
  const http = new HttpClient(),
    get = jest
      .spyOn(http, 'getText')
      .mockResolvedValue({ status: 200, text: '' });
  await new SearchStage(http, jar).fetchSearchHtml(rule, 'x');
  expect(get.mock.calls[0][1]).toEqual({ referer: 'https://example.test/' });
});
it('XPath POST carries matched cookies and verification UA across scheme and port', async () => {
  const jar = new CookieStore();
  jar.saveFromDocumentCookie(
    rule.name,
    'http://example.test:111/verify',
    'a=1',
    'Verified',
  );
  const http = new HttpClient(),
    post = jest
      .spyOn(http, 'postFormText')
      .mockResolvedValue({ status: 200, text: '' });
  await new SearchStage(http, jar).fetchSearchHtml(
    { ...rule, usePost: true },
    'x',
  );
  expect(post.mock.calls[0][2]).toMatchObject({
    Cookie: 'a=1',
    'user-agent': 'Verified',
  });
});
it('XPath chapters never consult the verification jar or playback-only UA', async () => {
  const jar = new CookieStore();
  const cookies = jest.spyOn(jar, 'getCookieHeader').mockImplementation(() => {
    throw new Error('must not read');
  });
  const agent = jest.spyOn(jar, 'getUserAgent').mockImplementation(() => {
    throw new Error('must not read');
  });
  const http = new HttpClient(),
    get = jest
      .spyOn(http, 'getText')
      .mockResolvedValue({ status: 200, text: '' });
  await new RoadStage(http, jar).fetchRoadHtml(rule, '/detail/1');
  expect(cookies).not.toHaveBeenCalled();
  expect(agent).not.toHaveBeenCalled();
  expect(get.mock.calls[0][1]).toEqual({ referer: 'https://example.test/' });
});
it('API requests use matching cookies and override explicit UA with the latest rule verification UA', async () => {
  globalCookieStore.saveFromDocumentCookie(
    rule.name,
    'https://example.test',
    'a=1',
    'First',
  );
  globalCookieStore.saveFromDocumentCookie(
    rule.name,
    'https://other.test',
    '',
    'Latest',
  );
  const fetch = jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue({ ok: true, text: async () => '{}' } as Response);
  await apiRequest(
    rule,
    {
      url: 'https://sub.example.test/api',
      method: 'GET',
      headers: { 'User-Agent': 'Explicit' },
    },
    {},
  );
  const headers = new Headers(fetch.mock.calls[0][1]?.headers);
  expect(headers.get('cookie')).toBe('a=1');
  expect(headers.get('user-agent')).toBe('Latest');
});
it('API requests without matching cookies retain explicit UA', async () => {
  globalCookieStore.saveFromDocumentCookie(
    rule.name,
    'https://other.test',
    'a=1',
    'Verified',
  );
  const fetch = jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue({ ok: true, text: async () => '{}' } as Response);
  await apiRequest(
    rule,
    {
      url: 'https://sub.example.test/api',
      method: 'GET',
      headers: { 'User-Agent': 'Explicit' },
    },
    {},
  );
  const headers = new Headers(fetch.mock.calls[0][1]?.headers);
  expect(headers.get('cookie')).toBeNull();
  expect(headers.get('user-agent')).toBe('Explicit');
});
it('does not read/write migration persistence and a new app singleton begins empty', () => {
  const get = jest.spyOn(storage, 'getString'),
    set = jest.spyOn(storage, 'set'),
    remove = jest.spyOn(storage, 'remove');
  const jar = new CookieStore();
  jar.saveFromDocumentCookie('r', 'https://example.test', 'a=1', 'UA');
  jest.isolateModules(() => {
    const fresh: typeof import('@/collector/http/cookie-store') = require('@/collector/http/cookie-store');
    expect(
      fresh.globalCookieStore.getCookieHeader('r', 'https://example.test'),
    ).toBe('');
    expect(fresh.globalCookieStore.getUserAgent('r')).toBeUndefined();
  });
  expect(get).not.toHaveBeenCalled();
  expect(set).not.toHaveBeenCalled();
  expect(remove).not.toHaveBeenCalled();
});
it('clearing one rule preserves another rule session', () => {
  const jar = new CookieStore();
  jar.saveFromDocumentCookie('a', 'https://example.test', 'a=1', 'A');
  jar.saveFromDocumentCookie('b', 'https://example.test', 'b=2', 'B');
  jar.clear('a');
  expect(jar.hasCookies('a')).toBe(false);
  expect(jar.getUserAgent('a')).toBeUndefined();
  expect(jar.getCookieHeader('b', 'https://example.test')).toBe('b=2');
  expect(jar.getUserAgent('b')).toBe('B');
});
