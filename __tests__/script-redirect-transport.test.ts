import { createScriptRedirectTransport, type ScriptRedirectClient, type ScriptRedirectResponse } from '@/collector/script/script-redirect-transport';

const response = (url: string, status = 200, location?: string): ScriptRedirectResponse => ({
  url, status, redirected: false,
  headers: location ? [{ key: 'Location', value: location }] : [],
  bodyString: 'ok',
});
const input = { url: 'https://one.test/a', method: 'POST' as const, headers: {
  Authorization: 'secret', Cookie: 'session=one', 'Content-Type': 'application/json',
}, body: '{"q":1}' };

it('percent-encodes spaces in rule query values before authorizing and sending the request', async () => {
  const encoded = 'https://one.test/list?id=abc&d=%20&p=1';
  const client: ScriptRedirectClient = {
    request: jest.fn().mockResolvedValue(response(encoded)), cancelRequest: jest.fn(),
  };
  const authorize = jest.fn(async () => true);
  const run = createScriptRedirectTransport(client, { authorize });
  await expect(run({ url: 'https://one.test/list?id=abc&d= &p=1', method: 'GET', headers: {} },
    new AbortController().signal)).resolves.toMatchObject({ status: 200 });
  expect(authorize).toHaveBeenCalledWith(encoded, 'GET', {});
  expect(client.request).toHaveBeenCalledWith(expect.objectContaining({ url: encoded }));
});

it('preserves existing percent escapes while encoding spaces in a path', async () => {
  const encoded = 'https://one.test/a%20b?value=%2F&other=%20';
  const client: ScriptRedirectClient = {
    request: jest.fn().mockResolvedValue(response(encoded)), cancelRequest: jest.fn(),
  };
  const run = createScriptRedirectTransport(client, { authorize: async () => true });
  await run({ url: 'https://one.test/a b?value=%2F&other= ', method: 'GET', headers: {} },
    new AbortController().signal);
  expect(client.request).toHaveBeenCalledWith(expect.objectContaining({ url: encoded }));
});

it.each([
  'https://one .test/path',
  'https://one.test/path\nheader',
  'https://one.test\\@other.test/path',
  ' https://one.test/path',
  'https://user:pass@one.test/path',
])('rejects unsafe URL %s before authorization', async url => {
  const client: ScriptRedirectClient = { request: jest.fn(), cancelRequest: jest.fn() };
  const authorize = jest.fn(async () => true);
  const run = createScriptRedirectTransport(client, { authorize });
  await expect(run({ url, method: 'GET', headers: {} }, new AbortController().signal)).rejects.toThrow(/地址无效/);
  expect(authorize).not.toHaveBeenCalled();
  expect(client.request).not.toHaveBeenCalled();
});

it('encodes a space in a relative redirect before checking its target', async () => {
  const client: ScriptRedirectClient = {
    request: jest.fn().mockResolvedValueOnce(response(input.url, 302, '/next?q=a b'))
      .mockResolvedValueOnce(response('https://one.test/next?q=a%20b')),
    cancelRequest: jest.fn(),
  };
  const authorize = jest.fn(async () => true);
  const run = createScriptRedirectTransport(client, { authorize });
  await run(input, new AbortController().signal);
  expect(authorize).toHaveBeenNthCalledWith(2, 'https://one.test/next?q=a%20b', 'GET', {
    Authorization: 'secret', Cookie: 'session=one',
  });
});

it('authorizes every redirect before sending, omits shared cookies and removes credentials across origins', async () => {
  const client: ScriptRedirectClient = {
    request: jest.fn()
      .mockResolvedValueOnce(response(input.url, 302, 'https://two.test/final'))
      .mockResolvedValueOnce(response('https://two.test/final')),
    cancelRequest: jest.fn(),
  };
  const authorize = jest.fn(async () => true);
  const run = createScriptRedirectTransport(client, { authorize });
  expect(await run(input, new AbortController().signal)).toMatchObject({ status: 200 });
  expect(authorize).toHaveBeenNthCalledWith(2, 'https://two.test/final', 'GET', {});
  expect(client.request).toHaveBeenNthCalledWith(1, expect.objectContaining({
    url: input.url, method: 'POST', followRedirects: false, credentials: 'omit', body: input.body,
  }));
  expect(client.request).toHaveBeenNthCalledWith(2, expect.objectContaining({
    url: 'https://two.test/final', method: 'GET', headers: {}, followRedirects: false, credentials: 'omit',
  }));
  expect((client.request as jest.Mock).mock.calls[1][0]).not.toHaveProperty('body');
});

it('preserves method, body and same-origin headers across 307 and relative redirects', async () => {
  const client: ScriptRedirectClient = {
    request: jest.fn().mockResolvedValueOnce(response(input.url, 307, '/b?x=1'))
      .mockResolvedValueOnce(response('https://one.test/b?x=1')),
    cancelRequest: jest.fn(),
  };
  const run = createScriptRedirectTransport(client, { authorize: async () => true });
  await run(input, new AbortController().signal);
  expect(client.request).toHaveBeenNthCalledWith(2, expect.objectContaining({
    url: 'https://one.test/b?x=1', method: 'POST', headers: input.headers, body: input.body,
  }));
});

it('does not send a denied or non-HTTP redirect and bounds loops', async () => {
  const client: ScriptRedirectClient = {
    request: jest.fn().mockResolvedValue(response(input.url, 302, 'https://two.test/')),
    cancelRequest: jest.fn(),
  };
  const run = createScriptRedirectTransport(client, { authorize: async url => url === input.url });
  await expect(run(input, new AbortController().signal)).rejects.toThrow(/未获授权/);
  expect(client.request).toHaveBeenCalledTimes(1);
  (client.request as jest.Mock).mockResolvedValue(response(input.url, 302, 'file:///private/data'));
  await expect(run(input, new AbortController().signal)).rejects.toThrow(/地址无效/);
  expect(client.request).toHaveBeenCalledTimes(2);
  (client.request as jest.Mock).mockResolvedValue(response(input.url, 302, '/a'));
  const limited = createScriptRedirectTransport(client, { authorize: async () => true, maxRedirects: 1 });
  await expect(limited(input, new AbortController().signal)).rejects.toThrow(/次数过多/);
});

it('cancels the native request and ignores an uncooperative late result', async () => {
  let finish!: (value: ScriptRedirectResponse) => void;
  const client: ScriptRedirectClient = {
    request: jest.fn(() => new Promise(resolve => { finish = resolve; })),
    cancelRequest: jest.fn(),
  };
  const run = createScriptRedirectTransport(client, { authorize: async () => true });
  const controller = new AbortController();
  const pending = run(input, controller.signal);
  await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
  const request = (client.request as jest.Mock).mock.calls[0][0];
  controller.abort('cancelled');
  await expect(pending).rejects.toBe('cancelled');
  expect(client.cancelRequest).toHaveBeenCalledWith(request.requestId);
  finish(response(input.url));
});

it('rejects a client that reports an automatic or cross-origin redirect', async () => {
  const client: ScriptRedirectClient = { request: jest.fn().mockResolvedValue({
    ...response('https://two.test/'), redirected: true,
  }), cancelRequest: jest.fn() };
  const run = createScriptRedirectTransport(client, { authorize: async () => true });
  await expect(run(input, new AbortController().signal)).rejects.toThrow(/禁止重定向/);
});

it('times out even if authorization never completes, before opening native networking', async () => {
  jest.useFakeTimers();
  try {
    const client: ScriptRedirectClient = { request: jest.fn(), cancelRequest: jest.fn() };
    const run = createScriptRedirectTransport(client, {
      authorize: () => new Promise(() => {}), timeoutMs: 10,
    });
    const pending = run(input, new AbortController().signal);
    const result = expect(pending).rejects.toThrow(/超时/);
    jest.advanceTimersByTime(10);
    await result;
    expect(client.request).not.toHaveBeenCalled();
  } finally { jest.useRealTimers(); }
});

it('times out and cancels native networking when a client never returns', async () => {
  jest.useFakeTimers();
  try {
    const client: ScriptRedirectClient = {
      request: jest.fn(() => new Promise(() => {})), cancelRequest: jest.fn(),
    };
    const run = createScriptRedirectTransport(client, { authorize: async () => true, timeoutMs: 10 });
    const pending = run(input, new AbortController().signal);
    const result = expect(pending).rejects.toThrow(/超时/);
    await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
    const request = (client.request as jest.Mock).mock.calls[0][0];
    jest.advanceTimersByTime(10);
    await result;
    expect(client.cancelRequest).toHaveBeenCalledWith(request.requestId);
  } finally { jest.useRealTimers(); }
});
