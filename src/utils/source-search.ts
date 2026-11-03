/** Canonical search draft/normalization and display helpers from Flutter's
 * lib/utils/search_parser.dart and pages/search/search_widgets.dart.
 * Numeric/date oddities are preserved; test-support/source-search executes
 * the actual Dart sources independently. Integer ranges retain int64 text. */
export type SourceSearchDateRange = { start: string; end: string };
export type SourceSearchIntRange = { min: string | null; max: string | null };
export type SourceSearchDoubleRange = {
  min: number | null;
  max: number | null;
};
export type SourceSearchState = {
  id: string;
  keyword: string;
  tags: string[];
  sort: string;
  season: string;
  dateRange: SourceSearchDateRange | null;
  rankRange: SourceSearchIntRange | null;
  scoreRange: SourceSearchDoubleRange | null;
  weekdays: number[];
};
export const sourceSearchSortLabels: Record<string, string> = {
  heat: '热度',
  rank: '排名',
  score: '评分',
  match: '匹配',
};
export function sourceSearchEmpty(): SourceSearchState {
  return {
    id: '',
    keyword: '',
    tags: [],
    sort: 'heat',
    season: '',
    dateRange: null,
    rankRange: null,
    scoreRange: null,
    weekdays: [],
  };
}
const fields = 'id|tag|sort|season|date|rank|score|weekday|nsfw';
function match(query: string, pattern: string) {
  return new RegExp(pattern, 'i').exec(query);
}
/** Dart native int.tryParse accepts this signed64bit range; retain exact text
 * until the API path/filter is built instead of narrowing it to JS Number. */
export function sourceSearchInt(value: string): string | null {
  if (!/^[+-]?\d+$/.test(value)) return null;
  const parsed = BigInt(value);
  return parsed < -(1n << 63n) || parsed > (1n << 63n) - 1n
    ? null
    : parsed.toString();
}
export function sourceSearchParse(query: string): SourceSearchState {
  const state = sourceSearchEmpty();
  state.id = match(query, 'id:(\\d+)')?.[1] ?? '';
  state.keyword = query
    .replace(
      new RegExp(
        `(?:^|\\s)?(?:${fields}):[^\\s]*?(?=(?:\\s|$)|(?:${fields}):)`,
        'gi',
      ),
      ' ',
    )
    .replace(/\s+/g, ' ')
    .trim();
  state.tags = [
    ...new Set(
      [
        ...query.matchAll(
          new RegExp(`(?:^|\\s)tag:([^\\s]+?)(?=(?:${fields}):|\\s|$)`, 'gi'),
        ),
      ]
        .map(m => m[1].trim())
        .filter(Boolean),
    ),
  ];
  state.sort = match(query, 'sort:([\\w\\-]+)')?.[1] ?? 'heat';
  state.season = match(query, 'season:(\\d{4}Q[1-4])')?.[1].toUpperCase() ?? '';
  const dates = match(
    query,
    'date:(\\d{4}-\\d{2}-\\d{2})\\.\\.(\\d{4}-\\d{2}-\\d{2})',
  );
  if (dates) state.dateRange = { start: dates[1], end: dates[2] };
  const rank = match(query, 'rank:(\\d*)\\.\\.(\\d*)');
  if (rank) {
    const range = {
      min: sourceSearchInt(rank[1]),
      max: sourceSearchInt(rank[2]),
    };
    if (sourceSearchRangeValid(range)) state.rankRange = range;
  }
  const score = match(
    query,
    'score:(\\d+(?:\\.\\d+)?)?\\.\\.(\\d+(?:\\.\\d+)?)?',
  );
  if (score) {
    const range = {
      min: score[1] ? Number(score[1]) : null,
      max: score[2] ? Number(score[2]) : null,
    };
    if (sourceSearchRangeValid(range)) state.scoreRange = range;
  }
  const weekdays = match(query, 'weekday:([1-7](?:,[1-7])*)')?.[1];
  if (weekdays)
    state.weekdays = [...new Set(weekdays.split(',').map(Number))].sort(
      (a, b) => a - b,
    );
  return state;
}
export function sourceSearchRangeValid(
  range: { min: unknown; max: unknown } | null,
) {
  return range !== null && (range.min !== null || range.max !== null);
}
function fixed(value: number | null) {
  if (value === null) return '';
  const text = Object.is(value, -0) ? '-0.0' : value.toFixed(1);
  return text.endsWith('.0') ? text.slice(0, -2) : text;
}
export function sourceSearchScoreToken(range: SourceSearchDoubleRange) {
  return `${fixed(range.min)}..${fixed(range.max)}`;
}
export function sourceSearchRankToken(range: SourceSearchIntRange) {
  return `${range.min ?? ''}..${range.max ?? ''}`;
}
export function sourceSearchSerialize(state: SourceSearchState) {
  if (state.id) return `id:${state.id}`;
  const tokens: string[] = [];
  if (state.keyword.trim()) tokens.push(state.keyword.trim());
  for (const tag of state.tags)
    if (tag.trim()) tokens.push(`tag:${tag.trim()}`);
  if (state.sort && state.sort !== 'heat') tokens.push(`sort:${state.sort}`);
  if (state.season) tokens.push(`season:${state.season}`);
  else if (state.dateRange?.start && state.dateRange.end)
    tokens.push(`date:${state.dateRange.start}..${state.dateRange.end}`);
  if (sourceSearchRangeValid(state.rankRange))
    tokens.push(`rank:${sourceSearchRankToken(state.rankRange!)}`);
  if (sourceSearchRangeValid(state.scoreRange))
    tokens.push(`score:${sourceSearchScoreToken(state.scoreRange!)}`);
  if (state.weekdays.length)
    tokens.push(
      `weekday:${[...new Set(state.weekdays)].sort((a, b) => a - b).join(',')}`,
    );
  return tokens.join(' ').trim();
}
/** Preserve the current Source's month arguments: DateTime(year,startMonth-1)
 * and DateTime(year,startMonth+2). This yields Dec–Mar for Q1, not Jan–Apr. */
export function sourceSearchSeasonDates(
  season: string,
): SourceSearchDateRange | null {
  const m = /^(\d{4})Q([1-4])$/i.exec(season);
  if (!m) return null;
  const year = Number(m[1]),
    startMonth = (Number(m[2]) - 1) * 3 + 1;
  const date = (month: number) => {
    const y = year + Math.floor((month - 1) / 12),
      n = ((((month - 1) % 12) + 12) % 12) + 1;
    return `${String(y).padStart(4, '0')}-${String(n).padStart(2, '0')}-01`;
  };
  return { start: date(startMonth - 1), end: date(startMonth + 2) };
}
export function sourceSearchEffectiveDates(state: SourceSearchState) {
  return (
    state.dateRange ??
    (state.season ? sourceSearchSeasonDates(state.season) : null)
  );
}
export function sourceSearchAdvanced(state: SourceSearchState) {
  return !!(
    state.tags.length ||
    state.sort !== 'heat' ||
    state.season ||
    state.dateRange ||
    sourceSearchRangeValid(state.rankRange) ||
    sourceSearchRangeValid(state.scoreRange) ||
    state.weekdays.length
  );
}
export function sourceSearchSummary(state: SourceSearchState) {
  return [
    ...state.tags,
    ...(state.season
      ? [state.season]
      : state.dateRange
        ? [`${state.dateRange.start} 至 ${state.dateRange.end}`]
        : []),
    ...(sourceSearchRangeValid(state.scoreRange)
      ? [`评分 ${sourceSearchScoreToken(state.scoreRange!)}`]
      : []),
    ...(sourceSearchRangeValid(state.rankRange)
      ? [`排名 ${sourceSearchRankToken(state.rankRange!)}`]
      : []),
    ...(state.weekdays.length
      ? [`周${state.weekdays.map(day => '一二三四五六日'[day - 1]).join('、')}`]
      : []),
  ].join(' · ');
}
export function sourceSearchReadable(query: string) {
  const state = sourceSearchParse(query),
    summary = sourceSearchSummary(state);
  return [
    ...(state.keyword ? [state.keyword] : []),
    ...(state.id ? [`条目 ${state.id}`] : []),
    ...(summary ? [summary] : []),
    ...(state.sort !== 'heat'
      ? [`${sourceSearchSortLabels[state.sort] ?? '热度'}排序`]
      : []),
  ].join(' · ');
}
export function sourceSearchMetrics(
  width: number,
  height: number,
  scaled16: number,
  searched: boolean,
) {
  const horizontal = width >= 700 ? 32 : 20,
    contentWidth = Math.min(searched ? 1120 : 760, width - horizontal * 2);
  const columns = Math.max(2, Math.floor(contentWidth / 180));
  return {
    contentWidth,
    inset: (width - contentWidth) / 2,
    columns,
    cardWidth: (contentWidth - (columns - 1) * 12) / columns,
    pinSearch: searched && height >= 420 && scaled16 <= 24,
  };
}

function sourceDoubleString(value: number) {
  if (Object.is(value, -0)) return '-0.0';
  const text = String(value);
  return Number.isFinite(value) && !text.includes('.') && !/[eE]/.test(text)
    ? text + '.0'
    : text;
}
/** Source buildBangumiSearchParams, including rank-sort default and the Dart
 * double interpolations in rating operators. Rank strings retain int64 digits. */
export function sourceSearchRequest(state: SourceSearchState) {
  const range = <T>(
    r: { min: T | null; max: T | null },
    format: (n: T) => string,
  ) => [
    ...(r.min !== null ? [`>=${format(r.min)}`] : []),
    ...(r.max !== null ? [`<=${format(r.max)}`] : []),
  ];
  const dates = sourceSearchEffectiveDates(state);
  return {
    keyword: state.keyword,
    sort: state.sort,
    filter: {
      type: [2],
      tag: state.tags,
      rank: sourceSearchRangeValid(state.rankRange)
        ? range(state.rankRange!, String)
        : [state.sort === 'rank' ? '>0' : '>=0', '<=99999'],
      nsfw: false,
      ...(dates?.start && dates.end
        ? { air_date: [`>=${dates.start}`, `<${dates.end}`] }
        : {}),
      ...(sourceSearchRangeValid(state.scoreRange)
        ? { rating: range(state.scoreRange!, sourceDoubleString) }
        : {}),
      ...(state.weekdays.length
        ? { air_weekday: [...new Set(state.weekdays)].sort((a, b) => a - b) }
        : {}),
    },
  };
}
