import {
  decodeSourceRuleJson as decodeRuleJson,
  encodeSourceRuleJson,
  sourceRuleValueText as ruleValueText,
  isSourceRuleMap,
} from '@/collector/parse/source-rule-values';
import { sourceRuleUppercase } from '@/content/source-rule-uppercase';
import { PLUGIN_API_LEVEL } from '@/collector/constants';
import {
  validateApiSearchConfig,
  validateApiChapterConfig,
  validateApiEditorRequest,
  ApiRuleFormatError,
  type ApiSearchConfig,
  type ApiChapterConfig,
  type ApiRequestConfig,
} from '@/collector/engine/api-stage';
import type { PluginRule } from '@/collector/models/plugin-rule';
import { RuleJsonFormatError } from '@/collector/parse/rule-json';

export type ApiEditorDraft = {
  method: string;
  url: string;
  headers: string;
  query: string;
  bodyType: NonNullable<ApiRequestConfig['bodyType']>;
  body: string;
  listPath: string;
  namePath: string;
  sourcePath: string;
  sourceTemplate: string;
  format: 'nested' | 'delimited';
  roadsPath: string;
  roadNamePath: string;
  episodesPath: string;
  episodeNamePath: string;
  episodeUrlPath: string;
  roadNamesPath: string;
  roadEpisodesPath: string;
  roadSeparator: string;
  episodeSeparator: string;
  fieldSeparator: string;
  variables: string;
  pageUrl: string;
  pageQuery: string;
};
const pretty = (value: unknown) =>
  value == null ? '' : encodeSourceRuleJson(value, '  ');
class EditorFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FormatException';
  }
}
/** Flutter displays Object.toString(), including the validation exception type.
 * Keep this presentation mapping local to the editor, without changing crawler
 * errors consumed by other pages. Native failures retain their actual type. */
export function ruleEditorErrorText(reason: unknown): string {
  return reason instanceof ApiRuleFormatError
    ? `ApiRuleFormatException: ${reason.message}`
    : String(reason);
}
export function apiEditorDraft(
  config?: ApiSearchConfig | ApiChapterConfig,
): ApiEditorDraft {
  const search = config as ApiSearchConfig | undefined,
    chapter = config as ApiChapterConfig | undefined,
    request = config?.request;
  return {
    method: sourceRuleUppercase(request?.method ?? 'GET'),
    url: request?.url ?? '',
    headers: pretty(request?.headers ?? {}),
    query: pretty(request?.query ?? {}),
    bodyType: request?.bodyType ?? 'none',
    body: pretty(request?.body),
    listPath: search?.listPath ?? '$.data[*]',
    namePath: search?.namePath ?? '$.name',
    sourcePath: search?.sourcePath ?? '$.url',
    sourceTemplate: search?.sourceTemplate ?? '',
    format: chapter?.format ?? 'nested',
    roadsPath: chapter?.roadsPath ?? '$.data.roads[*]',
    roadNamePath: chapter?.roadNamePath ?? '$.name',
    episodesPath: chapter?.episodesPath ?? '$.episodes[*]',
    episodeNamePath: chapter?.episodeNamePath ?? '$.name',
    episodeUrlPath: chapter?.episodeUrlPath ?? '$.url',
    roadNamesPath: chapter?.roadNamesPath ?? '',
    roadEpisodesPath: chapter?.roadEpisodesPath ?? '',
    roadSeparator: chapter?.roadSeparator ?? '$$$',
    episodeSeparator: chapter?.episodeSeparator ?? '#',
    fieldSeparator: chapter?.fieldSeparator ?? '$',
    variables: pretty(chapter?.variables ?? {}),
    pageUrl: chapter?.episodePage?.url ?? '',
    pageQuery: pretty(chapter?.episodePage?.query),
  };
}
function json(text: string, label: string): unknown {
  try {
    return text.trim() ? decodeRuleJson(text.trim()) : {};
  } catch (error) {
    if (!(error instanceof RuleJsonFormatError)) throw error;
    throw new EditorFormatError(`${label} 不是有效 JSON：${error.message}`);
  }
}
function map(text: string, label: string): Record<string, unknown> {
  // Source map fields expose the decoder's full line/caret diagnostic; only
  // request bodies wrap the decoder message with a field label.
  const value = text.trim() ? decodeRuleJson(text.trim()) : {};
  if (!isSourceRuleMap(value))
    throw new EditorFormatError(`${label} 必须是 JSON 对象`);
  return value as Record<string, unknown>;
}
function request(
  draft: ApiEditorDraft,
  label: string,
  trim: boolean,
): ApiRequestConfig {
  // Source evaluates constructor arguments in order: headers, query, then body.
  const headers = map(draft.headers, `${label}请求头`),
    query = map(draft.query, `${label}查询参数`);
  const body =
    draft.bodyType === 'none' ? null : json(draft.body, `${label}请求体`);
  if (
    draft.bodyType === 'form' &&
    (!body || typeof body !== 'object' || Array.isArray(body))
  )
    throw new EditorFormatError(`${label}请求体 在表单模式下必须是 JSON 对象`);
  return {
    method: draft.method,
    url: trim ? draft.url.trim() : draft.url,
    headers,
    query,
    bodyType: draft.bodyType,
    body,
  };
}
/** Source builds both API drafts, validates only the active API modes and preserves inactive fields. */
export function buildEditorRule(
  rule: PluginRule,
  search: ApiEditorDraft,
  chapter: ApiEditorDraft,
): PluginRule {
  const trim = (text: string) =>
    rule.searchMode === 'api' ? text.trim() : text;
  const searchApiConfig: ApiSearchConfig = {
    request: request(search, '搜索', rule.searchMode === 'api'),
    listPath: trim(search.listPath),
    namePath: trim(search.namePath),
    sourcePath: trim(search.sourcePath),
    sourceTemplate: trim(search.sourceTemplate),
  };
  // _buildSearchApiConfig completes validation before Source builds chapters.
  // An invalid hidden chapter draft must not mask the active search error.
  if (rule.searchMode === 'api') {
    if (!searchApiConfig.request.url)
      throw new EditorFormatError('搜索请求地址不能为空');
    validateApiEditorRequest(searchApiConfig.request, { keyword: 'test' });
    validateApiSearchConfig(searchApiConfig);
  }
  const pageUrl = chapter.pageUrl.trim();
  const variables = Object.fromEntries(
    Object.entries(map(chapter.variables, '选集响应变量')).map(
      ([key, value]) => [key, ruleValueText(value)],
    ),
  );
  const chapterApiConfig: ApiChapterConfig = {
    request: request(chapter, '选集', true),
    format: chapter.format,
    roadsPath: chapter.roadsPath.trim(),
    roadNamePath: chapter.roadNamePath.trim(),
    episodesPath: chapter.episodesPath.trim(),
    episodeNamePath: chapter.episodeNamePath.trim(),
    episodeUrlPath: chapter.episodeUrlPath.trim(),
    roadNamesPath: chapter.roadNamesPath.trim(),
    roadEpisodesPath: chapter.roadEpisodesPath.trim(),
    roadSeparator: chapter.roadSeparator,
    episodeSeparator: chapter.episodeSeparator,
    fieldSeparator: chapter.fieldSeparator,
    variables,
    ...(pageUrl
      ? {
          episodePage: {
            url: pageUrl,
            query: map(chapter.pageQuery, '播放页查询参数'),
          },
        }
      : {}),
  };
  if (rule.chapterMode === 'api') {
    if (!chapterApiConfig.request.url)
      throw new EditorFormatError('选集请求地址不能为空');
    validateApiEditorRequest(chapterApiConfig.request, { source: 'test' });
    validateApiChapterConfig(chapterApiConfig);
  }
  return {
    ...rule,
    api:
      rule.searchMode === 'api' || rule.chapterMode === 'api'
        ? String(PLUGIN_API_LEVEL)
        : rule.api,
    searchApiConfig,
    chapterApiConfig,
  };
}

export function ruleModeSummary(
  searchMode?: string,
  chapterMode?: string,
  host?: string,
) {
  const label = (mode?: string) => (mode === 'api' ? 'API' : 'XPath');
  const modes = `搜索 ${label(searchMode)} · 选集 ${label(chapterMode)}`;
  return host ? `${host} · ${modes}` : modes;
}
