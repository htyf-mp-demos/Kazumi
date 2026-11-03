import {
  CryptoDigestAlgorithm,
  digestStringAsync,
  getRandomBytesAsync,
} from 'expo-crypto';
import {
  SourceDavTransport,
  sameSourceDavServer,
} from '@/services/source-webdav-transport';
import { initWebdav, pingWebdav, webdavInitialized } from '@/services/webdav';
import { useSettingsStore } from '@/stores/settings-store';
const server = {
  url: 'https://auth109.example/root',
  user: 'user',
  password: 'pass',
};
const response = (status: number, headers: Record<string, string> = {}) =>
  ({
    status,
    headers: {
      get: (key: string) =>
        Object.entries(headers).find(
          ([k]) => k.toLowerCase() === key.toLowerCase(),
        )?.[1] ?? null,
    },
  }) as Response;
const authorization = (init?: RequestInit) =>
  Object.entries(init?.headers ?? {}).find(
    ([key]) => key.toLowerCase() === 'authorization',
  )?.[1];
beforeEach(() => {
  jest.clearAllMocks();
  useSettingsStore.getState().reset();
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
  useSettingsStore.getState().reset();
});
test('shared initialization negotiates Basic once, caches it for ping, and reinitialization starts without credentials', async () => {
  useSettingsStore.setState({
    settings: {
      ...useSettingsStore.getState().settings,
      webDavURL: server.url,
      webDavUsername: server.user,
      webDavPassword: server.password,
    },
  });
  const fetch = jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async (_url, init) =>
      !authorization(init)
        ? response(401, { 'www-authenticate': 'Basic realm="test"' })
        : response(init?.method === 'MKCOL' ? 201 : 200),
    );
  await initWebdav();
  expect(webdavInitialized()).toBe(true);
  expect(fetch.mock.calls.map(([, init]) => authorization(init))).toEqual([
    undefined,
    'Basic dXNlcjpwYXNz',
    'Basic dXNlcjpwYXNz',
  ]);
  await pingWebdav();
  expect(fetch.mock.calls).toHaveLength(4);
  expect(authorization(fetch.mock.calls[3][1])).toBe('Basic dXNlcjpwYXNz');
  await initWebdav();
  expect(authorization(fetch.mock.calls[4][1])).toBeUndefined();
});
test('Basic-equivalent colon splits do not inherit a verified Digest identity or connection', async () => {
  expect(
    sameSourceDavServer(
      { ...server, user: 'a:b', password: 'c' },
      { ...server, user: 'a', password: 'b:c' },
    ),
  ).toBe(false);
  useSettingsStore.setState({
    settings: {
      ...useSettingsStore.getState().settings,
      webDavURL: 'https://tuple109.example',
      webDavUsername: 'a:b',
      webDavPassword: 'c',
    },
  });
  jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async (_url, init) =>
      response(init?.method === 'MKCOL' ? 201 : 200),
    );
  await initWebdav();
  useSettingsStore.getState().set('webDavUsername', 'a');
  useSettingsStore.getState().set('webDavPassword', 'b:c');
  expect(webdavInitialized()).toBe(false);
});
test('Digest uses native MD5 and a fresh secure16byte nonce on every signed request, refreshing stale=true', async () => {
  const send = jest
    .fn()
    .mockResolvedValueOnce(
      response(401, {
        'www-authenticate': 'Digest realm="realm", nonce="first", qop="auth"',
      }),
    )
    .mockResolvedValueOnce(
      response(401, {
        'www-authenticate':
          'Digest realm="realm", nonce="second", qop="auth", stale=true',
      }),
    )
    .mockResolvedValue(response(200));
  const client = new SourceDavTransport(server, send);
  await client.request('/path', 'GET');
  expect(getRandomBytesAsync).toHaveBeenCalledTimes(2);
  expect(getRandomBytesAsync).toHaveBeenNthCalledWith(1, 16);
  expect(digestStringAsync).toHaveBeenCalledWith(
    CryptoDigestAlgorithm.MD5,
    'user:realm:pass',
  );
  expect(authorization(send.mock.calls[1][1])).toContain('nonce="first"');
  expect(authorization(send.mock.calls[2][1])).toContain('nonce="second"');
  expect(authorization(send.mock.calls[2][1])).toContain(
    'cnonce="0102030405060708"',
  );
  await client.request('/path', 'GET');
  expect(getRandomBytesAsync).toHaveBeenCalledTimes(3);
});
test('native random/digest failures stop before an authenticated request and retain the server error path for retry', async () => {
  const send = jest.fn().mockResolvedValue(
    response(401, {
      'www-authenticate': 'Digest realm="r",nonce="n",qop="auth"',
    }),
  );
  jest
    .mocked(getRandomBytesAsync)
    .mockRejectedValueOnce(Error('secure bytes unavailable'));
  const client = new SourceDavTransport(server, send);
  await expect(client.request('/x', 'PUT', 'body')).rejects.toThrow(
    'secure bytes unavailable',
  );
  expect(send).toHaveBeenCalledTimes(1);
  jest
    .mocked(digestStringAsync)
    .mockRejectedValueOnce(Error('digest unavailable'));
  await expect(client.request('/x', 'PUT', 'body')).rejects.toThrow(
    'digest unavailable',
  );
  expect(send).toHaveBeenCalledTimes(1);
});
test('Source has no invented20s total timer; a pending request can complete later without abort', async () => {
  jest.useFakeTimers();
  let release!: (response: Response) => void;
  const pending = new Promise<Response>(done => (release = done)),
    send = jest.fn((_url: string, _options: RequestInit) => pending),
    client = new SourceDavTransport(server, send);
  let settled = false;
  const job = client
    .request('/slow', 'PROPFIND', '<xml/>', { Depth: '1' })
    .then(() => {
      settled = true;
    });
  await Promise.resolve();
  await jest.advanceTimersByTimeAsync(25000);
  expect(settled).toBe(false);
  expect(send.mock.calls[0][1]).toMatchObject({ redirect: 'manual' });
  expect(send.mock.calls[0][1].signal).toBeUndefined();
  release(response(207));
  await job;
  expect(settled).toBe(true);
});
test('only302 replays the original method/body/options; cached auth signs each redirected path', async () => {
  const send = jest
    .fn()
    .mockResolvedValueOnce(
      response(401, {
        'www-authenticate': 'Digest realm="r",nonce="n",qop="auth"',
      }),
    )
    .mockResolvedValueOnce(response(302, { location: '/moved' }))
    .mockResolvedValueOnce(response(307, { location: '/do-not-follow' }));
  const client = new SourceDavTransport(server, send);
  const result = await client.request('/original', 'PUT', 'payload', {
    Depth: '0',
    'Content-Length': '7',
  });
  expect(result.status).toBe(307);
  expect(send).toHaveBeenCalledTimes(3);
  for (const call of send.mock.calls)
    expect(call[1]).toMatchObject({
      method: 'PUT',
      body: 'payload',
      headers: { Depth: '0', 'Content-Length': '7' },
    });
  expect(authorization(send.mock.calls[2][1])).toContain('uri="/moved"');
  expect(send.mock.calls[2][0]).toBe(server.url + '/moved');
});
