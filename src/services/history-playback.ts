import * as FS from '@dr.pogodin/react-native-fs';
import {
  createEmptyPluginRule,
  type PluginRule,
  type RuleEngine,
} from '@/collector';
import { historyPlaybackParams } from '@/navigation/playback-route';
import type { RootStackParamList } from '@/navigation/types';
import type { WatchHistoryItem } from '@/types/bangumi';
import { historyKind } from '@/utils/history';
import {
  downloadFilePath,
  downloadPlaybackUri,
} from '@/services/download-file';
import {
  useDownloadStore,
  type DownloadTask,
} from '@/services/download-manager';
import { log } from '@/services/logger';

/** Source HistoryPlaybackUnavailable result, transported as a typed error by
 * the existing target resolver. Callers distinguish this from unexpected faults. */
export class HistoryPlaybackUnavailable extends Error {}

/** Same completed-episode identity path for download cards and offline history. */
export function offlinePlaybackParams(
  task: DownloadTask,
  tasks: DownloadTask[],
  rules: PluginRule[],
): RootStackParamList['Player'] {
  const completed = tasks
      .filter(
        row =>
          row.bangumi.id === task.bangumi.id &&
          row.pluginName === task.pluginName &&
          row.state === 'complete' &&
          row.localUri,
      )
      .sort((a, b) => a.episodeIndex - b.episodeIndex),
    index = completed.findIndex(row => row.id === task.id);
  if (index < 0 || !task.localUri)
    throw new HistoryPlaybackUnavailable('未找到可用缓存');
  return {
    bangumi: task.bangumi,
    rule:
      rules.find(rule => rule.name === task.pluginName) ??
      createEmptyPluginRule(),
    pluginName: task.pluginName,
    roads: [
      {
        name: '离线',
        data: completed.map(row => downloadPlaybackUri(row)),
        identifier: completed.map(row => row.episodeName),
      },
    ],
    roadIndex: 0,
    episodeIndex: index,
    episodeHref: downloadPlaybackUri(task),
    videoUrl: downloadPlaybackUri(task),
    offlineEpisodeIndex: task.episodeIndex,
    offlineEpisodeIndices: completed.map(row => row.episodeIndex),
    offlineEpisodePageUrls: completed.map(row => row.episodePageUrl ?? ''),
    offlineEpisodeRoads: completed.map(row => row.roadIndex ?? 0),
  };
}
/** Source HistoryPlaybackService: refresh online roads; pin an existing completed offline episode. */
export async function openHistoryPlayback(
  item: WatchHistoryItem,
  rules: PluginRule[],
  engine: Pick<RuleEngine, 'fetchRoads'>,
  signal: AbortSignal,
  tasks = useDownloadStore.getState().tasks,
): Promise<RootStackParamList['Player']> {
  if (historyKind(item) === 'offline') {
    const completed = tasks.filter(
        task =>
          task.state === 'complete' &&
          task.bangumi.id === item.bangumi.id &&
          task.pluginName === item.pluginName &&
          task.localUri,
      ),
      target =
        completed.find(
          task =>
            !!item.sourceEpisodePageUrl &&
            task.episodePageUrl === item.sourceEpisodePageUrl,
        ) ??
        completed.find(
          task =>
            task.localUri === item.episodeHref ||
            downloadPlaybackUri(task) === item.episodeHref,
        ) ??
        completed.find(
          task =>
            task.episodeIndex ===
            (item.offlineEpisodeIndex ?? item.episodeIndex),
        );
    if (!target?.localUri || !(await FS.exists(downloadFilePath(target))))
      throw new HistoryPlaybackUnavailable('未找到可用缓存');
    if (signal.aborted) throw Error('播放已取消');
    return offlinePlaybackParams(target, completed, rules);
  }
  const rule = rules.find(value => value.name === item.pluginName);
  if (!rule)
    throw new HistoryPlaybackUnavailable('在线源不可用，请重新选择播放源');
  // Pre-sourceUrl HTYF saves retain their stored road as a compatibility fallback.
  if (!item.sourceUrl && item.sourceHistoryImported)
    throw new HistoryPlaybackUnavailable('在线源不可用，请重新选择播放源');
  if (!item.sourceUrl)
    return {
      ...historyPlaybackParams(item, rules),
      sourceTitle: item.bangumi.nameCn || item.bangumi.name,
    };
  let roads;
  try {
    roads = await engine.fetchRoads(rule, item.sourceUrl, signal);
  } catch (error) {
    if (signal.aborted) throw error;
    // Source _onlineArgs converts a failed road lookup to Unavailable too.
    log('QueryManager: failed to query roads', 'warning');
    throw new HistoryPlaybackUnavailable('在线源不可用，请重新选择播放源');
  }
  if (signal.aborted) throw Error('播放已取消');
  if (!roads.length)
    throw new HistoryPlaybackUnavailable('在线源不可用，请重新选择播放源');
  const roadIndex = Math.max(0, Math.min(item.roadIndex, roads.length - 1)),
    road = roads[roadIndex],
    episodeIndex = Math.max(
      0,
      Math.min(item.episodeIndex, road.data.length - 1),
    );
  if (!road.data[episodeIndex])
    throw new HistoryPlaybackUnavailable('在线源不可用，请重新选择播放源');
  return {
    bangumi: item.bangumi,
    rule,
    sourceTitle: item.bangumi.nameCn || item.bangumi.name,
    sourceUrl: item.sourceUrl,
    pluginName: item.pluginName,
    roads,
    roadIndex,
    episodeIndex,
    episodeHref: road.data[episodeIndex],
  };
}
