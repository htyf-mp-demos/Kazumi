import { loadSubjectInterest } from '@/services/bangumi-account';
import { fetchBangumiSubject } from '@/services/bangumi-api';
import { useSettingsStore } from '@/stores/settings-store';
const user = {
  id: 123,
  username: 'local-test-user',
  nickname: '本地测试',
  avatar: { small: 'https://example.test/avatar.png' },
};
const collection = {
  rate: 8,
  comment: '自己的吐槽',
  tags: ['动画'],
  updated_at: '2026-10-26T12:00:00Z',
};
const response = (data: unknown, status = 200) =>
  ({ ok: status < 400, status, json: async () => data }) as Response;
const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
  useSettingsStore.getState().set('bangumiAccessToken', '');
  useSettingsStore.getState().set('bangumiSyncEnable', false);
});
it('hydrates own review and avatar through authenticated official GETs only', async () => {
  const calls: { url: string; init?: RequestInit }[] = [];
  globalThis.fetch = jest.fn(async (input: unknown, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    return response(url.endsWith('/v0/me') ? user : collection);
  });
  expect(await loadSubjectInterest(42, 'unit-test-token')).toEqual({
    rate: 8,
    comment: '自己的吐槽',
    tags: ['动画'],
    updatedAt: 1793016000,
    user,
  });
  expect(calls.map(call => call.url)).toEqual([
    'https://api.bgm.tv/v0/me',
    'https://api.bgm.tv/v0/users/local-test-user/collections/42',
  ]);
  for (const call of calls) {
    expect(call.init?.method ?? 'GET').toBe('GET');
    expect((call.init?.headers as Record<string, string>).Authorization).toBe(
      'Bearer unit-test-token',
    );
  }
});
it('treats an uncollected 404 as no interest, and keeps authorization failures observable', async () => {
  globalThis.fetch = jest.fn(async (input: unknown) =>
    String(input).endsWith('/v0/me') ? response(user) : response({}, 404),
  );
  expect(await loadSubjectInterest(42, 'unit-test-token')).toBeNull();
  globalThis.fetch = jest.fn(async () => response({}, 401));
  await expect(loadSubjectInterest(42, 'unit-test-token')).rejects.toThrow(
    'Token 已失效',
  );
});
it('combines public metadata with own interest without sending tokens to public mirrors', async () => {
  useSettingsStore.getState().set('bangumiAccessToken', 'unit-test-token');
  useSettingsStore.getState().set('bangumiSyncEnable', true);
  const calls: { url: string; init?: RequestInit }[] = [];
  globalThis.fetch = jest.fn(async (input: unknown, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    return response(
      url.endsWith('/v0/me')
        ? user
        : url.includes('/collections/')
          ? collection
          : { id: 42, name: '条目', rating: { total: 2 } },
    );
  });
  const item = await fetchBangumiSubject(42);
  expect(item.interest?.comment).toBe('自己的吐槽');
  for (const call of calls) {
    const authorization = (
      call.init?.headers as Record<string, string> | undefined
    )?.Authorization;
    if (authorization)
      expect(new URL(call.url).origin).toBe('https://api.bgm.tv');
    if (call.url.includes('/p1/subjects/'))
      expect(authorization).toBeUndefined();
  }
});

it('keeps public subject details available when the account request fails', async () => {
  useSettingsStore.getState().set('bangumiAccessToken', 'unit-test-token');
  useSettingsStore.getState().set('bangumiSyncEnable', true);
  globalThis.fetch = jest.fn(async (input: unknown) =>
    String(input).includes('/p1/subjects/')
      ? response({ id: 42, name: '条目' })
      : response({}, 401),
  );
  const item = await fetchBangumiSubject(42);
  expect(item).toMatchObject({ id: 42, name: '条目' });
  expect(item.interest).toBeFalsy();
});

it('does not attach an old account review if the account changes during lookup', async () => {
  useSettingsStore.getState().set('bangumiAccessToken', 'old-token');
  useSettingsStore.getState().set('bangumiSyncEnable', true);
  let finishUser!: (value: Response) => void;
  globalThis.fetch = jest.fn(async (input: unknown) => {
    const url = String(input);
    if (url.endsWith('/v0/me')) return new Promise<Response>(resolve => { finishUser = resolve; });
    return response(url.includes('/collections/') ? collection : { id: 42, name: '条目' });
  });
  const pending = fetchBangumiSubject(42);
  for (let i = 0; i < 20 && !finishUser; i++) await Promise.resolve();
  expect(finishUser).toBeDefined();
  useSettingsStore.getState().set('bangumiAccessToken', 'new-token');
  finishUser(response(user));
  const item = await pending;
  expect(item).toMatchObject({ id: 42, name: '条目' });
  expect(item.interest).toBeFalsy();
});
