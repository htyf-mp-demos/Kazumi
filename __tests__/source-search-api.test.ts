import {
  fetchBangumiSubject,
  fetchSourceSearchPage,
} from '@/services/bangumi-api';
import { sourceSearchParse } from '@/utils/source-search';
import { useSettingsStore } from '@/stores/settings-store';
jest.mock('@/services/logger', () => ({ log: jest.fn() }));
const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
  useSettingsStore.getState().reset();
});
function respond(data: unknown) {
  const request = jest.fn(
    async (_url: RequestInfo | URL, _init?: RequestInit) =>
      ({ ok: true, json: async () => data }) as Response,
  );
  globalThis.fetch = request;
  useSettingsStore.getState().set('bangumiAcceleration', 'direct');
  return request;
}
test('Source search sends canonical filters and retains raw length independently of accepted titles', async () => {
  const row = (id: number, title: string) => ({
    id,
    name: title,
    name_cn: '',
    rating: {},
    images: {},
  });
  const request = respond({
    data: [
      row(1, 'English'),
      null,
      [],
      row(2, ''),
      { ...row(3, ''), nameCN: '别名' },
    ],
  });
  const page = await fetchSourceSearchPage(
    sourceSearchParse('名称 sort:rank season:2026Q1 score:8..10 weekday:7,1'),
    40,
  );
  expect(page?.rawCount).toBe(5);
  expect(page?.items.map(item => [item.id, item.nameCn])).toEqual([
    [1, 'English'],
    [3, '别名'],
  ]);
  expect(request.mock.calls[0][0]).toBe(
    'https://api.bgm.tv/v0/search/subjects?limit=20&offset=40',
  );
  expect(JSON.parse(request.mock.calls[0][1]!.body as string)).toEqual({
    keyword: '名称',
    sort: 'rank',
    filter: {
      type: [2],
      tag: [],
      rank: ['>0', '<=99999'],
      nsfw: false,
      air_date: ['>=2025-12-01', '<2026-03-01'],
      rating: ['>=8.0', '<=10.0'],
      air_weekday: [1, 7],
    },
  });
});
test('invalid search envelope is a failed page rather than a successful empty page', async () => {
  respond({ data: null });
  expect(await fetchSourceSearchPage(sourceSearchParse('a'))).toBeNull();
  respond({ data: [] });
  expect(await fetchSourceSearchPage(sourceSearchParse('a'))).toEqual({
    items: [],
    rawCount: 0,
  });
});
test('subject lookup preserves exact native int64 path digits', async () => {
  const request = respond({ id: 1, name_cn: 'title' });
  await fetchBangumiSubject('9223372036854775807');
  expect(request.mock.calls[0][0]).toBe(
    'https://next.bgm.tv/p1/subjects/9223372036854775807',
  );
});
