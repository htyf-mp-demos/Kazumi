import wireCases from '../test-support/source-xpath137/wire-cases.json';
import wireResults from '../test-support/source-xpath137/wire-results.json';
import uriCases from '../test-support/source-xpath137/cases.json';
import uriResults from '../test-support/source-xpath137/results.json';
import { HttpClient, HttpResponseError } from '@/collector/http/http-client';
import { SearchStage } from '@/collector/engine/search-stage';
import { RoadStage } from '@/collector/engine/road-stage';
import { apiRequest } from '@/collector/engine/api-stage';
import { createEmptyPluginRule } from '@/collector/models/plugin-rule';
import { CookieStore, globalCookieStore } from '@/collector/http/cookie-store';
const expected = new Map(wireResults.map(c => [c.id, c]));
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
  globalCookieStore.clear('fixture');
});
it.each(wireCases)(
  'matches actual Source XPath/executor/site-client and Dio request/error pipeline: $id',
  async c => {
    const rule = {
      ...createEmptyPluginRule(),
      name: 'fixture',
      baseUrl: c.baseUrl,
      referer: 'https://playback-only.test',
      userAgent: 'Playback/only',
      searchURL: c.url ?? '',
      usePost: c.usePost ?? false,
    };
    const jar = c.kind === 'api' ? globalCookieStore : new CookieStore();
    if (c.cookies)
      jar.saveFromDocumentCookie(
        'fixture',
        'https://fixture.test',
        Object.entries(c.cookies)
          .map(([k, v]) => `${k}=${v}`)
          .join('; '),
        c.agent,
      );
    const status = c.status ?? 200,
      response = c.response ?? (c.kind === 'api' ? '{}' : '<ok/>');
    const fetch = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue({
        ok: status >= 200 && status < 300,
        status,
        headers: new Headers(
          c.responseHeaders
            ? Object.fromEntries(
                Object.entries(c.responseHeaders).map(([k, v]) => [
                  k,
                  v.join(', '),
                ]),
              )
            : {},
        ),
        text: async () => response,
      } as Response);
    const ref = expected.get(c.id)!;
    let error: unknown;
    try {
      if (c.kind === 'search')
        await new SearchStage(new HttpClient(), jar).fetchSearchHtml(
          rule,
          c.keyword!,
        );
      else if (c.kind === 'chapter')
        await new RoadStage(new HttpClient(), jar).fetchRoadHtml(rule, c.raw!);
      else await apiRequest(rule, { url: c.url!, headers: c.headers }, {});
    } catch (e) {
      error = e;
    }
    const [url, init] = fetch.mock.calls[0];
    const headers = Object.fromEntries(
      [...new Headers(init?.headers)].filter(
        ([k]) =>
          !['user-agent', 'accept-language', 'content-length'].includes(k),
      ),
    );
    const wanted = ref.request!;
    expect({
      url,
      method: init?.method,
      body: init?.body ?? '',
      headers,
    }).toEqual({
      url: wanted.url,
      method: wanted.method,
      body: wanted.body,
      headers: Object.fromEntries(
        Object.entries(wanted.headers).filter(
          ([k]) =>
            !['user-agent', 'accept-language', 'content-length'].includes(k),
        ),
      ),
    });
    if (c.agent && c.kind === 'search')
      expect(new Headers(init?.headers).get('user-agent')).toBe(c.agent);
    if ('error' in ref) {
      expect(error).toBeInstanceOf(HttpResponseError);
      const e = error as HttpResponseError;
      expect({
        text: String(e),
        type: e.type,
        statusCode: e.statusCode,
        body: e.body,
      }).toEqual(ref.error);
      expect(e.rawError.response.data).toBe(response);
    } else expect(error).toBeUndefined();
  },
);

const keywords = uriCases.filter(
  c =>
    c.op === 'search' &&
    c.url === 'https://example.test/search?q=@keyword' &&
    !c.usePost,
);
const uriExpected = new Map(uriResults.map(c => [c.id, c]));
it.each(keywords)(
  'matches Source query UTF8/form escaping for actual VM keyword case $id',
  async c => {
    const http = new HttpClient(),
      get = jest
        .spyOn(http, 'getText')
        .mockResolvedValue({ text: '', status: 200 });
    await new SearchStage(http, new CookieStore()).fetchSearchHtml(
      {
        ...createEmptyPluginRule(),
        name: 'r',
        baseUrl: 'https://base.test/',
        referer: 'https://wrong.test',
        searchURL: c.url!,
      },
      c.keyword!,
    );
    const ref = uriExpected.get(c.id)!;
    expect(
      'value' in ref &&
        typeof ref.value === 'object' &&
        ref.value &&
        'url' in ref.value
        ? ref.value.url
        : null,
    ).toBe(get.mock.calls[0][0]);
    expect(get.mock.calls[0][1]).toEqual({ referer: 'https://base.test//' });
  },
);
it.each(['fetch', 'body'])(
  'cancels ignored native %s abort without late publication and clears its timer',
  async phase => {
    jest.useFakeTimers();
    const control = new AbortController();
    let finish!: (v: any) => void;
    const deferred = new Promise<any>(resolve => {
      finish = resolve;
    });
    const text = jest.fn(() =>
      phase === 'body' ? deferred : Promise.resolve('late'),
    );
    const fetch = jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(() =>
        phase === 'fetch'
          ? deferred
          : Promise.resolve({
              ok: true,
              status: 200,
              text,
            } as unknown as Response),
      );
    const result = new HttpClient()
      .getText('https://fixture.test', {}, control.signal)
      .then(
        () => false,
        () => true,
      );
    for (let i = 0; i < 6; i++) await Promise.resolve();
    control.abort();
    expect(await result).toBe(true);
    expect(jest.getTimerCount()).toBe(0);
    finish(phase === 'fetch' ? { ok: true, status: 200, text } : 'late');
    for (let i = 0; i < 4; i++) await Promise.resolve();
    expect(fetch).toHaveBeenCalledTimes(1);
    if (phase === 'fetch') expect(text).not.toHaveBeenCalled();
  },
);
it('does not start a native request after owner cancellation', async () => {
  const control = new AbortController();
  control.abort();
  const fetch = jest.spyOn(globalThis, 'fetch');
  await expect(
    new HttpClient().postFormText(
      'https://fixture.test',
      { x: '1' },
      {},
      control.signal,
    ),
  ).rejects.toBeDefined();
  expect(fetch).not.toHaveBeenCalled();
});
it('never retries a native failure with a different verification fingerprint', async () => {
  const error = new TypeError('Network request failed');
  const fetch = jest.spyOn(globalThis, 'fetch').mockRejectedValue(error);
  await expect(
    new HttpClient().getText('https://fixture.test', {
      'User-Agent': 'Verified/137',
      Cookie: 'a=1',
    }),
  ).rejects.toBe(error);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(new Headers(fetch.mock.calls[0][1]?.headers).get('user-agent')).toBe(
    'Verified/137',
  );
});
