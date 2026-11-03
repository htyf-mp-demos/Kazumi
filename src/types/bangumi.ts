export type BangumiUser = {
  id: number;
  username: string;
  nickname: string;
  avatar: { large?: string; medium?: string; small?: string };
};
export type BangumiInterest = {
  rate: number;
  comment: string;
  updatedAt: number;
  tags: string[];
  user?: BangumiUser;
};
/** 与 Kazumi `BangumiItem` 对齐的核心字段 */
export type BangumiItem = {
  id: number;
  type: number;
  name: string;
  nameCn: string;
  summary: string;
  airDate: string;
  airWeekday: number;
  rank: number;
  images: Record<string, string>;
  tags: Array<{
    name: string;
    count?: number;
    totalCount?: number;
    total_cont?: number;
  }>;
  ratingScore: number;
  aliases?: string[];
  info?: string;
  /** Source calendar metadata, separate from scored/user tags. */
  metaTags?: string[];
  votes?: number;
  votesCount?: number[];
  eps?: number;
  interest?: BangumiInterest | null;
};

/** 收藏类型，见 Kazumi `CollectType` */
export const CollectType = {
  none: 0,
  watching: 1,
  planToWatch: 2,
  onHold: 3,
  watched: 4,
  abandoned: 5,
} as const;

export type CollectTypeValue = (typeof CollectType)[keyof typeof CollectType];

export const COLLECT_TAB_LABELS = [
  '在看',
  '想看',
  '搁置',
  '看过',
  '抛弃',
] as const;

export const COLLECT_TAB_TYPES: CollectTypeValue[] = [
  CollectType.watching,
  CollectType.planToWatch,
  CollectType.onHold,
  CollectType.watched,
  CollectType.abandoned,
];

export type CollectedBangumi = {
  bangumi: BangumiItem;
  type: CollectTypeValue;
  updatedAt: number;
  /** Local alias edits do not change the source collection date/order. */
  aliasesUpdatedAt?: number;
  /** Source Hive DateTime adapter identity, retained across remote restores. */
  sourceHiveDate?: { utc: boolean; legacy: boolean };
  rating?: number;
  comment?: string;
  tags?: string[];
  progress?: number;
};

export type WatchHistoryItem = {
  /** Lossless Source history wire record; UI indices remain zero-based. */
  sourceHistoryJson?: string;
  sourceHistoryImported?: boolean;
  sourceEpisodePageUrl?: string;
  entryKind?: 'online' | 'offline';
  sourceUrl?: string;
  id: string;
  bangumi: BangumiItem;
  pluginName: string;
  episodeIndex: number;
  roadIndex: number;
  episodeName: string;
  episodeHref: string;
  progressMs: number;
  lastWatchTime: number;
  progresses?: Record<string, number>;
  durations?: Record<string, number>;
  progressUpdatedAt?: Record<string, number>;
  roads?: { name: string; data: string[]; identifier: string[] }[];
  sourceTitle?: string;
  offlineEpisodeIndex?: number;
  videoUrl?: string;
};

function extractNameCnFromInfobox(json: Record<string, unknown>): string {
  const infobox = json.infobox;
  if (!Array.isArray(infobox)) {
    return '';
  }
  for (const item of infobox) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const entry = item as Record<string, unknown>;
    const key = String(entry.key ?? '');
    if (key !== '中文名' && key !== '简体中文名' && key !== '港台译名') {
      continue;
    }
    const raw = entry.values ?? entry.value;
    if (Array.isArray(raw) && raw.length > 0) {
      const first = raw[0];
      if (first && typeof first === 'object' && 'v' in first) {
        return String((first as Record<string, unknown>).v ?? '').trim();
      }
      return String(first).trim();
    }
    if (raw != null) {
      return String(raw).trim();
    }
  }
  return '';
}

function resolveNameCn(json: Record<string, unknown>): string {
  const fromField = String(
    json.name_cn ?? json.nameCn ?? json.nameCN ?? '',
  ).trim();
  if (fromField) {
    return fromField;
  }
  return extractNameCnFromInfobox(json);
}
export function parseBangumiItem(json: Record<string, unknown>): BangumiItem {
  const rating = json.rating as Record<string, unknown> | undefined;
  const images = (json.images as Record<string, string>) ?? {
    large: String(json.image ?? ''),
  };
  const tagsRaw = json.tags;
  const interest =
    json.interest && typeof json.interest === 'object'
      ? (json.interest as Record<string, unknown>)
      : null;
  const tags = Array.isArray(tagsRaw)
    ? tagsRaw
        .filter(
          (t): t is Record<string, unknown> => !!t && typeof t === 'object',
        )
        .map(t => ({
          name: String(t.name ?? ''),
          count: Number(t.count ?? 0),
          ...(t.total_cont === undefined
            ? {}
            : { totalCount: Number(t.total_cont) }),
        }))
        .filter(t => t.name)
    : [];

  return {
    id: Number(json.id ?? 0),
    type: Number(json.type ?? 2),
    name: String(json.name ?? ''),
    nameCn: resolveNameCn(json),
    summary: String(json.summary ?? ''),
    airDate: String(
      json.date ??
        (json.airtime as Record<string, unknown>)?.date ??
        json.air_date ??
        json.airDate ??
        '',
    ),
    airWeekday: Number(json.air_weekday ?? json.airWeekday ?? 0),
    rank: Number(rating?.rank ?? json.rank ?? 0),
    images,
    tags,
    ratingScore: Number(rating?.score ?? json.ratingScore ?? 0),
    aliases: parseInfoFields(json.infobox)
      .filter(x => x.key === '别名')
      .map(x => x.value),
    info: String(
      json.info ??
        parseInfoFields(json.infobox)
          .map(x => `${x.key}：${x.value}`)
          .join('\n'),
    ),
    metaTags: Array.isArray(json.metaTags)
      ? [
          ...new Set(
            json.metaTags
              .filter((tag): tag is string => typeof tag === 'string')
              .map(tag => tag.trim())
              .filter(Boolean),
          ),
        ]
      : [],
    votes: Number(rating?.total ?? 0),
    votesCount: Array.isArray(rating?.count)
      ? rating.count.map(Number)
      : rating?.count && typeof rating.count === 'object'
        ? Array.from({ length: 10 }, (_, i) =>
            Number(
              (rating.count as Record<string, unknown>)[String(i + 1)] ?? 0,
            ),
          )
        : [],
    eps: Number(json.eps ?? json.total_episodes ?? 0),
    interest: interest
      ? {
          rate: Number(interest.rate ?? 0),
          comment: String(interest.comment ?? ''),
          updatedAt: Number(interest.updatedAt ?? 0),
          tags: Array.isArray(interest.tags)
            ? interest.tags.map(tag =>
                typeof tag === 'string' ? tag : String(tag?.name ?? ''),
              )
            : [],
          user: interest.user as BangumiUser | undefined,
        }
      : null,
  };
}

export function getBangumiCover(item: BangumiItem): string {
  return (
    item.images.large ||
    item.images.common ||
    item.images.medium ||
    item.images.grid ||
    item.images.small ||
    ''
  );
}

/** 同时兼容 /p1 values、/v0 value 和带标签的别名。 */
export function parseInfoFields(
  raw: unknown,
): { key: string; value: string }[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.flatMap(entry => {
    if (!entry || typeof entry !== 'object') {
      return [];
    }
    const value = entry.values ?? entry.value;
    return [
      {
        key: String(entry.key ?? ''),
        value: (Array.isArray(value) ? value : [value])
          .map(v =>
            v && typeof v === 'object'
              ? `${v.k ? `${v.k}：` : ''}${v.v ?? ''}`
              : String(v ?? ''),
          )
          .filter(Boolean)
          .join(' / '),
      },
    ];
  });
}

export function getDisplayName(item: BangumiItem): string {
  return item.nameCn.trim() || item.name.trim() || '未知番剧';
}

export function getSecondaryName(item: BangumiItem): string | null {
  const primary = item.nameCn.trim();
  const original = item.name.trim();
  if (primary && original && primary !== original) {
    return original;
  }
  return null;
}
