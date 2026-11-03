import type { BangumiItem, WatchHistoryItem } from '@/types/bangumi';
import { historyKind } from '@/utils/history';
import {
  encodeSourceHistoryJson,
  parseSourceHistoryJson,
  sourceHistoryFromJson,
  sourceHistorySubjectFromJson,
  sourceHistoryToJson,
  type SourceHistory,
  type SourceHistorySubject,
} from '@/utils/source-history-sync';

function subject(item: BangumiItem): SourceHistorySubject {
  return sourceHistorySubjectFromJson({
    ...item,
    alias: item.aliases ?? [],
    tags: item.tags.map(t => ({
      ...t,
      count: t.count ?? 0,
      total_cont: t.totalCount ?? t.total_cont ?? 0,
    })),
  });
}
function projectedSubject(b: SourceHistorySubject): BangumiItem {
  return {
    id: Number(b.id),
    type: Number(b.type),
    name: b.name,
    nameCn: b.nameCn,
    summary: b.summary,
    airDate: b.airDate,
    airWeekday: Number(b.airWeekday),
    rank: Number(b.rank),
    images: Object.fromEntries(b.images),
    tags: b.tags.map(t => ({
      name: t.name,
      count: Number(t.count),
      totalCount: Number(t.totalCount),
    })),
    aliases: b.alias,
    ratingScore: b.ratingScore,
    votes: Number(b.votes),
    votesCount: b.votesCount.map(Number),
    info: b.info,
  };
}
/** Old HTYF rows are adapted only when no lossless Source record exists. */
export function sourceHistoryFromItem(item: WatchHistoryItem): SourceHistory {
  if (item.sourceHistoryJson)
    return sourceHistoryFromJson(
      parseSourceHistoryJson(item.sourceHistoryJson),
    );
  return {
    bangumiItem: subject(item.bangumi),
    lastWatchEpisode: BigInt(item.episodeIndex + 1),
    adapterName: item.pluginName,
    lastWatchTime: BigInt(Math.trunc(item.lastWatchTime)),
    lastSrc: item.sourceUrl ?? '',
    lastWatchEpisodeName: item.episodeName,
    entryKind: historyKind(item),
    episodePageUrl:
      item.sourceEpisodePageUrl ??
      (historyKind(item) === 'online' ? item.episodeHref : ''),
    progresses: new Map(
      Object.entries(
        item.progresses ?? { [item.episodeIndex]: item.progressMs },
      ).map(([index, ms]) => {
        const episode = BigInt(Number(index) + 1);
        return [
          episode,
          {
            episode,
            road: BigInt(item.roadIndex),
            progressMs: BigInt(Math.trunc(ms)),
            updatedAtMs: BigInt(
              Math.trunc(item.progressUpdatedAt?.[index] ?? item.lastWatchTime),
            ),
          },
        ];
      }),
    ),
  };
}
/** Preserve private HTYF playback/cache metadata on a matching local row. The
 * wire string remains authoritative for fields that a numeric UI cannot show. */
export function sourceHistoryToItem(
  h: SourceHistory,
  previous?: WatchHistoryItem,
  imported = false,
): WatchHistoryItem {
  const bangumi = projectedSubject(h.bangumiItem),
    entryKind = h.entryKind === 'offline' ? 'offline' : 'online',
    episodeIndex = Number(h.lastWatchEpisode - 1n),
    current = h.progresses.get(h.lastWatchEpisode);
  return {
    ...previous,
    ...(imported ? { sourceHistoryImported: true } : {}),
    id: `${h.adapterName}:${h.bangumiItem.id}::${entryKind}`,
    bangumi,
    pluginName: h.adapterName,
    entryKind,
    sourceUrl: h.lastSrc,
    episodeIndex,
    roadIndex: Number(current?.road ?? 0n),
    episodeName: h.lastWatchEpisodeName,
    episodeHref:
      entryKind === 'offline' && previous?.episodeHref.startsWith('file://')
        ? previous.episodeHref
        : h.episodePageUrl,
    sourceEpisodePageUrl: h.episodePageUrl,
    progressMs: Number(current?.progressMs ?? 0n),
    lastWatchTime: Number(h.lastWatchTime),
    progresses: Object.fromEntries(
      [...h.progresses].map(([ep, p]) => [
        String(ep - 1n),
        Number(p.progressMs),
      ]),
    ),
    progressUpdatedAt: Object.fromEntries(
      [...h.progresses].map(([ep, p]) => [
        String(ep - 1n),
        Number(p.updatedAtMs),
      ]),
    ),
    sourceHistoryJson: encodeSourceHistoryJson(sourceHistoryToJson(h)),
  };
}
/** Source local playback retains the existing Bangumi record, updates only
 * nonempty source/name/page values, and records the route of this episode. */
export function updateSourceHistoryItem(
  entry: WatchHistoryItem,
  previous?: WatchHistoryItem,
) {
  const h = sourceHistoryFromItem(previous ?? entry),
    episode = BigInt(entry.episodeIndex + 1);
  h.lastWatchEpisode = episode;
  h.lastWatchTime = BigInt(Math.trunc(entry.lastWatchTime));
  h.entryKind = historyKind(entry);
  if (entry.sourceUrl) h.lastSrc = entry.sourceUrl;
  if (entry.episodeName) h.lastWatchEpisodeName = entry.episodeName;
  const page =
    entry.sourceEpisodePageUrl ??
    (h.entryKind === 'online' ? entry.episodeHref : '');
  if (page) h.episodePageUrl = page;
  h.progresses.set(episode, {
    episode,
    road: BigInt(entry.roadIndex),
    progressMs: BigInt(Math.trunc(entry.progressMs)),
    updatedAtMs: h.lastWatchTime,
  });
  return sourceHistoryToItem(h, { ...previous, ...entry });
}
