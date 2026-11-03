import * as service from '@/services/danmaku';
import { useSettingsStore } from '@/stores/settings-store';

afterEach(() => {
  jest.restoreAllMocks();
  useSettingsStore.getState().reset();
});
test('search response retains truncation and defaults the Source type description without inventing episode lists', async () => {
  useSettingsStore.getState().set('dandanAppId', 'owned-test');
  useSettingsStore.getState().set('dandanAppKey', 'owned-test-key');
  const fetch = jest.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    text: async () =>
      JSON.stringify({
        animes: [{ animeId: 42, animeTitle: '测试' }],
        hasMore: true,
      }),
  } as Response);
  expect(await service.searchDanmaku('测试')).toEqual([
    { animeId: 42, animeTitle: '测试', typeDescription: '' },
  ]);
  const result = await service.searchDanmakuSources('测试');
  expect(result).toEqual({
    animes: [{ animeId: 42, animeTitle: '测试', typeDescription: '' }],
    hasMore: true,
  });
  const url = new URL(String(fetch.mock.calls[0][0]));
  expect(url.pathname).toBe('/api/v2/search/episodes');
  expect(url.searchParams.get('anime')).toBe('测试');
  expect(url.searchParams.get('v2')).toBe('true');
});

function response(json: unknown) {
  useSettingsStore.getState().set('dandanAppId', 'owned-test');
  useSettingsStore.getState().set('dandanAppKey', 'owned-test-key');
  return jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue({
      ok: true,
      text: async () => JSON.stringify(json),
    } as Response);
}
test('Source search DTO accepts complete data independently of an unused success flag', async () => {
  response({
    success: false,
    animes: [{ animeId: 4, animeTitle: '可用数据', typeDescription: 'TV' }],
  });
  expect(await service.searchDanmakuSources('可用')).toEqual({
    animes: [{ animeId: 4, animeTitle: '可用数据', typeDescription: 'TV' }],
    hasMore: false,
  });
});
test.each([
  { animes: [], hasMore: 'false' },
  { animes: [{ animeId: '4', animeTitle: '名字' }] },
  { animes: [{ animeId: 4, animeTitle: 42 }] },
  { animes: [{ animeId: 4, animeTitle: '名字', typeDescription: 3 }] },
])(
  'Source search malformed typed fields reject instead of becoming plausible UI data (%j)',
  async data => {
    response(data);
    await expect(service.searchDanmakuSources('名字')).rejects.toBeInstanceOf(
      Error,
    );
  },
);
test('Source episode DTO accepts complete typed data even when success is false', async () => {
  response({
    success: false,
    errorCode: 0,
    errorMessage: '',
    bangumi: {
      animeId: 4,
      episodes: [{ episodeId: 9, episodeTitle: '第九话' }],
    },
  });
  expect(await service.danmakuEpisodes(4)).toEqual([
    { episodeId: 9, episodeTitle: '第九话' },
  ]);
});
test.each([
  { bangumi: { episodes: [] } },
  {
    success: true,
    errorCode: 0,
    errorMessage: '',
    bangumi: {
      animeId: 4,
      episodes: [{ episodeId: '9', episodeTitle: '第九话' }],
    },
  },
])(
  'malformed Source episode DTO rejects so the sheet shows load failure rather than an invented empty list (%j)',
  async data => {
    response(data);
    await expect(service.danmakuEpisodes(4)).rejects.toBeInstanceOf(Error);
  },
);
