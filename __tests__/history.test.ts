import { storage } from '@/services/storage';
import { useHistoryStore } from '@/stores/history-store';
import {
  groupHistory,
  historyDateLabel,
  historyKind,
  historyPosition,
  normalizeHistoryState,
} from '@/utils/history';
import { parseBangumiItem, type WatchHistoryItem } from '@/types/bangumi';
const bangumi = {
  ...parseBangumiItem({ id: 42, name: 'Original', name_cn: '中文名' }),
  aliases: ['别称'],
};
const entry = (patch: Partial<WatchHistoryItem> = {}): WatchHistoryItem => ({
  id: 'source:42',
  bangumi,
  pluginName: 'source',
  episodeIndex: 1,
  episodeName: '第2集',
  episodeHref: 'https://example.test/2',
  roadIndex: 0,
  progressMs: 7900,
  lastWatchTime: new Date(2026, 9, 27, 12).getTime(),
  ...patch,
});
afterEach(() => {
  jest.restoreAllMocks();
  useHistoryStore.setState({ items: [], changes: {} });
});
it('respects an explicit online kind for an opaque script identifier that looks like a file URI', () => {
  expect(historyKind(entry({ entryKind:'online', episodeHref:'file://opaque-id' }))).toBe('online');
  expect(historyKind(entry({ episodeHref:'file:///cache.mp4' }))).toBe('offline');
});
it('groups local calendar dates and searches each title, alias and source independently', () => {
  const today = entry(),
    yesterday = entry({
      id: 'y',
      lastWatchTime: new Date(2026, 9, 26, 12).getTime(),
      episodeHref: 'file:///cached.mp4',
    });
  const groups = groupHistory([yesterday, today]);
  expect(groups).toHaveLength(2);
  expect(historyDateLabel(groups[0].date, new Date(2026, 9, 27, 23))).toBe(
    '今天',
  );
  expect(historyDateLabel(groups[1].date, new Date(2026, 9, 27, 23))).toBe(
    '昨天',
  );
  expect(historyDateLabel(new Date(2025, 11, 31), new Date(2026, 0, 2))).toBe(
    '2025年12月31日',
  );
  expect(groupHistory([today], ' 别称 ')).toHaveLength(1);
  expect(groupHistory([today], 'ORIGINAL')).toHaveLength(1);
  expect(groupHistory([today], 'original 中文')).toHaveLength(0);
  expect(groupHistory([today, yesterday], '', 'offline')[0].entries).toEqual([
    yesterday,
  ]);
  expect(historyKind(yesterday)).toBe('offline');
});
it('keeps online and offline records and their progress clocks independent', () => {
  const store = useHistoryStore.getState();
  store.upsert(entry({ progressMs: 1000 }));
  store.upsert(entry({ episodeHref: 'file:///cache.mp4', progressMs: 2000 }));
  expect(
    useHistoryStore
      .getState()
      .items.map(row => row.id)
      .sort(),
  ).toEqual(['source:42::offline', 'source:42::online']);
  store.updateProgress('source', 42, 3000, 'online');
  expect(
    useHistoryStore.getState().items.find(row => historyKind(row) === 'online')
      ?.progressMs,
  ).toBe(3000);
  expect(
    useHistoryStore.getState().items.find(row => historyKind(row) === 'offline')
      ?.progressMs,
  ).toBe(2000);
});
it('migrates old HTYF identities with their per-episode data and deletion clocks', () => {
  const old = entry({
    progresses: { 0: 1000, 1: 7900 },
    sourceTitle: '原站片名',
  });
  const migrated = normalizeHistoryState([old], {
    'source:42': 100,
    'deleted:9': 200,
  });
  expect(migrated.items[0]).toMatchObject({
    id: 'source:42::online',
    entryKind: 'online',
    progresses: old.progresses,
    sourceTitle: '原站片名',
  });
  expect(migrated.changes).toMatchObject({
    'source:42::online': 100,
    'deleted:9::online': 200,
    'deleted:9::offline': 200,
  });
  useHistoryStore.setState({ items: [old], changes: { [old.id]: 100 } });
  useHistoryStore.getState().upsert(entry({ episodeIndex: 2, progressMs: 10 }));
  expect(useHistoryStore.getState().items).toHaveLength(1);
  expect(useHistoryStore.getState().items[0].progresses).toMatchObject({
    0: 1000,
    1: 7900,
    2: 10,
  });
});
it('preserves the row and its deletion clock when the durable write fails', () => {
  const row = entry();
  useHistoryStore.setState({ items: [row], changes: {} });
  jest.spyOn(storage, 'set').mockImplementation(() => {
    throw Error('disk failure');
  });
  expect(() => useHistoryStore.getState().remove(row.id)).toThrow(
    'disk failure',
  );
  expect(useHistoryStore.getState().items).toEqual([row]);
  expect(useHistoryStore.getState().changes).toEqual({});
  expect(() => useHistoryStore.getState().clearAll()).toThrow('disk failure');
  expect(useHistoryStore.getState().items).toEqual([row]);
});
it('formats saved positions using floored Source duration seconds', () => {
  expect(historyPosition(entry())).toBe('看到 0:07');
  expect(historyPosition(entry({ progressMs: 3601123 }))).toBe('看到 1:00:01');
  expect(historyPosition(entry({ progressMs: 0 }))).toBe('');
});

it('stores the final five seconds as watched while preserving an unknown-duration resume', () => {
  const store = useHistoryStore.getState();
  store.upsert(entry({ progressMs: 1000 }));
  store.updateProgress('source', 42, 4000, 'online', 10000);
  expect(useHistoryStore.getState().items[0].progressMs).toBe(4000);
  store.updateProgress('source', 42, 5000, 'online', 10000);
  expect(useHistoryStore.getState().items[0]).toMatchObject({
    progressMs: 0,
    progresses: { 1: 0 },
    durations: { 1: 10000 },
  });
  store.updateProgress('source', 42, 8000, 'online');
  expect(useHistoryStore.getState().items[0].progressMs).toBe(8000);
});
