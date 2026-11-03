import * as FS from '@dr.pogodin/react-native-fs';
import { createEmptyPluginRule } from '@/collector';
import {
  offlinePlaybackParams,
  openHistoryPlayback,
} from '@/services/history-playback';
import { parseBangumiItem, type WatchHistoryItem } from '@/types/bangumi';
import type { DownloadTask } from '@/services/download-manager';
jest.mock('@dr.pogodin/react-native-fs', () => ({
  exists: jest.fn(async () => true),
  DocumentDirectoryPath: '/tmp',
}));
const bangumi = parseBangumiItem({ id: 42 }),
  rule = { ...createEmptyPluginRule(), name: 'source' },
  controller = new AbortController();
const entry: WatchHistoryItem = {
  id: 'source:42::online',
  bangumi,
  pluginName: 'source',
  sourceUrl: 'https://example.test/subject',
  episodeIndex: 4,
  episodeName: '第5集',
  episodeHref: 'https://example.test/old5',
  roadIndex: 0,
  progressMs: 100,
  lastWatchTime: 1,
};
it('refreshes roads from the saved subject URL before opening and clamps the old episode index', async () => {
  const roads = [
      { name: '新线路', data: ['new1', 'new2'], identifier: ['1', '2'] },
    ],
    engine = { fetchRoads: jest.fn(async () => roads) };
  const params = await openHistoryPlayback(
    entry,
    [rule],
    engine,
    controller.signal,
    [],
  );
  expect(engine.fetchRoads).toHaveBeenCalledWith(
    rule,
    entry.sourceUrl,
    controller.signal,
  );
  expect(params).toMatchObject({
    roads,
    episodeIndex: 1,
    episodeHref: 'new2',
    sourceUrl: entry.sourceUrl,
    sourceTitle: entry.bangumi.nameCn || entry.bangumi.name,
  });
});
it('preserves script playback flags when online history refreshes opaque episode IDs', async () => {
  const scriptRule = { ...rule, scriptSource: { format: 'drpy3' as const, code: 'fixture' } };
  const roads = [{ name:'线路', playFlag:'source-flag', data:['opaque$id'], identifier:['第1集'] }];
  const engine = { fetchRoads: jest.fn(async () => roads) };
  const params = await openHistoryPlayback(
    { ...entry, sourceUrl:'search$id', episodeIndex:0 }, [scriptRule], engine, controller.signal, [],
  );
  expect(engine.fetchRoads).toHaveBeenCalledWith(scriptRule, 'search$id', controller.signal);
  expect(params.roads).toEqual(roads);
  expect(params.episodeHref).toBe('opaque$id');
});
it('keeps an explicitly online file-like script ID online in the old-history fallback', async () => {
  const scriptRule = { ...rule, scriptSource: { format: 'drpy3' as const, code: 'fixture' } };
  const roads = [{ name:'线路', playFlag:'flag', data:['file://opaque-id'], identifier:['第1集'] }];
  const params = await openHistoryPlayback(
    { ...entry, entryKind:'online', sourceUrl:undefined, episodeIndex:0, episodeHref:'file://opaque-id', roads },
    [scriptRule], { fetchRoads:jest.fn() }, controller.signal, [],
  );
  expect(params.episodeHref).toBe('file://opaque-id');
  expect(params.roads).toEqual(roads);
  expect(params.videoUrl).toBeUndefined();
});
it('keeps pre-sourceUrl saved roads usable and reports a removed online source', async () => {
  const engine = { fetchRoads: jest.fn() };
  expect(
    await openHistoryPlayback(
      { ...entry, sourceUrl: undefined },
      [rule],
      engine,
      controller.signal,
      [],
    ),
  ).toMatchObject({ episodeHref: entry.episodeHref, historyEpisodeIndex: 4 });
  expect(engine.fetchRoads).not.toHaveBeenCalled();
  await expect(
    openHistoryPlayback(entry, [], engine, controller.signal, []),
  ).rejects.toThrow('在线源不可用');
});
it('rejects an imported Source online entry without lastSrc instead of treating its episode page as a subject URL', async () => {
  await expect(
    openHistoryPlayback(
      { ...entry, sourceUrl: '', sourceHistoryImported: true },
      [rule],
      { fetchRoads: jest.fn() },
      controller.signal,
      [],
    ),
  ).rejects.toThrow('在线源不可用');
});
it('pins the cached file identity and maps noncontiguous completed episode numbers for auto-next', async () => {
  const task = (index: number): DownloadTask => ({
    id: `task-${index}`,
    bangumi,
    pluginName: 'source',
    episodeIndex: index,
    episodeName: `集${index + 1}`,
    url: 'https://example.test/file',
    headers: {},
    state: 'complete',
    progress: 1,
    bytes: 10,
    createdAt: 1,
    localUri: `file:///cache/${index}.mp4`,
  });
  const tasks = [task(0), task(4), task(9)],
    params = offlinePlaybackParams(tasks[1], tasks, []);
  expect(params).toMatchObject({
    episodeIndex: 1,
    offlineEpisodeIndices: [0, 4, 9],
    videoUrl: 'file:///cache/4.mp4',
  });
  expect(params.roads[0].data).toHaveLength(3);
  const engine = { fetchRoads: jest.fn() };
  expect(
    await openHistoryPlayback(
      { ...entry, episodeHref: 'file:///cache/9.mp4', episodeIndex: 4 },
      [],
      engine,
      controller.signal,
      tasks,
    ),
  ).toMatchObject({ episodeIndex: 2, offlineEpisodeIndices: [0, 4, 9] });
  expect(engine.fetchRoads).not.toHaveBeenCalled();
  jest.mocked(FS.exists).mockResolvedValueOnce(false);
  await expect(
    openHistoryPlayback(
      { ...entry, episodeHref: 'file:///cache/9.mp4' },
      [],
      engine,
      controller.signal,
      tasks,
    ),
  ).rejects.toThrow('未找到可用缓存');
});
