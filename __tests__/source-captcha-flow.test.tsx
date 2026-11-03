import React from 'react';
import { SourceCaptchaFlow } from '@/services/source-captcha-flow';
import {
  SourceCaptchaVerificationService,
  type SourceCaptchaController,
} from '@/collector/captcha/source-captcha-service';
import {
  SourceCaptchaDialog,
  SourceAutomatedVerifyDialog,
  SourceVerificationCompleteDialog,
} from '@/components/SourceCaptchaDialogs';
import { sourceDialogRoutes } from '@/services/source-dialog-routes';
import { createEmptyPluginRule, parsePluginRule } from '@/collector/models/plugin-rule';
import { RuleEngine } from '@/collector/engine/rule-engine';
import { globalCookieStore } from '@/collector/http/cookie-store';
import { SourceSearchSession } from '@/services/source-search';
jest.mock('@/components/SourceCaptchaDialogs', () => ({
  SourceCaptchaDialog: () => null,
  SourceAutomatedVerifyDialog: () => null,
  SourceVerificationCompleteDialog: () => null,
}));
jest.mock('@/services/source-toast', () => ({ showSourceMessage: jest.fn() }));
jest.mock('@/services/logger', () => ({ log: jest.fn() }));
const pump = async () => {
  for (let i = 0; i < 80; i++) await Promise.resolve();
};
const deferred = <T,>() => {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>(yes => {
    resolve = yes;
  });
  return { promise, resolve };
};
function port() {
  let ready: ((value: boolean) => void) | undefined,
    gone: (() => void) | undefined;
  const events: string[] = [];
  const p: SourceCaptchaController = {
    initialized: fn => {
      ready = fn;
      return () => {
        ready = undefined;
      };
    },
    image: () => () => {},
    logs: () => () => {},
    disappeared: fn => {
      gone = fn;
      return () => {
        gone = undefined;
      };
    },
    init: async () => {
      ready?.(true);
    },
    loadPage: jest.fn(async () => {}),
    loadPageForButtonClick: jest.fn(async () => {}),
    loadPageForCustomScript: jest.fn(async () => {}),
    submitCaptchaInteract: jest.fn(async () => {}),
    getPageHtml: jest.fn(async () => {
      events.push('html');
      return '<ready/>';
    }),
    getCookieString: async () => {
      events.push('cookies');
      return 'clearance=x';
    },
    getUserAgent: async () => {
      events.push('ua');
      return 'UA';
    },
    unloadPage: async () => {
      events.push('unload');
    },
    dispose: () => {
      events.push('dispose');
    },
  };
  return { p, events, gone: () => gone?.() };
}
const rule = (kind = 1) => ({
  ...createEmptyPluginRule(),
  name: 'fixture',
  searchURL: 'https://fixture.test/?q=@keyword',
  antiCrawlerConfig: {
    ...createEmptyPluginRule().antiCrawlerConfig,
    enabled: true,
    captchaType: kind,
    captchaImage: '//img',
    captchaInput: '//input',
    captchaButton: '//button',
    captchaScript: 'return true;',
  },
});
const flows: SourceCaptchaFlow[] = [];
function setup() {
  const ports: ReturnType<typeof port>[] = [],
    verified = jest.fn(),
    cancelled = jest.fn(),
    saves = jest.fn();
  const flow = new SourceCaptchaFlow({
    verified,
    cancelled,
    service: () => {
      const value = port();
      ports.push(value);
      return new SourceCaptchaVerificationService({
        controller: () => value.p,
        saveCookies: saves,
      });
    },
  });
  flows.push(flow);
  return { flow, ports, verified, cancelled, saves };
}
const current = () =>
  sourceDialogRoutes.current!.content as React.ReactElement<any>;
beforeEach(() => jest.useFakeTimers());
afterEach(async () => {
  flows.splice(0).forEach(f => f.dispose());
  await pump();
  for (const entry of sourceDialogRoutes.getSnapshot())
    sourceDialogRoutes.navigationDisposed(entry.id);
  jest.useRealTimers();
});
it('opens the Source image root task and uses query-component encoding instead of URL-component encoding', async () => {
  const t = setup(),
    running = t.flow.start(rule(), "a b!'()*~");
  await pump();
  expect(current().type).toBe(SourceCaptchaDialog);
  await current().props.reload();
  expect(t.ports[0].p.loadPage).toHaveBeenCalledWith(
    'https://fixture.test/?q=a+b%21%27%28%29%2A~',
    '//img',
    '//input',
  );
  sourceDialogRoutes.back();
  await running;
  expect(t.cancelled).toHaveBeenCalledWith(
    expect.objectContaining({ name: 'fixture' }),
  );
  expect(t.verified).not.toHaveBeenCalled();
});

it.each([1, 2, 3] as const)(
  'opens the XPath POST search request for captcha type %s',
  async kind => {
    const t = setup();
    const plugin = {
      ...rule(kind),
      baseUrl: 'https://fixture.test',
      usePost: true,
      searchURL: 'https://fixture.test/search?q=@keyword&tag=one&tag=two',
    };
    const running = t.flow.start(plugin, 'a b');
    await pump();
    if (kind === 1) await current().props.reload();
    const expected = expect.objectContaining({
      method: 'POST',
      headers: expect.objectContaining({
        referer: 'https://fixture.test/',
        'Content-Type': 'application/x-www-form-urlencoded',
      }),
      body: 'q=a+b&tag=two',
    });
    const url = 'https://fixture.test/search?q=a+b&tag=one&tag=two';
    if (kind === 1)
      expect(t.ports[0].p.loadPage).toHaveBeenCalledWith(url, '//img', '//input', expected);
    else if (kind === 2)
      expect(t.ports[0].p.loadPageForButtonClick).toHaveBeenCalledWith(url, '//button', expected);
    else
      expect(t.ports[0].p.loadPageForCustomScript).toHaveBeenCalledWith(url, 'return true;', expected);
    sourceDialogRoutes.back();
    await running;
  },
);

it.each(['GET', 'POST'] as const)(
  'opens the actual API %s search request for custom-JavaScript verification',
  async method => {
    const t = setup(),
      plugin = rule(3),
      apiRule = {
        ...plugin,
        searchMode: 'api' as const,
        searchURL: '',
        searchApiConfig: {
          ...plugin.searchApiConfig,
          request: {
            url: 'https://fixture.test/search/@keyword',
            method,
            query: { q: '@keyword' },
            headers: { 'X-Rule': 'fixture' },
            bodyType: 'json' as const,
            body: { keyword: '@keyword' },
          },
        },
      },
      running = t.flow.start(apiRule, 'a b');
    await pump();
    expect(t.ports[0].p.loadPageForCustomScript).toHaveBeenCalledWith(
      'https://fixture.test/search/a%20b?q=a+b',
      'return true;',
      expect.objectContaining({
        method,
        headers: expect.objectContaining({ 'X-Rule': 'fixture' }),
        ...(method === 'POST' ? { body: '{"keyword":"a b"}' } : {}),
      }),
    );
    sourceDialogRoutes.back();
    await running;
  },
);

it.each([1, 2] as const)(
  'uses the API request for captcha type %s',
  async kind => {
    const t = setup(), plugin = rule(kind);
    const apiRule = {
      ...plugin,
      searchMode: 'api' as const,
      searchURL: '',
      searchApiConfig: {
        ...plugin.searchApiConfig,
        request: { url: 'https://fixture.test/search', query: { q: '@keyword' } },
      },
    };
    const running = t.flow.start(apiRule, 'keyword');
    await pump();
    if (kind === 1) await current().props.reload();
    const expected = expect.objectContaining({ method: 'GET' });
    if (kind === 1)
      expect(t.ports[0].p.loadPage).toHaveBeenCalledWith(
        'https://fixture.test/search?q=keyword', '//img', '//input', expected,
      );
    else
      expect(t.ports[0].p.loadPageForButtonClick).toHaveBeenCalledWith(
        'https://fixture.test/search?q=keyword', '//button', expected,
      );
    sourceDialogRoutes.back();
    await running;
  },
);
it('times out8seconds after accepted image submission and saves/unloads before cancel retry', async () => {
  const t = setup(),
    running = t.flow.start(rule(), 'x');
  await pump();
  await current().props.reload();
  await current().props.submit('code');
  await jest.advanceTimersByTimeAsync(7999);
  expect(t.cancelled).not.toHaveBeenCalled();
  await jest.advanceTimersByTimeAsync(1);
  await running;
  expect(t.ports[0].events).toEqual(['cookies', 'ua', 'unload', 'dispose']);
  expect(t.cancelled).toHaveBeenCalledTimes(1);
  expect(t.verified).not.toHaveBeenCalled();
});
it('stops the submission timer on finalizing rather than waiting for harvested HTML', async () => {
  const t = setup(),
    running = t.flow.start(rule(), 'x');
  await pump();
  await current().props.reload();
  const html = deferred<string>();
  jest
    .mocked(t.ports[0].p.getPageHtml)
    .mockImplementationOnce(() => html.promise);
  await current().props.submit('code');
  t.ports[0].gone();
  await pump();
  await jest.advanceTimersByTimeAsync(12000);
  expect(t.cancelled).not.toHaveBeenCalled();
  html.resolve('<late-ready/>');
  await running;
  expect(t.verified).toHaveBeenCalledWith(
    expect.objectContaining({ name: 'fixture' }),
    '<late-ready/>',
  );
  expect(t.saves).toHaveBeenCalledTimes(1);
});
it('user cancellation during harvesting shares cleanup and suppresses successful publication', async () => {
  const t = setup(),
    running = t.flow.start(rule(), 'x');
  await pump();
  await current().props.reload();
  const html = deferred<string>();
  jest.mocked(t.ports[0].p.getPageHtml).mockImplementationOnce(() => {
    t.ports[0].events.push('html');
    return html.promise;
  });
  await current().props.submit('code');
  t.ports[0].gone();
  await pump();
  sourceDialogRoutes.back();
  await pump();
  expect(t.cancelled).not.toHaveBeenCalled();
  html.resolve('<ready/>');
  await running;
  expect(t.ports[0].events).toEqual([
    'html',
    'cookies',
    'ua',
    'unload',
    'dispose',
  ]);
  expect(t.saves).toHaveBeenCalledTimes(1);
  expect(t.cancelled).toHaveBeenCalledTimes(1);
  expect(t.verified).not.toHaveBeenCalled();
});
it.each([2, 3])(
  'uses the Source automated flow for type%s without an invented image-submit timeout',
  async kind => {
    const t = setup(),
      running = t.flow.start(rule(kind), 'x');
    await pump();
    expect(current().type).toBe(SourceAutomatedVerifyDialog);
    expect(
      kind === 2
        ? t.ports[0].p.loadPageForButtonClick
        : t.ports[0].p.loadPageForCustomScript,
    ).toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(9000);
    expect(t.cancelled).not.toHaveBeenCalled();
    t.ports[0].gone();
    await running;
    expect(t.verified).toHaveBeenCalledWith(expect.anything(), '<ready/>');
  },
);
it('replacement/disposal cancels owners without invoking user-cancel retry or delivering stale verification', async () => {
  const t = setup(),
    first = t.flow.start(rule(), 'old');
  await pump();
  await current().props.reload();
  const second = t.flow.start(rule(3), 'new');
  await pump();
  await first;
  expect(t.cancelled).not.toHaveBeenCalled();
  t.flow.dispose();
  await second;
  expect(t.cancelled).not.toHaveBeenCalled();
  expect(t.verified).not.toHaveBeenCalled();
  expect(t.ports.every(p => p.events.at(-1) === 'dispose')).toBe(true);
});
it('completion choice finishes before invoking retry', async () => {
  const t = setup(),
    complete = jest.fn(),
    running = t.flow.showSuccess('fixture', complete);
  await pump();
  expect(current().type).toBe(SourceVerificationCompleteDialog);
  expect(complete).not.toHaveBeenCalled();
  current().props.onComplete();
  await running;
  expect(sourceDialogRoutes.current).toBeUndefined();
  expect(complete).toHaveBeenCalledTimes(1);
});

it('retries an API search with the verification cookie and user agent after the completion choice', async () => {
  const apiRule = parsePluginRule({
    name: 'api-verification-integration',
    baseURL: 'https://fixture.test',
    searchMode: 'api',
    searchApiConfig: {
      request: { url: 'https://fixture.test/search', query: { q: '@keyword' } },
    },
    antiCrawlerConfig: {
      enabled: true,
      captchaType: 3,
      captchaDetectType: 2,
      captchaDetectValue: 'verify please',
      captchaScript: 'return true;',
    },
  });
  const fakePort = port(),
    engine = new RuleEngine(),
    publish = jest.fn(),
    session = new SourceSearchSession(
      (r, keyword, signal) => engine.search(r, keyword, signal),
      publish,
      { markSearchValid: jest.fn() },
      jest.fn(),
    );
  const request = jest.spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce({
      ok: false, status: 403, headers: new Headers(),
      text: async () => '<html>verify please</html>',
    } as Response)
    .mockResolvedValueOnce({
      ok: true, status: 200, headers: new Headers(),
      text: async () => '{"data":[{"name":"Anime","url":"/anime"}]}',
    } as Response);
  let completion: Promise<unknown> | undefined;
  const flow = new SourceCaptchaFlow({
    verified: () => {
      completion = flow.showSuccess(apiRule.name, () => {
        void session.query(apiRule, 'Anime');
      });
    },
    cancelled: jest.fn(),
    service: () => new SourceCaptchaVerificationService({
      controller: () => fakePort.p,
      saveCookies: (name, url, cookie, agent) =>
        globalCookieStore.saveFromDocumentCookie(name, url, cookie, agent),
    }),
  });
  flows.push(flow);
  try {
    await session.query(apiRule, 'Anime');
    expect(publish.mock.lastCall?.[0].status).toBe('captcha');
    const running = flow.start(apiRule, 'Anime');
    await pump();
    expect(fakePort.p.loadPageForCustomScript).toHaveBeenCalledWith(
      'https://fixture.test/search?q=Anime',
      'return true;',
      expect.objectContaining({ method: 'GET' }),
    );
    fakePort.gone();
    await running;
    await pump();
    expect(request).toHaveBeenCalledTimes(1);
    expect(current().type).toBe(SourceVerificationCompleteDialog);
    current().props.onComplete();
    await completion;
    await pump();
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls[1][1]?.headers).toEqual(expect.objectContaining({
      Cookie: 'clearance=x', 'User-Agent': 'UA',
    }));
    expect(publish.mock.lastCall?.[0]).toMatchObject({
      status: 'success', response: { data: [{ name: 'Anime', src: '/anime' }] },
    });
  } finally {
    session.dispose();
    globalCookieStore.clear(apiRule.name);
    request.mockRestore();
  }
});

it('retries an XPath POST search after verification using the same form and saved session', async () => {
  const plugin = parsePluginRule({
    name: 'post-verification-integration', baseURL: 'https://fixture.test',
    usePost: true, searchURL: 'https://fixture.test/search?q=@keyword&tag=one&tag=two',
    searchList: '//li', searchName: './/a', searchResult: './/a',
    antiCrawlerConfig: { enabled: true, captchaType: 3, captchaDetectType: 2,
      captchaDetectValue: 'verify please', captchaScript: 'return true;' },
  });
  const fakePort = port(), engine = new RuleEngine(), publish = jest.fn();
  const session = new SourceSearchSession(
    (r, keyword, signal) => engine.search(r, keyword, signal), publish,
    { markSearchValid: jest.fn() }, jest.fn(),
  );
  const request = jest.spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce({ ok: false, status: 403, headers: new Headers(), text: async () => '<html>verify please</html>' } as Response)
    .mockResolvedValueOnce({ ok: true, status: 200, headers: new Headers(), text: async () => '<li><a href="/anime">Anime</a></li>' } as Response);
  let completion: Promise<unknown> | undefined;
  const flow = new SourceCaptchaFlow({
    verified: () => { completion = flow.showSuccess(plugin.name, () => { void session.query(plugin, 'a b'); }); },
    cancelled: jest.fn(),
    service: () => new SourceCaptchaVerificationService({
      controller: () => fakePort.p,
      saveCookies: (name, url, cookie, agent) => globalCookieStore.saveFromDocumentCookie(name, url, cookie, agent),
    }),
  });
  flows.push(flow);
  try {
    await session.query(plugin, 'a b');
    expect(publish.mock.lastCall?.[0].status).toBe('captcha');
    const running = flow.start(plugin, 'a b');
    await pump();
    const [url, , navigation] = jest.mocked(fakePort.p.loadPageForCustomScript).mock.calls[0];
    expect(url).toBe(request.mock.calls[0][0]);
    expect(navigation).toMatchObject({ method: 'POST', body: request.mock.calls[0][1]?.body });
    fakePort.gone();
    await running;
    await pump();
    current().props.onComplete();
    await completion;
    await pump();
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls[1][1]).toMatchObject({ method: 'POST', body: navigation?.body,
      headers: expect.objectContaining({ Cookie: 'clearance=x', 'user-agent': 'UA' }) });
    expect(publish.mock.lastCall?.[0]).toMatchObject({ status: 'success',
      response: { data: [{ name: 'Anime', src: '/anime' }] } });
  } finally {
    session.dispose();
    globalCookieStore.clear(plugin.name);
    request.mockRestore();
  }
});
