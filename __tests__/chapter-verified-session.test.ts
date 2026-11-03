import { RuleEngine } from '@/collector/engine/rule-engine';
import { RoadStage } from '@/collector/engine/road-stage';
import { SearchStage } from '@/collector/engine/search-stage';
import { CookieStore } from '@/collector/http/cookie-store';
import { HttpClient, HttpResponseError } from '@/collector/http/http-client';
import { parsePluginRule } from '@/collector/models/plugin-rule';
import { Buffer } from 'buffer';

const rule = parsePluginRule({
  name: 'verified-chapters',
  baseURL: 'https://example.test',
  chapterRoads: '//ul',
  chapterResult: './/a',
  antiCrawlerConfig: {
    enabled: true,
    captchaDetectType: 2,
    captchaDetectValue: 'verify please',
  },
});
const html = '<ul><li><a href="/episode/1">Episode 1</a></li></ul>';
const challenge = '<html>verify please</html>';
afterEach(() => jest.restoreAllMocks());

test.each([200, 403])(
  'recovers a verified chapter from an HTTP %i challenge',
  async status => {
    const jar = new CookieStore();
    jar.saveFromDocumentCookie(
      rule.name,
      'https://example.test/verify',
      'session=ok',
      'VerifiedAgent',
    );
    const http = new HttpClient();
    const get = jest
      .spyOn(http, 'getText')
      .mockImplementation(async (url, headers) => {
        if (headers?.Cookie === 'session=ok')
          return { status: 200, text: html };
        if (status === 200) return { status, text: challenge };
        throw new HttpResponseError(url, status, challenge, new Headers());
      });
    const engine = new RuleEngine(
      new SearchStage(http, jar),
      new RoadStage(http, jar),
      jar,
    );
    const result = await engine.traceRoads(rule, '/detail');
    expect(result.roads[0].data).toEqual(['https://example.test/episode/1']);
    expect(get).toHaveBeenCalledTimes(2);
    expect(get.mock.calls[0][1]).toEqual({ referer: 'https://example.test/' });
    expect(get.mock.calls[1][1]).toEqual({
      referer: 'https://example.test/',
      Cookie: 'session=ok',
      'user-agent': 'VerifiedAgent',
    });
  },
);

test('does not send another rule or domain’s cookies on a challenge', async () => {
  const jar = new CookieStore();
  jar.saveFromDocumentCookie(
    'another-rule',
    'https://example.test',
    'other=1',
    'Other',
  );
  jar.saveFromDocumentCookie(
    rule.name,
    'https://unrelated.test',
    'private=1',
    'Unrelated',
  );
  const http = new HttpClient();
  const get = jest
    .spyOn(http, 'getText')
    .mockResolvedValue({ status: 200, text: challenge });
  expect(await new RoadStage(http, jar).fetchRoadHtml(rule, '/detail')).toBe(
    challenge,
  );
  expect(get).toHaveBeenCalledTimes(1);
});

test('does not retry a non-challenge failure', async () => {
  const jar = new CookieStore();
  jar.saveFromDocumentCookie(
    rule.name,
    'https://example.test',
    'session=ok',
    'VerifiedAgent',
  );
  const http = new HttpClient();
  const failure = new HttpResponseError(
    'https://example.test/detail',
    500,
    'server error',
    new Headers(),
  );
  const get = jest.spyOn(http, 'getText').mockRejectedValue(failure);
  await expect(
    new RoadStage(http, jar).fetchRoadHtml(rule, '/detail'),
  ).rejects.toBe(failure);
  expect(get).toHaveBeenCalledTimes(1);
});

test('does not mistake a valid chapter page mentioning the challenge text for a verification page', async () => {
  const jar = new CookieStore();
  jar.saveFromDocumentCookie(
    rule.name,
    'https://example.test',
    'session=ok',
    'VerifiedAgent',
  );
  const http = new HttpClient();
  const get = jest
    .spyOn(http, 'getText')
    .mockResolvedValue({ status: 200, text: `${html}<p>verify please</p>` });
  const engine = new RuleEngine(
    new SearchStage(http, jar),
    new RoadStage(http, jar),
    jar,
  );
  expect((await engine.traceRoads(rule, '/detail')).roads[0].data).toEqual([
    'https://example.test/episode/1',
  ]);
  expect(get).toHaveBeenCalledTimes(1);
});

test('does not retry a challenge after cancellation', async () => {
  const jar = new CookieStore();
  jar.saveFromDocumentCookie(
    rule.name,
    'https://example.test',
    'session=ok',
    'VerifiedAgent',
  );
  const http = new HttpClient();
  const abort = new AbortController();
  const get = jest.spyOn(http, 'getText').mockImplementation(async () => {
    abort.abort();
    return { status: 200, text: challenge };
  });
  await expect(
    new RoadStage(http, jar).fetchRoadHtml(rule, '/detail', abort.signal),
  ).rejects.toMatchObject({ type: 'cancel' });
  expect(get).toHaveBeenCalledTimes(1);
});

test('recovers an empty challenge signalled by HTTP headers', async () => {
  const jar = new CookieStore();
  jar.saveFromDocumentCookie(rule.name, 'https://example.test', 'session=ok');
  const http = new HttpClient();
  const get = jest
    .spyOn(http, 'getText')
    .mockRejectedValueOnce(
      new HttpResponseError(
        'https://example.test/detail',
        403,
        '',
        new Headers({ 'cf-mitigated': 'challenge' }),
      ),
    )
    .mockResolvedValueOnce({ status: 200, text: html });
  expect(await new RoadStage(http, jar).fetchRoadHtml(rule, '/detail')).toBe(
    html,
  );
  expect(get).toHaveBeenCalledTimes(2);
});

test('passes the verified session through the HTTP transport into chapter parsing', async () => {
  const jar = new CookieStore();
  jar.saveFromDocumentCookie(
    rule.name,
    'https://example.test/verify',
    'session=ok',
    'VerifiedAgent',
  );
  const request = jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async (_url, init) => {
      const authorized =
        new Headers(init?.headers).get('cookie') === 'session=ok';
      return {
        ok: authorized,
        status: authorized ? 200 : 403,
        headers: new Headers(),
        text: async () => (authorized ? html : challenge),
      } as Response;
    });
  const http = new HttpClient();
  const engine = new RuleEngine(
    new SearchStage(http, jar),
    new RoadStage(http, jar),
    jar,
  );
  expect(
    (await engine.traceRoads(rule, '/detail')).roads[0].identifier,
  ).toEqual(['Episode1']);
  expect(request).toHaveBeenCalledTimes(2);
  expect(new Headers(request.mock.calls[1][1]?.headers).get('user-agent')).toBe(
    'VerifiedAgent',
  );
});

test('propagates a failed recovery without repeated attempts', async () => {
  const jar = new CookieStore();
  jar.saveFromDocumentCookie(
    rule.name,
    'https://example.test',
    'session=expired',
  );
  const http = new HttpClient();
  const first = new HttpResponseError(
    'https://example.test/detail',
    403,
    challenge,
    new Headers(),
  );
  const second = new HttpResponseError(
    'https://example.test/detail',
    403,
    challenge,
    new Headers(),
  );
  const get = jest
    .spyOn(http, 'getText')
    .mockRejectedValueOnce(first)
    .mockRejectedValueOnce(second);
  await expect(
    new RoadStage(http, jar).fetchRoadHtml(rule, '/detail'),
  ).rejects.toBe(second);
  expect(get).toHaveBeenCalledTimes(2);
});

test('recovers verified chapters through the React Native XHR transport', async () => {
  const originalXhr = globalThis.XMLHttpRequest;
  const requests: Array<Record<string, string>> = [];
  class FixtureXhr {
    readyState = 0;
    status = 0;
    responseType = '';
    response: ArrayBuffer = new ArrayBuffer(0);
    timeout = 0;
    withCredentials = false;
    headers: Record<string, string> = {};
    onload: (() => void) | null = null;
    onreadystatechange: (() => void) | null = null;
    open() {}
    setRequestHeader(name: string, value: string) {
      this.headers[name.toLowerCase()] = value;
    }
    getAllResponseHeaders() {
      return '';
    }
    abort() {}
    send() {
      requests.push(this.headers);
      const verified = this.headers.cookie === 'session=ok';
      this.status = verified ? 200 : 403;
      this.readyState = 2;
      this.onreadystatechange?.();
      this.response = Uint8Array.from(
        Buffer.from(verified ? html : challenge),
      ).buffer;
      this.onload?.();
    }
  }
  try {
    globalThis.XMLHttpRequest = FixtureXhr as never;
    const jar = new CookieStore();
    jar.saveFromDocumentCookie(
      rule.name,
      'https://example.test/verify',
      'session=ok',
      'VerifiedAgent',
    );
    const http = new HttpClient();
    const engine = new RuleEngine(
      new SearchStage(http, jar),
      new RoadStage(http, jar),
      jar,
    );
    expect((await engine.traceRoads(rule, '/detail')).roads[0].data).toEqual([
      'https://example.test/episode/1',
    ]);
    expect(requests).toHaveLength(2);
    expect(requests[0].cookie).toBeUndefined();
    expect(requests[1]).toMatchObject({
      cookie: 'session=ok',
      'user-agent': 'VerifiedAgent',
    });
  } finally {
    globalThis.XMLHttpRequest = originalXhr;
  }
});
