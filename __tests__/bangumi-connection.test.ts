import {
  accountRequest,
  BangumiAccountChangedError,
} from '@/services/bangumi-transport';
import {
  describeCollectSyncError,
  pingSourceBangumi,
  saveSourceBangumiToken,
  setSourceBangumiEnabled,
  sourceBangumiInitialized,
  syncSourceCollectibles,
  useSourceBangumiConnection,
  writeSourceCollectStatus,
} from '@/services/source-collect-sync';
import { useSettingsStore } from '@/stores/settings-store';
import { useCollectStore } from '@/stores/collect-store';
const response = (json: unknown, status = 200) =>
  ({ ok: status < 400, status, json: async () => json }) as Response;
async function complete<T>(promise: Promise<T>) {
  const result = promise.then(
    value => ({ value }),
    error => ({ error }),
  );
  await jest.runAllTimersAsync();
  const out = await result;
  if ('error' in out) throw out.error;
  return out.value;
}
beforeEach(() => {
  jest.useFakeTimers();
  useSettingsStore.getState().reset();
  useCollectStore.setState({ items: [], changes: {} });
  useSourceBangumiConnection.setState({
    verifiedToken: null,
    username: '',
    isConnecting: false,
    lastError: null,
  });
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
  useSettingsStore.getState().reset();
  useCollectStore.setState({ items: [], changes: {} });
  useSourceBangumiConnection.setState({
    verifiedToken: null,
    username: '',
    isConnecting: false,
    lastError: null,
  });
});
test('draft validation uses only the draft token and exposes it globally only after successful validation', async () => {
  useSettingsStore.getState().set('bangumiAccessToken', 'old');
  let release!: (value: Response) => void;
  const gate = new Promise<Response>(done => (release = done));
  const fetch = jest.spyOn(globalThis, 'fetch').mockReturnValue(gate);
  const job = saveSourceBangumiToken('\u0085 draft \u0085');
  for (let i = 0; i < 5; i++) await Promise.resolve();
  expect(useSourceBangumiConnection.getState().isConnecting).toBe(true);
  expect(useSettingsStore.getState().settings.bangumiAccessToken).toBe('old');
  expect(fetch.mock.calls[0][1]?.headers).toMatchObject({
    Authorization: 'Bearer draft',
  });
  release(response({ username: 'user' }));
  await complete(job);
  expect(useSettingsStore.getState().settings.bangumiAccessToken).toBe('draft');
  expect(sourceBangumiInitialized()).toBe(true);
  expect(useSourceBangumiConnection.getState()).toMatchObject({
    username: 'user',
    isConnecting: false,
    lastError: null,
  });
});
test('failed draft keeps a different configured connection; failed revalidation clears the matching initialized account', async () => {
  useSettingsStore.getState().set('bangumiAccessToken', 'old');
  useSourceBangumiConnection.setState({
    verifiedToken: 'old',
    username: 'old-user',
  });
  jest.spyOn(globalThis, 'fetch').mockResolvedValue(response(null, 401));
  await expect(complete(saveSourceBangumiToken('bad'))).rejects.toThrow();
  expect(useSettingsStore.getState().settings.bangumiAccessToken).toBe('old');
  expect(sourceBangumiInitialized()).toBe(true);
  expect(useSourceBangumiConnection.getState().lastError).toBeNull();
  await expect(complete(saveSourceBangumiToken(' old '))).rejects.toThrow();
  expect(sourceBangumiInitialized()).toBe(false);
  expect(useSourceBangumiConnection.getState().lastError).toBe(
    'Access Token 无效或已过期，请在「Bangumi 账号」中更换',
  );
});
test('enable validates before persisting; disable never contacts Bangumi and retry resets the connection error', async () => {
  useSettingsStore.getState().set('bangumiAccessToken', 'token');
  const fetch = jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(response(null, 403));
  await expect(complete(setSourceBangumiEnabled(true))).rejects.toThrow();
  expect(useSettingsStore.getState().settings.bangumiSyncEnable).toBe(false);
  fetch.mockResolvedValue(response({ username: 'connected' }));
  await complete(pingSourceBangumi());
  expect(useSourceBangumiConnection.getState().lastError).toBeNull();
  expect(useSettingsStore.getState().settings.bangumiSyncEnable).toBe(false);
  await complete(setSourceBangumiEnabled(true));
  expect(useSettingsStore.getState().settings.bangumiSyncEnable).toBe(true);
  const count = fetch.mock.calls.length;
  await complete(setSourceBangumiEnabled(false));
  expect(fetch).toHaveBeenCalledTimes(count);
});
test('save, full sync and individual status share one serial queue and the validated-token cache', async () => {
  let release!: (r: Response) => void;
  const gate = new Promise<Response>(done => (release = done)),
    seen: string[] = [];
  const fetch = jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async (url, init) => {
      seen.push(String(url));
      if (seen.length === 1) return gate;
      if (String(url).endsWith('/v0/me')) return response({ username: 'user' });
      if (init?.method === 'POST') return response(null, 204);
      return response({ data: [], total: 0, limit: 50 });
    });
  const save = saveSourceBangumiToken('fresh');
  const status = writeSourceCollectStatus(5, 4);
  for (let i = 0; i < 5; i++) await Promise.resolve();
  expect(fetch).toHaveBeenCalledTimes(1);
  release(response({ username: 'user' }));
  await complete(Promise.all([save, status]));
  expect(seen.map(x => x.split('/').at(-1))).toEqual(['me', '5']);
  useSettingsStore.getState().set('bangumiSyncEnable', true);
  await complete(syncSourceCollectibles());
  expect(seen.filter(x => x.endsWith('/v0/me'))).toHaveLength(2);
});
test('evaluation and status writes reserve the same250ms slots and a queued stale-account write is cancelled before fetch', async () => {
  useSettingsStore.getState().set('bangumiAccessToken', 'shared');
  useSourceBangumiConnection.setState({
    verifiedToken: 'shared',
    username: 'user',
  });
  const seen: { at: number; body: unknown }[] = [];
  jest.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
    seen.push({ at: Date.now(), body: JSON.parse(String(init?.body)) });
    return response(null, 204);
  });
  await complete(
    Promise.all([
      accountRequest('/v0/users/-/collections/1', {
        method: 'POST',
        body: JSON.stringify({ rate: 8, type: 3 }),
      }),
      writeSourceCollectStatus(2, 4),
    ]),
  );
  expect(seen.map(x => x.body)).toEqual([{ rate: 8, type: 3 }, { type: 2 }]);
  expect(seen[1].at - seen[0].at).toBeGreaterThanOrEqual(250);
  const stale = accountRequest('/v0/users/-/collections/3', {
    method: 'POST',
    body: '{"type":1}',
  });
  const caught = stale.catch(error => error);
  useSettingsStore.getState().set('bangumiAccessToken', 'changed');
  await jest.runAllTimersAsync();
  expect(await caught).toBeInstanceOf(BangumiAccountChangedError);
  expect(seen).toHaveLength(2);
});
test('empty successful POST bodies are accepted, and missing/invalid account DTOs fail before any local changes', async () => {
  useSettingsStore.getState().set('bangumiAccessToken', 'empty-body');
  const fetch = jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async url =>
      String(url).endsWith('/v0/me')
        ? response({ username: 'user' })
        : ({ ok: true, status: 200, text: async () => '' } as Response),
    );
  await expect(complete(writeSourceCollectStatus(1, 1))).resolves.toBe(true);
  fetch.mockResolvedValue(response({ username: ' ' }));
  await expect(complete(pingSourceBangumi())).rejects.toBeInstanceOf(TypeError);
  expect(useSourceBangumiConnection.getState().lastError).toBe(
    'Bangumi 返回的用户信息格式异常，请稍后重试',
  );
  expect(describeCollectSyncError(new BangumiAccountChangedError())).toBe(
    '账号已改变，同步已取消',
  );
});
