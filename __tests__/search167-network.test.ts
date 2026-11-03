import {
  fetchSourceSearchPage,
  fetchFromMirrors,
} from '@/services/bangumi-api';
import { SourceSearchSession } from '@/services/source-search-session';
import { sourceSearchParse } from '@/utils/source-search';
import { useSettingsStore } from '@/stores/settings-store';
import type { SourceSearchSnapshot } from '@/services/source-search-session';
jest.mock('@/services/logger', () => ({ log: jest.fn() }));
const capturedOfficial = require('../test-support/source-search167/official-search.json');
const capturedMirror = require('../test-support/source-search167/mirror-401.json');
const oldFetch = globalThis.fetch;
const respond = (data: unknown, status = 200) =>
  ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => data,
  }) as Response;
beforeEach(() => useSettingsStore.getState().reset());
afterEach(() => {
  globalThis.fetch = oldFetch;
  useSettingsStore.getState().reset();
});
test('default-settings actual search session finds captured public titles instead of failing mirror signature validation', async () => {
  const request = jest.fn(async (url: RequestInfo | URL) =>
    String(url).startsWith('https://api.kazumi.fyi/')
      ? respond(capturedMirror, 401)
      : respond(capturedOfficial),
  );
  globalThis.fetch = request;
  const snapshots: SourceSearchSnapshot[] = [];
  const session = new SourceSearchSession({
    page: fetchSourceSearchPage,
    subject: async () => null,
    history: async () => {},
    publish: next => snapshots.push(next),
  });
  await session.search('海贼王', 'init');
  expect(snapshots.at(-1)).toMatchObject({
    loading: false,
    failed: false,
    offset: 20,
  });
  expect(snapshots.at(-1)?.items).toHaveLength(20);
  expect(request).toHaveBeenCalledTimes(1);
  expect(request.mock.calls[0][0]).toBe(
    'https://api.bgm.tv/v0/search/subjects?limit=20&offset=0',
  );
  expect(useSettingsStore.getState().settings.bangumiAcceleration).toBe(
    'mirror',
  );
});
test('ordinary public mirror data continues using the selected mirror', async () => {
  const request = jest.fn(async (_url: RequestInfo | URL) =>
    respond({ data: [] }),
  );
  globalThis.fetch = request;
  await fetchFromMirrors(
    [{ url: 'https://api.kazumi.fyi', headers: {} }],
    '/p1/trending/subjects?type=2',
  );
  expect(request.mock.calls[0][0]).toBe(
    'https://api.kazumi.fyi/p1/trending/subjects?type=2',
  );
});
test.each([
  ['/p1/subjects/10380/comments?limit=20', 'GET', 'https://next.bgm.tv'],
  ['/p1/episodes/1/comments?limit=20', 'GET', 'https://next.bgm.tv'],
  ['/p1/characters/1/comments?limit=20', 'GET', 'https://next.bgm.tv'],
  ['/v0/search/subjects?limit=20&offset=40', 'POST', 'https://api.bgm.tv'],
])(
  'routes Source protected public request %s to its official API without an account token',
  async (path, method, origin) => {
    const request = jest.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        respond({ data: [] }),
    );
    globalThis.fetch = request;
    useSettingsStore.getState().set('bangumiAccessToken', 'private-test-token');
    const init = {
      method,
      body: method === 'POST' ? '{"keyword":"中文"}' : undefined,
      headers: { 'Content-Type': 'application/json' },
    };
    await fetchFromMirrors(
      [{ url: 'https://api.kazumi.fyi', headers: {} }],
      path,
      init,
    );
    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0][0]).toBe(origin + path);
    expect(request.mock.calls[0][1]).toMatchObject(init);
    expect(request.mock.calls[0][1]?.headers).not.toHaveProperty(
      'Authorization',
    );
  },
);
test('an unrelated custom endpoint is never silently rerouted', async () => {
  const request = jest.fn(async (_url: RequestInfo | URL) =>
    respond({ data: [] }),
  );
  globalThis.fetch = request;
  await fetchFromMirrors(
    [{ url: 'https://custom.test', headers: {} }],
    '/v0/search/subjects',
    { method: 'POST' },
  );
  expect(request.mock.calls[0][0]).toBe(
    'https://custom.test/v0/search/subjects',
  );
});
test('actual request failure remains failed and an explicit retry recovers', async () => {
  const request = jest
    .fn(async () => respond(capturedOfficial))
    .mockRejectedValueOnce(new Error('offline'));
  globalThis.fetch = request;
  expect(await fetchSourceSearchPage(sourceSearchParse('海贼王'))).toBeNull();
  expect(
    (await fetchSourceSearchPage(sourceSearchParse('海贼王')))?.items,
  ).toHaveLength(20);
});

const policyCases: {
  id: string;
  method: string;
  url: string;
  mode: string;
  protected: boolean;
}[] = require('../test-support/source-search167/policy-cases.json');
const policyResults: {
  id: string;
  protected: boolean;
  signatureCalls: { method: string; path: string; body: string }[];
  authorizationPresent: boolean;
}[] = require('../test-support/source-search167/policy-results.json');
import { publicBangumiRequestUrl } from '@/services/bangumi-public-route';
test.each(policyCases)(
  'official route adaptation is limited to actual Source protected-mirror branch: $id',
  c => {
    const source = policyResults.find(row => row.id === c.id)!;
    expect(source.protected).toBe(c.protected);
    expect(source.authorizationPresent).toBe(false);
    expect(source.signatureCalls).toHaveLength(c.protected ? 1 : 0);
    if (c.protected)
      expect(source.signatureCalls[0]).toEqual({
        method: c.method,
        path: new URL(c.url).pathname,
        body: c.method === 'POST' ? '{"keyword":"海贼王"}' : '',
      });
    const original = new URL(c.url);
    const mapped =
      c.mode === 'mirror' &&
      ['api.bgm.tv', 'next.bgm.tv'].includes(original.hostname)
        ? 'https://api.kazumi.fyi' + original.pathname + original.search
        : c.url;
    const routed = publicBangumiRequestUrl(mapped, c.method);
    expect(routed).toBe(c.protected ? c.url : mapped);
  },
);

test('a malformed custom mirror still reaches the existing next-mirror fallback', async () => {
  const request = jest
    .fn(async (_url: RequestInfo | URL) => respond({ data: [] }))
    .mockRejectedValueOnce(new TypeError('Invalid URL'));
  globalThis.fetch = request;
  await fetchFromMirrors(
    [
      { url: 'invalid-base', headers: {} },
      { url: 'https://api.bgm.tv', headers: {} },
    ],
    '/v0/search/subjects',
    { method: 'POST' },
  );
  expect(request.mock.calls.map(row => row[0])).toEqual([
    'invalid-base/v0/search/subjects',
    'https://api.bgm.tv/v0/search/subjects',
  ]);
});
test('URL userinfo is never transferred to the official service by public routing', () => {
  const url =
    'https://fixture-user:fixture-password@api.kazumi.fyi/v0/search/subjects';
  expect(publicBangumiRequestUrl(url, 'POST')).toBe(url);
});
