import type { PluginRule } from '@/collector/models/plugin-rule';
import { createEmptyPluginRule } from '@/collector/models/plugin-rule';
import type { RootStackParamList } from '@/navigation/types';
import type { WatchHistoryItem } from '@/types/bangumi';
import { historyKind } from '@/utils/history';
/** 续播路由保留真实集序号；旧版单 URL 历史的列表索引为 0，逻辑集序号单独携带。 */
export function historyPlaybackParams(
  item: WatchHistoryItem,
  rules: PluginRule[],
): RootStackParamList['Player'] {
  const offline = historyKind(item) === 'offline';
  const rule = rules.find(r => r.name === item.pluginName);
  if (!rule && !offline) {
    throw new Error(`请先恢复「${item.pluginName}」规则`);
  }
  const hasRoads = Boolean(item.roads?.length);
  const roads = hasRoads
    ? item.roads!
    : [
        {
          name: '历史线路',
          data: [item.episodeHref],
          identifier: [item.episodeName],
        },
      ];
  const roadIndex = Math.min(item.roadIndex, roads.length - 1);
  return {
    bangumi: item.bangumi,
    sourceTitle: item.sourceTitle,
    sourceUrl: item.sourceUrl,
    rule: rule ?? createEmptyPluginRule(),
    roads,
    roadIndex,
    episodeIndex:
      hasRoads && !offline
        ? Math.min(item.episodeIndex, roads[roadIndex].data.length - 1)
        : 0,
    historyEpisodeIndex: !hasRoads && !offline ? item.episodeIndex : undefined,
    episodeHref: item.episodeHref,
    pluginName: item.pluginName,
    videoUrl: offline ? item.episodeHref : undefined,
    offlineEpisodeIndex: offline
      ? (item.offlineEpisodeIndex ?? item.episodeIndex)
      : undefined,
  };
}
