import {
  fetchTimelineSeason,
  TimelineSeasonProgress,
} from '@/services/timeline-calendar';
import { useSettingsStore } from '@/stores/settings-store';
import { CollectType, parseBangumiItem } from '@/types/bangumi';
import {
  timelineCalendar,
  timelineMetrics,
  timelineSeason,
  timelineSeasonLabel,
  timelineSeasonRange,
  timelineSupportingText,
} from '@/utils/timeline';

const now = new Date(2026, 9, 28);
const oldFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = oldFetch;
  useSettingsStore.getState().reset();
});
const item = (id: number, fields = {}) => parseBangumiItem({ id, ...fields });
function response(json: unknown) {
  return { ok: true, json: async () => json } as Response;
}

test('season labels and preceding-month date ranges preserve year rollover', () => {
  expect(timelineSeasonLabel(timelineSeason(now))).toBe('2026年秋季');
  expect(timelineSeasonRange(2026 * 4)).toEqual([
    '2025-12-01 00:00:00.000',
    '2026-03-01 00:00:00.000',
  ]);
  expect(timelineSeasonRange(2026 * 4 + 3)).toEqual([
    '2026-09-01 00:00:00.000',
    '2026-12-01 00:00:00.000',
  ]);
});

test('mirror historical calendar uses its dedicated endpoint and wrapped subjects', async () => {
  const fetch = jest.fn(async (_url: RequestInfo | URL) =>
    response({
      3: [
        {
          subject: { id: 1, name_cn: '旧番', metaTags: [' TV ', 'TV', '', 2] },
        },
      ],
    }),
  );
  globalThis.fetch = fetch;
  const rows = await fetchTimelineSeason(2026 * 4 + 2, now);
  expect(fetch).toHaveBeenCalledTimes(1);
  const url = new URL(String(fetch.mock.calls[0][0]));
  expect(url.origin + url.pathname).toBe(
    'https://api.kazumi.fyi/kazumi/v1/calendar/season',
  );
  expect(Object.fromEntries(url.searchParams)).toEqual({
    start: '2026-06-01 00:00:00.000',
    end: '2026-09-01 00:00:00.000',
  });
  expect(rows).toHaveLength(7);
  expect(rows[2][0].metaTags).toEqual(['TV']);
  expect(rows.flat().map(row => row.id)).toEqual([1]);
});

test('direct history reads all four rank pages, keeps successful pages and groups by date', async () => {
  useSettingsStore.getState().set('bangumiAcceleration', 'direct');
  let calls = 0;
  const fetch = jest.fn(
    async (_url: RequestInfo | URL, _init?: RequestInit) => {
      calls++;
      if (calls === 2) throw Error('failed page');
      return response({
        data: [null, { id: calls, date: '2026-07-01', air_weekday: 7 }],
      });
    },
  );
  globalThis.fetch = fetch;
  const rows = await fetchTimelineSeason(2026 * 4 + 2, now);
  expect(fetch.mock.calls.map(call => String(call[0]))).toEqual(
    [0, 20, 40, 60].map(
      offset =>
        `https://api.bgm.tv/v0/search/subjects?limit=20&offset=${offset}`,
    ),
  );
  expect(JSON.parse(fetch.mock.calls[0][1]!.body as string)).toEqual({
    keyword: '',
    sort: 'rank',
    filter: {
      type: [2],
      tag: ['日本'],
      air_date: ['>=2026-06-01 00:00:00.000', '<2026-09-01 00:00:00.000'],
      rank: ['>0', '<=99999'],
      nsfw: true,
    },
  });
  expect(rows[2].map(row => row.id)).toEqual([1, 3, 4]);
  expect(rows[6]).toEqual([]);
});

test('current quarter uses the current calendar instead of historical search', async () => {
  const fetch = jest.fn(async (_url: RequestInfo | URL) =>
    response({ 3: [{ subject: { id: 9 } }] }),
  );
  globalThis.fetch = fetch;
  expect((await fetchTimelineSeason(timelineSeason(now), now))[2][0].id).toBe(
    9,
  );
  expect(fetch.mock.calls[0][0]).toBe('https://api.kazumi.fyi/p1/calendar');
});

test('each direct page publishes a separate snapshot and an in-flight sort changes the next append order', async () => {
  useSettingsStore.getState().set('bangumiAcceleration', 'direct');
  const snapshots: number[][] = [];
  const firstSnapshots: ReturnType<TimelineSeasonProgress['snapshot']>[] = [];
  let calls = 0;
  globalThis.fetch = jest.fn(async () => {
    calls++;
    if (calls === 2) throw Error('second page unavailable');
    return response({
      data: (calls === 1 ? [2, 1] : calls === 3 ? [4, 3] : [6, 5]).map(id => ({
        id,
        date: '2026-07-01',
        rating: { score: 5.6 },
      })),
    });
  });
  const result = await fetchTimelineSeason(2026 * 4 + 2, now, progress => {
    const snapshot = progress.snapshot();
    firstSnapshots.push(snapshot);
    snapshots.push(snapshot[2].map(row => row.id));
    if (snapshots.length === 1) progress.sort('default');
  });
  expect(snapshots).toEqual([
    [2, 1],
    [1, 2],
    [1, 2, 4, 3],
    [1, 2, 4, 3, 6, 5],
  ]);
  expect(firstSnapshots[0][2].map(row => row.id)).toEqual([2, 1]);
  expect(result[2].map(row => row.id)).toEqual([1, 2, 4, 3, 6, 5]);
  expect(result[2]).not.toBe(firstSnapshots[3][2]);
});

test('all seven tab counts and clearing filters use the complete raw calendar', () => {
  const a = item(1, { rating: { total: 50, score: 4 } }),
    b = item(2, { rating: { total: 10, score: 8 } }),
    c = item(3);
  const raw = [[a, b, c]];
  const collections = [
    { bangumi: a, type: CollectType.watched, updatedAt: 0 },
    { bangumi: b, type: CollectType.watching, updatedAt: 0 },
    { bangumi: c, type: CollectType.abandoned, updatedAt: 0 },
  ];
  const off = {
    timelineNotShowWatchedBangumis: false,
    timelineNotShowAbandonedBangumis: false,
    timelineOnlyShowWatchingBangumis: false,
  };
  expect(
    timelineCalendar(
      raw,
      collections,
      { ...off, timelineOnlyShowWatchingBangumis: true },
      'popularity',
    ).map(day => day.length),
  ).toEqual([1, 0, 0, 0, 0, 0, 0]);
  expect(
    timelineCalendar(raw, collections, off, 'rating')[0].map(row => row.id),
  ).toEqual([2, 1, 3]);
  expect(
    timelineCalendar(raw, collections, off, 'default')[0].map(row => row.id),
  ).toEqual([1, 2, 3]);
  expect(raw[0]).toEqual([a, b, c]);
});

test('card metadata takes episode count plus source metaTags before scored tags', () => {
  expect(
    timelineSupportingText(
      item(1, {
        info: '12話／其他',
        metaTags: [' TV ', 'TV', '喜剧', '日本'],
        tags: [{ name: '错标签' }],
      }),
    ),
  ).toBe('12 话 · TV · 喜剧');
  expect(
    timelineSupportingText(
      item(2, { info: '12话剧', name: '原名', name_cn: '译名' }),
    ),
  ).toBe('原名');
  expect(timelineSupportingText(item(3, { name: '同名' }))).toBe('');
});

test('grid reflows for large text and page constraints without shrinking unrelated content', () => {
  expect(timelineMetrics(402, 748, 1)).toMatchObject({
    compact: true,
    inset: 16,
    columns: 1,
    cardHeight: 144,
    coverWidth: 80,
    weekHeight: 76,
    scrollableWeeks: false,
  });
  expect(timelineMetrics(1200, 800, 1)).toMatchObject({
    columns: 3,
    coverWidth: 88,
    cardHeight: 160,
  });
  expect(timelineMetrics(1200, 800, 2)).toMatchObject({
    columns: 2,
    cardHeight: 216,
    weekHeight: 112,
  });
  expect(timelineMetrics(320, 650, 2).scrollableWeeks).toBe(true);
});
