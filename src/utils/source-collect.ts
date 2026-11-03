import { sourceCollectDate } from '@/utils/source-collect-date';
export { sourceCollectDate } from '@/utils/source-collect-date';
import type { BangumiItem, CollectedBangumi } from '@/types/bangumi';
import { sourceListSort } from '@/utils/source-list-sort';
export type CollectCategory = 1 | 2 | 3 | 4 | 5 | null;
export type CollectLayout = 'list' | 'cards';
export type CollectSort = 'recentlyChanged' | 'title' | 'rating' | 'airDate';
export const collectCategories: readonly CollectCategory[] = [
  null,
  1,
  2,
  4,
  3,
  5,
];
export const collectStatusLabels = [
  '未收藏',
  '在看',
  '想看',
  '搁置',
  '看过',
  '抛弃',
] as const;
export const collectSortLabels: Record<CollectSort, string> = {
  recentlyChanged: '最近变更',
  title: '番剧名称',
  rating: '评分最高',
  airDate: '开播时间',
};
const lower = (s: string) => s.replace(/İ/g, 'I').toLowerCase();
import { sourceTrim as collectTrim } from '@/utils/source-string';
export { sourceTrim as collectTrim } from '@/utils/source-string';
export function sourceCollectLayout(value: string): CollectLayout {
  return value === 'cards' || value === 'grid' ? 'cards' : 'list';
}
export function sourceCollectTitle(row: CollectedBangumi) {
  return collectTrim(row.bangumi.nameCn)
    ? row.bangumi.nameCn
    : row.bangumi.name;
}
export function sourceCollectCover(item: BangumiItem) {
  return item.images.large ?? item.images.common ?? '';
}
function compare(a: number, b: number) {
  if (Number.isNaN(a)) return Number.isNaN(b) ? 0 : 1;
  if (Number.isNaN(b)) return -1;
  if (a === b)
    return a === 0
      ? (Object.is(a, -0) ? -1 : 0) - (Object.is(b, -0) ? -1 : 0)
      : 0;
  return a < b ? -1 : 1;
}
/** Original query: AND each whitespace term over Chinese/native/alias names,
 * then Source sort, time tie-break, numeric ID tie-break. No locale collation. */
export class SourceCollectQuery {
  readonly matches: CollectedBangumi[];
  constructor(items: readonly CollectedBangumi[], query: string) {
    const terms = lower(collectTrim(query)).split(/\s+/);
    this.matches = items.filter(
      row =>
        [1, 2, 3, 4, 5].includes(row.type) &&
        terms.every(term =>
          lower(
            [
              row.bangumi.nameCn,
              row.bangumi.name,
              ...(row.bangumi.aliases ?? []),
            ].join('\n'),
          ).includes(term),
        ),
    );
  }
  count(type: CollectCategory) {
    return type === null
      ? this.matches.length
      : this.matches.filter(row => row.type === type).length;
  }
  results(type: CollectCategory, sort: CollectSort) {
    const out = this.matches.filter(row => type === null || row.type === type);
    const dates = new Map<string, bigint>();
    const date = (raw: string) => {
      if (!dates.has(raw))
        dates.set(
          raw,
          sourceCollectDate(raw)?.micros ??
            sourceCollectDate('0000-01-01')!.micros,
        );
      return dates.get(raw)!;
    };
    sourceListSort(out, (a, b) => {
      let result = 0;
      if (sort === 'recentlyChanged')
        result = compare(b.updatedAt, a.updatedAt);
      else if (sort === 'rating')
        result = compare(b.bangumi.ratingScore, a.bangumi.ratingScore);
      else if (sort === 'title') {
        const x = lower(sourceCollectTitle(a)),
          y = lower(sourceCollectTitle(b));
        result = x < y ? -1 : x > y ? 1 : 0;
      } else {
        const x = date(b.bangumi.airDate),
          y = date(a.bangumi.airDate);
        result = x < y ? -1 : x > y ? 1 : 0;
      }
      return (
        result ||
        compare(b.updatedAt, a.updatedAt) ||
        compare(a.bangumi.id, b.bangumi.id)
      );
    });
    return out;
  }
}
export function sourceCollectEmpty(
  query: string,
  total: number,
  type: CollectCategory,
) {
  if (collectTrim(query))
    return total > 0 ? '当前分类没有匹配的番剧' : '没有找到匹配的番剧';
  if (total === 0) return '还没有收藏的番剧';
  return type === 1
    ? '还没有在追的番剧'
    : type === 2
      ? '还没有想看的番剧'
      : type === 4
        ? '还没有看过的番剧'
        : type === 3
          ? '没有搁置的番剧'
          : type === 5
            ? '没有弃追的番剧'
            : '还没有收藏的番剧';
}
export function sourceCollectMetrics(
  width: number,
  height: number,
  windowWidth: number,
  windowHeight: number,
  fontScale: number,
  mobile = true,
) {
  const compact = width < 600,
    paged = mobile && windowHeight > windowWidth && height > 320;
  const inset =
      (width - Math.max(0, Math.min(1560, width))) / 2 + (compact ? 16 : 32),
    contentWidth = width - inset * 2;
  const scale = Math.max(1, fontScale),
    spacing = 12,
    minWidth = 300 + 160 * (scale - 1),
    preferredWidth = 400 + 160 * (scale - 1);
  const maxColumns = Math.max(
    1,
    Math.min(12, Math.floor((contentWidth + spacing) / (minWidth + spacing))),
  );
  const listColumns = Math.max(
    1,
    Math.min(
      maxColumns,
      Math.ceil((contentWidth + spacing) / (preferredWidth + spacing)),
    ),
  );
  const portrait = windowHeight > windowWidth,
    gridSpacing = portrait ? (contentWidth < 600 ? 8 : 12) : 16;
  const posterMin = (contentWidth < 600 ? 136 : 172) + 32 * (scale - 1);
  const gridColumns = portrait
    ? 3
    : Math.max(
        1,
        Math.min(
          6,
          Math.floor((contentWidth + gridSpacing) / (posterMin + gridSpacing)),
        ),
      );
  return {
    compact,
    paged,
    inset,
    contentWidth,
    listColumns,
    listSpacing: spacing,
    gridColumns,
    gridSpacing,
    gridRowSpacing: portrait ? 12 : gridSpacing,
    posterWidth: (contentWidth - gridSpacing * (gridColumns - 1)) / gridColumns,
  };
}
export function sourceCollectPosterMetrics(
  width: number,
  fontScale: number,
  showRating: boolean,
  showStatus: boolean,
) {
  const compact = width < 160,
    titleHeight = Math.ceil((compact ? 13 : 14) * fontScale * 2.7),
    detailsHeight = Math.ceil(12 * fontScale * 1.4),
    statusHeight = Math.ceil(11 * fontScale * 1.4);
  const stacked =
    (showRating && 12 * fontScale * 2.5 > width - 56) ||
    (showStatus && 11 * fontScale * 2 > width - 56);
  const details =
    (showRating ? detailsHeight : 0) +
    (showStatus ? statusHeight : 0) +
    (showRating && showStatus ? 2 : 0);
  const actionsHeight = stacked ? details + 48 : Math.max(48, details);
  const footerHeight = compact
    ? 12 + titleHeight + actionsHeight
    : 16 +
      Math.max(
        48,
        titleHeight + (showRating || showStatus ? 4 + detailsHeight : 0),
      );
  return {
    compact,
    titleHeight,
    detailsHeight,
    statusHeight,
    stacked,
    actionsHeight,
    footerHeight,
    height: width / 0.65 + footerHeight,
  };
}
