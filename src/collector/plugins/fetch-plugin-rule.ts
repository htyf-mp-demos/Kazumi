export { fetchSourceCatalogRule } from './source-catalog-rule';
import {
  decodeSourceRuleJson,
  isSourceRuleMap,
  SourceRuleFormatError,
} from '../parse/source-rule-values';
/**
 * 远程规则加载：从 URL 或 KazumiRules 聚合列表 fetch 插件 JSON。
 *
 * 流程：normalizeRuleUrl → getFastestURL（GitHub 镜像竞速）→ fetch。
 * 支持 GitHub blob → raw 自动转换，以及 gh-proxy.org 前缀剥离。
 */
import { parsePluginRule, type PluginRule } from '../models/plugin-rule';
import { getFastestURL, githubMirrorCandidates } from '../utils';
import { rulesRepoUrl } from '@/services/network-acceleration';
import { requestSourceRulesRepoText } from '../http/source-rules-repo-client';
import { abortableRequest } from '../http/abortable-request';
import { HttpCancellationError } from '../http/source-site-errors';
import {
  parseSourceRuleCatalog,
  parseSourceRuleCatalogValue,
} from './source-rule-catalog';
import { log } from '@/services/logger';
import { sourceTrim } from '@/utils/source-string';

const GITHUB_BLOB_PATTERN =
  /^(https?:\/\/(?:[^/]+\/)*?)github\.com(\/[^/]+\/[^/]+)\/blob(\/.+)$/i;

/** 将 GitHub blob 链接转为 raw 链接，便于直接 fetch JSON */
export function normalizeRuleUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) {
    return trimmed;
  }

  const ghProxyMatch = trimmed.match(
    /^https?:\/\/gh-proxy\.org\/(https?:\/\/.+)$/i,
  );
  if (ghProxyMatch) {
    return normalizeRuleUrl(ghProxyMatch[1]);
  }

  const blobMatch = trimmed.match(GITHUB_BLOB_PATTERN);
  if (blobMatch) {
    const prefix = blobMatch[1] ?? 'https://';
    const repo = blobMatch[2] ?? '';
    const path = blobMatch[3] ?? '';
    return `${prefix}raw.githubusercontent.com${repo}${path}`;
  }

  return trimmed;
}

const OFFICIAL_RULES_ROOT =
  'https://raw.githubusercontent.com/Predidit/KazumiRules/main/';

/** normalize 后竞速选取可访问的 GitHub 镜像 URL */
async function resolveRuleFetchUrl(
  url: string,
  signal?: AbortSignal,
): Promise<string> {
  const normalized = normalizeRuleUrl(url);
  if (!normalized) {
    return normalized;
  }
  return normalized.startsWith(OFFICIAL_RULES_ROOT)
    ? rulesRepoUrl(normalized)
    : getFastestURL(normalized, signal);
}

/** A HEAD success does not guarantee a usable GET. Retry only external GitHub
 * imports; the official catalog must keep its explicitly selected network mode. */
async function fetchRuleData<T>(
  input: string,
  signal: AbortSignal | undefined,
  parse: (text: string) => T,
): Promise<T> {
  const normalized = normalizeRuleUrl(input);
  const candidates = normalized.startsWith(OFFICIAL_RULES_ROOT)
    ? []
    : githubMirrorCandidates(normalized);
  const selected = await resolveRuleFetchUrl(normalized, signal);
  if (!selected) throw new Error('规则 URL 不能为空');
  try {
    return parse(await requestSourceRulesRepoText(selected, signal));
  } catch (firstError) {
    if (signal?.aborted || firstError instanceof HttpCancellationError)
      throw firstError;
    const remaining = candidates.filter(url => url && url !== selected);
    if (!remaining.length) throw firstError;
    const controller = new AbortController();
    const cancel = () => controller.abort(signal?.reason);
    signal?.addEventListener('abort', cancel, { once: true });
    if (signal?.aborted) cancel();
    try {
      return await abortableRequest(
        () =>
          Promise.any(
            remaining.map(async url =>
              parse(await requestSourceRulesRepoText(url, controller.signal)),
            ),
          ),
        controller.signal,
      );
    } catch {
      if (signal?.aborted)
        throw new HttpCancellationError(normalized, signal.reason);
      throw firstError;
    } finally {
      signal?.removeEventListener('abort', cancel);
      controller.abort();
    }
  }
}

/** 从 URL 拉取并解析单条插件规则 JSON */
export async function fetchPluginRuleFromUrl(
  url: string,
  signal?: AbortSignal,
): Promise<PluginRule> {
  return fetchRuleData(url, signal, text => {
    const json = decodeSourceRuleJson(text);
    if (!isSourceRuleMap(json))
      throw new SourceRuleFormatError('Rule must be a JSON object');
    const rule = parsePluginRule(json as Record<string, unknown>);
    if (!sourceTrim(rule.name))
      throw new SourceRuleFormatError('规则名称不能为空');
    return rule;
  });
}

/** KazumiRules index.json 中的单条插件元信息，对应 Kazumi `PluginHTTPItem` */
export type KazumiPluginListItem = {
  /** 插件规则 name，可用于 buildKazumiRuleUrl 拼出 JSON 地址 */
  name: string;
  /** 规则版本号 */
  version: string;
  /** 是否支持原生播放器 */
  useNativePlayer: boolean;
  /** 是否启用了 antiCrawlerConfig.enabled */
  antiCrawlerEnabled: boolean;
  /** 规则作者 */
  author: string;
  /** 最后更新时间戳（Unix 秒或毫秒，取决于 index.json） */
  lastUpdate: number;
};

/** KazumiRules 聚合列表默认地址（经 gh-proxy 加速） */
export const KAZUMI_RULES_INDEX_URL =
  'https://github.com/Predidit/KazumiRules/blob/main/index.json';

/** 根据聚合列表中的 name 拼出 KazumiRules 规则 JSON 的 GitHub blob 地址 */
export function buildKazumiRuleUrl(pluginName: string): string {
  const name = pluginName;
  if (!name) {
    return '';
  }
  return `https://github.com/Predidit/KazumiRules/blob/main/${encodeURIComponent(name)}.json`;
}

/** 拉取 KazumiRules 插件聚合列表 */
export async function fetchKazumiPluginList(
  indexUrl: string = KAZUMI_RULES_INDEX_URL,
  signal?: AbortSignal,
): Promise<KazumiPluginListItem[]> {
  if (!normalizeRuleUrl(indexUrl)) throw new Error('聚合列表 URL 不能为空');
  const { items, skippedItems } = await fetchRuleData(
    indexUrl,
    signal,
    parseSourceRuleCatalog,
  );
  if (skippedItems > 0)
    log(
      `Plugin: skipped ${skippedItems} invalid rule catalog item(s)`,
      'warning',
    );
  return items;
}

export function parseKazumiPluginList(json: unknown): KazumiPluginListItem[] {
  return parseSourceRuleCatalogValue(json).items;
}

/** 默认测试规则（xfdmneo）的 URL */
export const DEFAULT_RULE_URL = buildKazumiRuleUrl('xfdmneo');
