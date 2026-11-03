import { useHistoryStore } from '@/stores/history-store';
import { useSettingsStore } from '@/stores/settings-store';
import { parseBangumiItem } from '@/types/bangumi';
import {
  sourceHistoryFromItem,
  sourceHistoryToItem,
} from '@/utils/source-history-model';
import {
  sourceHistoryFromJson,
  parseSourceHistoryJson,
} from '@/utils/source-history-sync';
const entry = {
  bangumi: parseBangumiItem({ id: 7, name: 'old' }),
  pluginName: '源',
  episodeIndex: 0,
  roadIndex: 0,
  episodeName: 'first',
  episodeHref: 'https://example.test/1',
  sourceUrl: 'https://example.test/subject',
  progressMs: 10,
  lastWatchTime: 100,
};
afterEach(() => {
  useHistoryStore.setState({ items: [], changes: {} });
  useSettingsStore.getState().reset();
});
test('local writes retain existing subject metadata, nonempty source/name, and separate routes for every episode', () => {
  useHistoryStore.getState().upsert(entry);
  useHistoryStore
    .getState()
    .upsert({
      ...entry,
      bangumi: { ...entry.bangumi, name: 'new' },
      episodeIndex: 1,
      roadIndex: 2,
      sourceUrl: '',
      episodeName: '',
      lastWatchTime: 200,
    });
  const h = sourceHistoryFromItem(useHistoryStore.getState().items[0]);
  expect(h.bangumiItem.name).toBe('old');
  expect(h.lastSrc).toBe(entry.sourceUrl);
  expect(h.lastWatchEpisodeName).toBe('first');
  expect([...h.progresses].map(([ep, p]) => [ep, p.road])).toEqual([
    [1n, 0n],
    [2n, 2n],
  ]);
});
test('private mode and incomplete playback identities do not create rows or progress writes', () => {
  useSettingsStore.getState().set('privateMode', true);
  useHistoryStore.getState().upsert(entry);
  expect(useHistoryStore.getState().items).toEqual([]);
  useSettingsStore.getState().set('privateMode', false);
  useHistoryStore.getState().upsert({ ...entry, pluginName: '' });
  expect(useHistoryStore.getState().items).toEqual([]);
  useHistoryStore.getState().upsert(entry);
  useSettingsStore.getState().set('privateMode', true);
  useHistoryStore.getState().updateProgress('源', 7, 99);
  expect(useHistoryStore.getState().items[0].progressMs).toBe(10);
});
test('native64-bit IDs/fields stay exact in persisted Source wire data and distinct row identities', () => {
  const first = sourceHistoryFromJson(
    parseSourceHistoryJson(
      '{"bangumiItem":{"id":9223372036854775807,"type":2},"lastWatchEpisode":1,"adapterName":"源","lastWatchTime":100,"progresses":{}}',
    ),
  );
  const row = sourceHistoryToItem(first, undefined, true);
  expect(row.id).toBe('源:9223372036854775807::online');
  expect(
    sourceHistoryFromItem(JSON.parse(JSON.stringify(row))).bangumiItem.id,
  ).toBe(9223372036854775807n);
  const second = sourceHistoryToItem({
    ...first,
    bangumiItem: { ...first.bangumiItem, id: 9223372036854775806n },
  });
  expect(second.id).not.toBe(row.id);
});
