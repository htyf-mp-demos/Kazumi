import { fetchPopularSubjects } from '@/services/bangumi-api';
import { useSettingsStore } from '@/stores/settings-store';
const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
  jest.restoreAllMocks();
  useSettingsStore.getState().reset();
});
function respond(json: unknown) {
  const mock = jest.fn(
    async (_input: RequestInfo | URL, _init?: RequestInit) =>
      ({ ok: true, json: async () => json }) as Response,
  );
  globalThis.fetch = mock;
  return mock;
}
test('cached source popular endpoint uses a flat subject page, tag and 24-item offset', async () => {
  const request = respond({ data: [{ id: 123, name_cn: '测试番剧' }] });
  const rows = await fetchPopularSubjects('日常', 48);
  expect(request.mock.calls[0][0]).toBe(
    'https://api.kazumi.fyi/kazumi/v1/popular/subjects?tag=%E6%97%A5%E5%B8%B8&limit=24&offset=48',
  );
  expect(rows.map(row => row.id)).toEqual([123]);
});
test('direct trend page unwraps subject entries and does not use the mirror', async () => {
  useSettingsStore.getState().set('bangumiAcceleration', 'direct');
  const request = respond({ data: [{ subject: { id: 456 } }] });
  expect((await fetchPopularSubjects('', 24)).map(row => row.id)).toEqual([
    456,
  ]);
  expect(request.mock.calls[0][0]).toBe(
    'https://next.bgm.tv/p1/trending/subjects?type=2&limit=24&offset=24',
  );
});
test('official category selection preserves the source random rank query rather than search heat sorting', async () => {
  useSettingsStore.getState().set('bangumiAcceleration', 'direct');
  jest.spyOn(Math, 'random').mockReturnValue(0.5);
  const request = respond([]);
  await fetchPopularSubjects('日常', 24);
  expect(request.mock.calls[0][0]).toBe(
    'https://api.bgm.tv/v0/search/subjects?limit=100&offset=0',
  );
  expect(
    JSON.parse((request.mock.calls[0][1] as RequestInit).body as string),
  ).toEqual({
    keyword: '',
    sort: 'rank',
    filter: {
      type: [2],
      tag: ['日常'],
      rank: ['>4001', '<=99999'],
      nsfw: false,
    },
  });
});
