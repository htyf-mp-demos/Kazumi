import { bytesBase64, sha256 } from '@/utils/sha256';
import { useSettingsStore } from '@/stores/settings-store';
import { decodeSourceRuleJson } from '@/collector/parse/source-rule-values';
import { sourceDioRequestUrl } from '@/collector/http/source-dio-wire';
import { sourceUserAgents } from '@/content/source-user-agents';
import {
  danmakuRecord,
  danmakuString,
  readDanmakuInteger,
  parseSourceDanmaku,
  mergeDuplicateDanmaku,
  sourceDanmakuCanvasType,
  type DanmakuInteger,
  type DanmakuEntry,
} from '@/utils/source-danmaku';
export type { DanmakuEntry, DanmakuInteger } from '@/utils/source-danmaku';
export { mergeDuplicateDanmaku } from '@/utils/source-danmaku';
export type DanmakuEpisode = {
  episodeId: DanmakuInteger;
  episodeTitle: string;
};
export type DanmakuAnime = {
  animeId: DanmakuInteger;
  animeTitle: string;
  typeDescription: string;
};
export type DanmakuSearchResult = { animes: DanmakuAnime[]; hasMore: boolean };
export class DanmakuCredentialsRequired extends Error {
  constructor() {
    super('请在弹幕设置中配置弹弹play App ID 和 App Key');
  }
}
/** 签名算法逐字段遵循源 DanmakuClient / generateDandanSignature。 */
export function danmakuSignature(
  id: string,
  key: string,
  path: string,
  timestamp: number,
) {
  return bytesBase64(sha256(`${id}${timestamp}${path}${key}`));
}
async function api(path: string, query: Record<string, string> = {}) {
  const s = useSettingsStore.getState().settings;
  if (!s.dandanAppId || !s.dandanAppKey) {
    throw new DanmakuCredentialsRequired();
  }
  const timestamp = Math.floor(Date.now() / 1000);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const r = await fetch(
      sourceDioRequestUrl(`https://api.dandanplay.net${path}`, query),
      {
        signal: controller.signal,
        headers: {
          'user-agent':
            sourceUserAgents[
              Math.floor(Math.random() * sourceUserAgents.length)
            ],
          referer: '',
          'X-Auth': '1',
          'X-AppId': s.dandanAppId,
          'X-Timestamp': String(timestamp),
          'X-Signature': danmakuSignature(
            s.dandanAppId,
            s.dandanAppKey,
            path,
            timestamp,
          ),
        },
      },
    );
    if (!r.ok) {
      throw new Error(`弹幕请求失败 HTTP ${r.status}`);
    }
    const data = decodeSourceRuleJson(await r.text());
    return data;
  } finally {
    clearTimeout(timer);
  }
}
export async function searchDanmakuSources(
  title: string,
): Promise<DanmakuSearchResult> {
  const json = await api('/api/v2/search/episodes', {
    anime: title,
    v2: 'true',
  });
  const data = danmakuRecord(json);
  if (!Array.isArray(data.animes))
    throw new TypeError('Invalid DanmakuSearchResponse.animes');
  const hasMore = data.hasMore ?? false;
  if (typeof hasMore !== 'boolean')
    throw new TypeError('Invalid DanmakuSearchResponse.hasMore');
  return {
    animes: data.animes.map(value => {
      const anime = danmakuRecord(value);
      return {
        animeId: readDanmakuInteger(anime.animeId),
        animeTitle: danmakuString(anime.animeTitle),
        typeDescription: danmakuString(anime.typeDescription ?? ''),
      };
    }),
    hasMore,
  };
}
export async function searchDanmaku(title: string): Promise<DanmakuAnime[]> {
  return (await searchDanmakuSources(title)).animes;
}
function readEpisodeResponse(json: unknown): {
  animeId: DanmakuInteger;
  episodes: DanmakuEpisode[];
} {
  const data = danmakuRecord(json),
    bangumi = danmakuRecord(data.bangumi);
  // Source parses every episode before constructing the top-level fields.
  if (!Array.isArray(bangumi.episodes))
    throw new TypeError('Invalid DanmakuEpisodeResponse');
  const episodes = bangumi.episodes.map(value => {
    const row = danmakuRecord(value);
    return {
      episodeId: readDanmakuInteger(row.episodeId),
      episodeTitle: danmakuString(row.episodeTitle),
    };
  });
  const animeId = readDanmakuInteger(bangumi.animeId);
  readDanmakuInteger(data.errorCode);
  danmakuString(data.errorMessage);
  if (typeof data.success !== 'boolean')
    throw new TypeError('Invalid DanmakuEpisodeResponse.success');
  return { animeId, episodes };
}
export async function danmakuEpisodes(
  animeId: DanmakuInteger,
): Promise<DanmakuEpisode[]> {
  return readEpisodeResponse(await api(`/api/v2/bangumi/${animeId}`)).episodes;
}
/** Original automatic convention,including complete mapping DTO validation. */
export async function matchDanmaku(
  bgmId: number,
  episodeNumber: DanmakuInteger,
  onMapped?: (id: DanmakuInteger) => void,
) {
  const response = await api(`/api/v2/bangumi/bgmtv/${bgmId}`);
  const mapping = readEpisodeResponse(response);
  onMapped?.(mapping.animeId);
  if (mapping.animeId === 0) return [];
  return fetchDanmaku(
    `${mapping.animeId}${String(episodeNumber).padStart(4, '0')}`,
  );
}
export const parseDanmaku = parseSourceDanmaku;
export async function fetchDanmaku(id: DanmakuInteger) {
  const s = useSettingsStore.getState().settings;
  const conversion =
    s.danmakuChConvert === 1 ? 1 : s.danmakuChConvert === 2 ? 2 : 0;
  return parseDanmaku(
    await api(`/api/v2/comment/${id}`, {
      withRelated: 'true',
      chConvert: String(conversion),
    }),
  );
}
type SourceSelection = Partial<
  Pick<
    ReturnType<typeof useSettingsStore.getState>['settings'],
    'danmakuBiliBiliSource' | 'danmakuGamerSource' | 'danmakuDanDanSource'
  >
>;
export function isDanmakuSourceEnabled(
  entry: DanmakuEntry,
  settings: SourceSelection,
) {
  const bili = entry.source.includes('BiliBili'),
    gamer = entry.source.includes('Gamer');
  return !(
    (bili && settings.danmakuBiliBiliSource === false) ||
    (gamer && settings.danmakuGamerSource === false) ||
    (!bili && !gamer && settings.danmakuDanDanSource === false)
  );
}
/** Source, type and shield checks apply to the merged text, as in PlayerItem. */
export function filterDanmaku(
  entries: DanmakuEntry[],
  settings: Pick<
    ReturnType<typeof useSettingsStore.getState>['settings'],
    | 'danmakuTop'
    | 'danmakuScroll'
    | 'danmakuBottom'
    | 'danmakuShield'
    | 'danmakuDeduplication'
  > &
    Partial<
      Pick<
        ReturnType<typeof useSettingsStore.getState>['settings'],
        'danmakuBiliBiliSource' | 'danmakuGamerSource' | 'danmakuDanDanSource'
      >
    >,
) {
  return (
    settings.danmakuDeduplication ? mergeDuplicateDanmaku(entries) : entries
  ).filter(e => {
    if (!isDanmakuSourceEnabled(e, settings)) return false;
    if (
      !(sourceDanmakuCanvasType(e.type) === 4
        ? settings.danmakuBottom
        : sourceDanmakuCanvasType(e.type) === 5
          ? settings.danmakuTop
          : settings.danmakuScroll)
    )
      return false;
    return !settings.danmakuShield.some(word => {
      if (!word) return false;
      if (word.startsWith('/') && word.endsWith('/')) {
        if (word.length <= 2) return false;
        try {
          return new RegExp(word.slice(1, -1)).test(e.text);
        } catch {
          return false;
        }
      }
      return e.text.includes(word);
    });
  });
}
