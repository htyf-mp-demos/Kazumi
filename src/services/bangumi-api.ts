import { publicBangumiRequestUrl } from './bangumi-public-route';
import type { BangumiMirror } from '@/stores/bangumi-proxy-store';
import { bangumiPublicUrl } from '@/services/network-acceleration';
import { parseBangumiItem, type BangumiItem } from '@/types/bangumi';
import { useSettingsStore } from '@/stores/settings-store';
import { loadSubjectInterest } from '@/services/bangumi-account';
import {
  sourceSearchRequest,
  type SourceSearchState,
} from '@/utils/source-search';
import type { SourceSearchPage } from '@/services/source-search-session';
import { log } from '@/services/logger';
import { abortableRequest } from '@/collector/http/abortable-request';
import { receiveSourceXhrText } from '@/collector/http/source-xhr-text';

/** Source PopularController uses the cached mirror list or official rank query. */
export async function fetchPopularSubjects(
  tag = '',
  offset = 0,
): Promise<BangumiItem[]> {
  if (useSettingsStore.getState().settings.bangumiAcceleration === 'ech')
    bangumiPublicUrl('https://next.bgm.tv');
  const mirror =
    useSettingsStore.getState().settings.bangumiAcceleration === 'mirror';
  const headers = DEFAULT_POPULAR_HEADERS;
  let json: any;
  if (mirror) {
    const query = `${tag ? `tag=${encodeURIComponent(tag)}&` : ''}limit=24&offset=${offset}`;
    json = await fetchJsonFromMirrors(
      [{ url: 'https://api.kazumi.fyi', headers }],
      `/kazumi/v1/popular/subjects?${query}`,
    );
  } else if (!tag) {
    json = await fetchJsonFromMirrors(
      [{ url: 'https://next.bgm.tv', headers }],
      `/p1/trending/subjects?type=2&limit=24&offset=${offset}`,
    );
  } else {
    const rank = Math.floor(Math.random() * 8000) + 1;
    json = await fetchJsonFromMirrors(
      [{ url: 'https://api.bgm.tv', headers }],
      '/v0/search/subjects?limit=100&offset=0',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          keyword: '',
          sort: 'rank',
          filter: {
            type: [2],
            tag: [tag],
            rank: [`>${rank}`, '<=99999'],
            nsfw: false,
          },
        }),
      },
    );
  }
  const rows: Record<string, unknown>[] = Array.isArray(json)
    ? json
    : (json.data ?? []);
  return rows
    .map(row => (!mirror && !tag ? row.subject : row))
    .filter(
      (row): row is Record<string, unknown> => !!row && typeof row === 'object',
    )
    .map(parseBangumiItem)
    .filter(item => item.id > 0);
}
const DEFAULT_POPULAR_HEADERS = {
  Accept: 'application/json',
  'User-Agent': 'Predidit/Kazumi (https://github.com/Predidit/Kazumi)',
};
function publicMirrors(kind: 'next' | 'api'): BangumiMirror[] {
  return [
    {
      url: bangumiPublicUrl(
        kind === 'next' ? 'https://next.bgm.tv' : 'https://api.bgm.tv',
      ),
      headers: DEFAULT_POPULAR_HEADERS,
    },
  ];
}

/**
 * 从镜像列表中获取数据
 * @param mirrors 镜像列表
 * @param path 路径
 * @param init 额外请求配置（headers 会与镜像 headers 合并）
 */
export async function fetchFromMirrors(
  mirrors: readonly BangumiMirror[],
  path: string,
  init?: RequestInit,
): Promise<Response> {
  let lastError: Error | null = null;
  for (const mirror of mirrors) {
    const url = publicBangumiRequestUrl(
      `${mirror.url.replace(/\/+$/, '')}${path}`,
      init?.method,
    );
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch(url, {
        ...init,
        signal: init?.signal ?? controller.signal,
        headers: {
          ...mirror.headers,
          ...(init?.headers as Record<string, string> | undefined),
        },
      });
      if (response.ok) {
        return response;
      }
      lastError = new Error(`HTTP ${response.status}`);
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError ?? new Error('所有 Bangumi 镜像均不可用');
}

/** Use RN's observable XHR progress for supported public JSON requests. Fetch
 * fallback bounds an unobservable body as a total budget; late completions
 * cannot publish stale data. */
export async function fetchJsonFromMirrors(
  mirrors: readonly BangumiMirror[],
  path: string,
  init?: RequestInit,
): Promise<any> {
  const caller = init?.signal;
  const body = init?.body;
  const headers = init?.headers;
  const canObserveXhr =
    typeof globalThis.XMLHttpRequest === 'function' &&
    (body == null || typeof body === 'string') &&
    (!headers || Object.getPrototypeOf(headers) === Object.prototype) &&
    Object.keys(init ?? {}).every(key =>
      ['method', 'headers', 'body', 'signal'].includes(key),
    );
  let lastError: Error | null = null;
  for (const mirror of mirrors) {
    if (caller?.aborted) throw caller.reason ?? new Error('请求已取消');
    const url = publicBangumiRequestUrl(
      `${mirror.url.replace(/\/+$/, '')}${path}`,
      init?.method,
    );
    if (canObserveXhr) {
      try {
        const result = await receiveSourceXhrText(
          url,
          {
            method: init?.method ?? 'GET',
            headers: {
              ...mirror.headers,
              ...(headers as Record<string, string> | undefined),
            },
            ...(typeof body === 'string' ? { body } : {}),
          },
          caller ?? undefined,
        );
        return JSON.parse(result.text);
      } catch (error) {
        if (caller?.aborted) throw caller.reason ?? error;
        lastError = error instanceof Error ? error : new Error(String(error));
        continue;
      }
    }
    const controller = new AbortController();
    const cancel = () => controller.abort(caller?.reason);
    caller?.addEventListener('abort', cancel, { once: true });
    const timeout = () => controller.abort(new Error('Bangumi 请求超时'));
    let timer = setTimeout(timeout, 12000);
    try {
      const response = await abortableRequest(
        () => fetch(url, {
          ...init,
          signal: controller.signal,
          headers: {
            ...mirror.headers,
            ...(init?.headers as Record<string, string> | undefined),
          },
        }),
        controller.signal,
      );
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      clearTimeout(timer);
      timer = setTimeout(timeout, 12000);
      return await abortableRequest(() => response.json(), controller.signal);
    } catch (error) {
      if (caller?.aborted) throw caller.reason ?? error;
      lastError = error instanceof Error ? error : new Error(String(error));
    } finally {
      clearTimeout(timer);
      caller?.removeEventListener('abort', cancel);
    }
  }
  throw lastError ?? new Error('所有 Bangumi 镜像均不可用');
}
/**
 * 获取热门番剧
 * @param offset 偏移量
 * @param limit 每页条数
 * @param type 类型
 * @returns 热门番剧
 */
export async function fetchTrendingSubjects(
  offset = 0,
  limit = 24,
  type = 2,
): Promise<BangumiItem[]> {
  const json = await fetchJsonFromMirrors(
    publicMirrors('next'),
    `/p1/trending/subjects?type=${type}&limit=${limit}&offset=${offset}`,
  );
  const parsed = json as {
    data?: Array<{ subject?: Record<string, unknown> }>;
  };
  return (parsed.data ?? [])
    .map(entry => entry.subject)
    .filter((item): item is Record<string, unknown> => !!item)
    .map(parseBangumiItem)
    .filter(item => item.id > 0);
}
/**
 * 获取每日放送
 * @returns 每日放送
 */
export async function fetchCalendar(): Promise<BangumiItem[][]> {
  const json = await fetchJsonFromMirrors(
    publicMirrors('next'),
    '/p1/calendar',
  );
  const parsed = json as Record<
    string,
    Array<{ subject?: Record<string, unknown> }>
  >;
  const calendar: BangumiItem[][] = [];
  for (let weekday = 1; weekday <= 7; weekday += 1) {
    const dayList = parsed[String(weekday)] ?? [];
    calendar.push(
      dayList
        .map(entry => entry.subject)
        .filter((item): item is Record<string, unknown> => !!item)
        .map(parseBangumiItem)
        .filter(item => item.id > 0),
    );
  }
  return calendar;
}
/**
 * 搜索番剧
 * @param keyword 搜索关键词
 * @param offset 偏移量
 * @param limit 每页条数
 * @returns 搜索结果
 */
export async function searchBangumiSubjects(
  keyword: string,
  offset = 0,
  limit = 20,
  filters: SearchFilters = {},
): Promise<BangumiItem[]> {
  const trimmed = keyword.trim();
  const json = await fetchJsonFromMirrors(
    publicMirrors('api'),
    `/v0/search/subjects?type=2&limit=${limit}&offset=${offset}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(buildSearchBody(trimmed, filters)),
    },
  );
  const parsed = json as {
    data?: Array<Record<string, unknown>>;
  };
  return (parsed.data ?? []).map(parseBangumiItem).filter(item => item.id > 0);
}

/** Source search preserves raw response length independently of accepted rows.
 * A null page represents transport/envelope failure; invalid individual rows
 * are skipped. Source resolves name_cn/nameCN/name before rejecting empty titles. */
export async function fetchSourceSearchPage(
  state: SourceSearchState,
  offset = 0,
): Promise<SourceSearchPage | null> {
  try {
    const json = await fetchJsonFromMirrors(
      publicMirrors('api'),
      `/v0/search/subjects?limit=20&offset=${offset}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(sourceSearchRequest(state)),
      },
    );
    const data: unknown = json.data;
    if (!Array.isArray(data)) throw Error('Invalid search response');
    const items: BangumiItem[] = [];
    for (const row of data) {
      if (!row || typeof row !== 'object' || Array.isArray(row)) continue;
      try {
        const sourceTitle =
          (row.name_cn ?? '') === ''
            ? (row.nameCN ?? '') === ''
              ? row.name
              : row.nameCN
            : row.name_cn;
        if (typeof sourceTitle !== 'string')
          throw Error('Invalid subject title');
        const item = parseBangumiItem(row);
        item.nameCn = sourceTitle;
        if (item.nameCn !== '') items.push(item);
      } catch (error) {
        log(
          `Network: resolve search results failed: ${String(error)}`,
          'error',
        );
      }
    }
    return { items, rawCount: data.length };
  } catch (error) {
    log(`Network: unknown search problem: ${String(error)}`, 'error');
    return null;
  }
}

/** 与源 SearchParser / buildBangumiSearchParams 对齐，日期为 ISO 日期。 */
export type SearchFilters = {
  sort?: 'heat' | 'rank' | 'score' | 'match';
  tags?: string[];
  startDate?: string;
  endDate?: string;
  minScore?: number;
  maxScore?: number;
  minRank?: number;
  maxRank?: number;
  weekdays?: number[];
};
export function buildSearchBody(keyword: string, f: SearchFilters) {
  return {
    keyword,
    sort: f.sort ?? 'heat',
    filter: {
      type: [2],
      tag: f.tags ?? [],
      nsfw: false,
      rank: [`>=${f.minRank ?? 0}`, `<=${f.maxRank ?? 99999}`],
      ...(f.startDate || f.endDate
        ? {
            air_date: [
              f.startDate ? `>=${f.startDate}` : '',
              f.endDate ? `<${f.endDate}` : '',
            ].filter(Boolean),
          }
        : {}),
      ...(f.minScore != null || f.maxScore != null
        ? {
            rating: [
              f.minScore != null ? `>=${f.minScore}` : '',
              f.maxScore != null ? `<=${f.maxScore}` : '',
            ].filter(Boolean),
          }
        : {}),
      ...(f.weekdays?.length ? { air_weekday: f.weekdays } : {}),
    },
  };
}
/**
 * 获取番剧详情
 * @param id 番剧ID
 * @returns 番剧详情
 */
export async function fetchPublicBangumiSubject(
  id: number | string,
): Promise<BangumiItem> {
  const json = await fetchJsonFromMirrors(
    publicMirrors('next'),
    `/p1/subjects/${id}`,
  );
  return parseBangumiItem(json as Record<string, unknown>);
}

export async function fetchBangumiSubject(
  id: number | string,
): Promise<BangumiItem> {
  const item = await fetchPublicBangumiSubject(id),
    settings = useSettingsStore.getState().settings;
  if (settings.bangumiSyncEnable && settings.bangumiAccessToken.trim()) {
    const token = settings.bangumiAccessToken;
    try {
      const interest = await loadSubjectInterest(id, token);
      const current = useSettingsStore.getState().settings;
      if (current.bangumiSyncEnable && current.bangumiAccessToken === token)
        item.interest = interest;
    } catch (error) {
      log(`Bangumi: subject interest unavailable: ${String(error)}`, 'warning');
    }
  }
  return item;
}
