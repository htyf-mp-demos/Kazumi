import {
  CollectType,
  type BangumiItem,
  type CollectedBangumi,
} from '@/types/bangumi';
import { sourceListSort } from '@/utils/source-list-sort';

/** TimelineController's transient sort; filter switches belong to settings. */
export type TimelineSort = 'popularity' | 'rating' | 'default';
export const timelineSortLabels: Record<TimelineSort, string> = {
  popularity: '热度优先',
  rating: '评分优先',
  default: '默认顺序',
};
export type TimelineFilters = {
  timelineNotShowWatchedBangumis: boolean;
  timelineNotShowAbandonedBangumis: boolean;
  timelineOnlyShowWatchingBangumis: boolean;
};

function compareTimelineItems(
  sort: TimelineSort,
  a: BangumiItem,
  b: BangumiItem,
) {
  return sort === 'rating'
    ? b.ratingScore - a.ratingScore
    : sort === 'default'
      ? a.id - b.id
      : (b.votes ?? 0) - (a.votes ?? 0);
}

/** Source sorts the stored day lists, so later equal-key sorts start from the
 * previous order. Copies keep React state immutable while preserving that order. */
export function sortTimelineCalendar(
  raw: BangumiItem[][],
  sort: TimelineSort,
): BangumiItem[][] {
  return raw.map(day => {
    const copy = [...day];
    sourceListSort(copy, (a, b) => compareTimelineItems(sort, a, b));
    return copy;
  });
}

/** Local calendar quarter identity. Date/timezone follows Flutter DateTime.now. */
export function timelineSeason(date: Date): number {
  return date.getFullYear() * 4 + Math.floor(date.getMonth() / 3);
}

/** Source picker/app-bar label, including the literal Chinese season name. */
export function timelineSeasonLabel(season: number): string {
  return `${Math.floor(season / 4)}年${['冬', '春', '夏', '秋'][season % 4]}季`;
}

/** AnimeSeason.toSeasonStartAndEnd uses the preceding month, not Jan/Apr/Jul/Oct.
 * Preserve Dart's local DateTime.toString because the cached endpoint's query
 * contract observes those strings. No timezone conversion is performed. */
export function timelineSeasonRange(season: number): [string, string] {
  const year = Math.floor(season / 4),
    quarter = season % 4;
  const date = (y: number, month: number) =>
    `${y}-${String(month).padStart(2, '0')}-01 00:00:00.000`;
  return [
    quarter === 0 ? date(year - 1, 12) : date(year, quarter * 3),
    date(year, (quarter + 1) * 3),
  ];
}

/** Source BangumiItem derives weekday from the air date, even when an API
 * supplies a different air_weekday. Missing dates fall back to2000-11-11. */
export function timelineAirWeekday(item: BangumiItem): number {
  const raw = item.airDate || '2000-11-11';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
  if (!match) return 1;
  const date = new Date(+match[1], +match[2] - 1, +match[3]);
  return ((date.getDay() + 6) % 7) + 1;
}

/** Filter all seven tabs/counts together without mutating API rows or settings.
 * A null sort preserves stored order; sorting never changes collection state. */
export function timelineCalendar(
  raw: BangumiItem[][],
  collections: CollectedBangumi[],
  filters: TimelineFilters,
  sort: TimelineSort | null,
): BangumiItem[][] {
  const statuses = new Map(collections.map(row => [row.bangumi.id, row.type]));
  // Source sorts the full stored calendar first. Sorting only surviving rows
  // would change equal-key permutations once a day crosses Dart's threshold.
  const ordered = sort === null ? raw : sortTimelineCalendar(raw, sort);
  return Array.from({ length: 7 }, (_, day) =>
    (ordered[day] ?? []).filter(item => {
      const type = statuses.get(item.id);
      return (
        !(
          filters.timelineNotShowWatchedBangumis && type === CollectType.watched
        ) &&
        !(
          filters.timelineNotShowAbandonedBangumis &&
          type === CollectType.abandoned
        ) &&
        (!filters.timelineOnlyShowWatchingBangumis ||
          type === CollectType.watching)
      );
    }),
  );
}

/** BangumiTimelineCard's episode prefix, deduplicated metadata and name fallback. */
export function timelineSupportingText(item: BangumiItem): string {
  const episodes = /^\s*([1-9]\d*)\s*[话話集](?=\s*(?:[/／]|$))/.exec(
    item.info ?? '',
  );
  const tags = item.metaTags?.length
    ? item.metaTags
    : item.tags.map(tag => tag.name);
  const metadata = [
    ...(episodes ? [`${episodes[1]} 话`] : []),
    ...new Set(tags.map(tag => tag.trim()).filter(Boolean)),
  ];
  if (metadata.length) return metadata.slice(0, 3).join(' · ');
  const title = item.nameCn.trim() || item.name.trim();
  return item.name.trim() !== title ? item.name.trim() : '';
}

/** Source grid/card/week metrics, in logical points; fontScale is applied once.
 * Width/height are the page constraints, after any host navigation rail. */
export function timelineMetrics(
  width: number,
  height: number,
  fontScale: number,
) {
  const compact = width < 600 && height > width;
  const side = width < 600 ? 16 : 24;
  const contentWidth = Math.max(0, Math.min(1280, width - side * 2));
  const minCardWidth = fontScale * 16 > 24 ? 440 : 340;
  const innerHeight = Math.max(
    compact ? 120 : 136,
    48 * fontScale +
      8 +
      16 * fontScale +
      12 +
      Math.max(16, 16 * fontScale) +
      12,
  );
  const minTabWidth = Math.max(48, Math.min(112, fontScale * 28 + 16));
  return {
    compact,
    contentWidth,
    inset: (width - contentWidth) / 2,
    columns: Math.max(
      1,
      Math.min(3, Math.floor((contentWidth + 12) / (minCardWidth + 12))),
    ),
    cardHeight: 24 + innerHeight,
    coverWidth: compact ? 80 : 88,
    weekHeight: 40 + fontScale * 36,
    minTabWidth,
    scrollableWeeks: contentWidth - 8 < minTabWidth * 7,
  };
}
