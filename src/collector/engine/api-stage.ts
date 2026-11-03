import { sourceUriCanParse } from '../parse/source-uri';
import { hasSourceRequestHost } from '../parse/source-request-url';
import { sourceTrim } from '@/utils/source-string';
import {
  sourceRuleValueText as ruleValueText,
  SourceRuleNumber,
  encodeSourceRuleJson,
  decodeSourceRuleJson,
  sourceRuleTypeError,
  sourceRuleOrderedMap,
} from '../parse/source-rule-values';
import {
  sourceDioRequestUrl,
  sourceDioRequestBody,
  sourceUriReplaceQuery,
  sourceComponent,
} from '../http/source-dio-wire';
import { requestSourceSiteText } from '../http/source-site-request';
import { sourceRuleUppercase } from '@/content/source-rule-uppercase';
import type { PluginRule } from '../models/plugin-rule';
import type { Road } from '../models/road';
import type { PluginSearchResponse } from '../models/search-item';
import { globalCookieStore } from '../http/cookie-store';
import { resolveRuleUrl } from './road-stage';
import { buildPluginHttpHeaders } from '../http/headers';
import { RuleJsonFormatError } from '../parse/rule-json';
import { readSourceJsonPath } from '../parse/source-json-path';
import { assertSourceJsonPathRuntime } from '../parse/json-path-runtime';

export type ApiRequestConfig = {
  url: string;
  method?: string;
  headers?: Record<string, unknown>;
  query?: Record<string, unknown>;
  bodyType?: 'none' | 'json' | 'form';
  body?: unknown;
};
export type ApiSearchConfig = {
  request: ApiRequestConfig;
  listPath?: string;
  namePath?: string;
  sourcePath?: string;
  sourceTemplate?: string;
};
export type ApiChapterConfig = {
  request: ApiRequestConfig;
  format?: 'nested' | 'delimited';
  roadsPath?: string;
  roadNamePath?: string;
  episodesPath?: string;
  episodeNamePath?: string;
  episodeUrlPath?: string;
  roadNamesPath?: string;
  roadEpisodesPath?: string;
  roadSeparator?: string;
  episodeSeparator?: string;
  fieldSeparator?: string;
  variables?: Record<string, string>;
  episodePage?: { url: string; query?: Record<string, unknown> };
};
export class ApiRuleFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ApiRuleFormatException';
  }
}
/** Flutter validates the restricted surface before the JSONPath library parses
 * it. Editors must use this gate without evaluating a path against dummy data:
 * library syntax failures belong to the actual read/test stage. */
export function validateApiJsonPath(expression: string): void {
  if (!expression.startsWith('$'))
    throw new ApiRuleFormatError(`JSONPath 必须以 $ 开头: ${expression}`);
  for (let index = 1; index < expression.length; ) {
    if (expression[index] === '.') {
      const start = ++index;
      while (
        index < expression.length &&
        /[A-Za-z0-9_$-]/.test(expression[index])
      )
        index++;
      if (index === start)
        throw new ApiRuleFormatError(`不支持的 JSONPath: ${expression}`);
    } else if (expression[index] === '[') {
      const start = index++;
      let quote: string | undefined,
        escaped = false;
      for (; index < expression.length; index++) {
        const char = expression[index];
        if (escaped) escaped = false;
        else if (char === '\\') escaped = true;
        else if (quote) {
          if (char === quote) quote = undefined;
        } else if (char === "'" || char === '"') quote = char;
        else if (char === ']') break;
      }
      if (index === expression.length)
        throw new ApiRuleFormatError(`JSONPath 缺少 ]: ${expression}`);
      const content = expression.slice(start + 1, index).trim();
      const quoted =
        content.length >= 2 &&
        ((content.startsWith("'") && content.endsWith("'")) ||
          (content.startsWith('"') && content.endsWith('"')));
      if (!/^\d+$/.test(content) && content !== '*' && !quoted)
        throw new ApiRuleFormatError(`不支持的 JSONPath 片段: [${content}]`);
      index++;
    } else throw new ApiRuleFormatError(`不支持的 JSONPath: ${expression}`);
  }
}
/** Read source-supported properties, array indices and wildcards. A quoted '*'
 * is a literal object key; array indices never select numeric object keys. */
export function jsonPath(document: unknown, expression: string): unknown[] {
  validateApiJsonPath(expression);
  try {
    assertSourceJsonPathRuntime(expression);
    return readSourceJsonPath(document, expression);
  } catch (error) {
    throw new ApiRuleFormatError(
      `JSONPath 解析失败 ${expression}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

function template(
  input: string,
  vars: Record<string, unknown>,
  encode = false,
) {
  return input.replace(
    /(?<![A-Za-z0-9_])@([A-Za-z_][A-Za-z0-9_]*)/g,
    (_all, name: string) => {
      if (!Object.prototype.hasOwnProperty.call(vars, name))
        throw new ApiRuleFormatError(`缺少模板变量 @${name}`);
      const rendered = vars[name] == null ? '' : ruleValueText(vars[name]);
      return encode ? sourceComponent(rendered) : rendered;
    },
  );
}
function render(raw: unknown, vars: Record<string, unknown>): any {
  if (raw instanceof SourceRuleNumber) return raw;
  if (typeof raw === 'string') {
    const exact = /^@([A-Za-z_][A-Za-z0-9_]*)$/.exec(raw);
    if (exact) {
      if (!Object.prototype.hasOwnProperty.call(vars, exact[1]))
        throw new ApiRuleFormatError(`缺少模板变量 ${raw}`);
      return vars[exact[1]];
    }
    return template(raw, vars);
  }
  if (Array.isArray(raw)) return raw.map(value => render(value, vars));
  if (raw && typeof raw === 'object')
    return sourceRuleOrderedMap(
      Object.entries(raw).map(([key, value]) => [key, render(value, vars)]),
    );
  return raw;
}
function renderMap(
  raw: Record<string, unknown>,
  vars: Record<string, unknown>,
) {
  return sourceRuleOrderedMap(
    Object.entries(raw).map(([key, value]) => [
      template(key, vars),
      render(value, vars),
    ]),
  );
}
/** Prepare the same typed request used by Flutter's editor and rule engine.
 * This is local validation only; GET never evaluates its inactive body. */
export function prepareApiRuleRequest(
  config: ApiRequestConfig,
  vars: Record<string, unknown>,
) {
  const method = sourceRuleUppercase(config.method ?? 'GET');
  if (method !== 'GET' && method !== 'POST')
    throw new ApiRuleFormatError(`仅支持 GET/POST，当前为 ${method}`);
  if (!sourceTrim(config.url))
    throw new ApiRuleFormatError('API 请求 URL 不能为空');
  const url = template(sourceTrim(config.url), vars, true);
  if (!hasSourceRequestHost(url))
    throw new ApiRuleFormatError(`API 请求 URL 无效: ${url}`);
  const headers = renderMap(config.headers ?? {}, vars),
    query = renderMap(config.query ?? {}, vars),
    bodyType =
      config.bodyType === 'json' || config.bodyType === 'form'
        ? config.bodyType
        : 'none';
  return {
    method,
    url,
    headers,
    query,
    bodyType,
    body:
      method === 'POST' && bodyType !== 'none'
        ? render(config.body ?? null, vars)
        : null,
    includeCookies: true,
  };
}
/** Validate an editor request without sending network traffic. */
export function validateApiEditorRequest(
  config: ApiRequestConfig,
  vars: Record<string, unknown>,
): void {
  prepareApiRuleRequest(config, vars);
}
/** 保留原始响应用于三阶段诊断；请求超时/取消覆盖整个响应体。 */
export async function apiRequest(
  rule: PluginRule,
  config: ApiRequestConfig,
  vars: Record<string, unknown>,
  signal?: AbortSignal,
  onResponse?: (raw: string) => void,
): Promise<unknown> {
  return parseApiRuleResponse(
    await requestPreparedApiText(
      rule,
      prepareApiRuleRequest(config, vars),
      signal,
      onResponse,
    ),
  );
}

/** Build the actual API request once for HTTP and captcha navigation. */
export function buildPreparedApiTransport(
  rule: PluginRule,
  prepared: ReturnType<typeof prepareApiRuleRequest>,
) {
  const { method } = prepared,
    url = sourceDioRequestUrl(prepared.url, prepared.query);
  const cookie = globalCookieStore.getCookieHeader(rule.name, url);
  // Source API requests use execution-config baseUrl and explicit API headers.
  // Playback-only rule referer/userAgent fields must not leak into this stage.
  const headers = buildPluginHttpHeaders({
    referer: `${rule.baseUrl}/`,
    cookie,
    extra: { Connection: 'keep-alive' },
  });
  const explicitType = Object.entries(prepared.headers)
    .reverse()
    .find(([key]) => key.toLowerCase() === 'content-type');
  if (
    explicitType &&
    explicitType[1] != null &&
    typeof explicitType[1] !== 'string'
  )
    sourceRuleTypeError(explicitType[1], 'String?');
  for (const [key, value] of Object.entries(prepared.headers)) {
    const old = Object.keys(headers).find(
      name => name.toLowerCase() === key.toLowerCase(),
    );
    if (old) delete headers[old];
    if (value != null)
      headers[key] = Array.isArray(value)
        ? value.map(ruleValueText).join(', ')
        : ruleValueText(value);
  }
  const verifiedAgent = cookie
    ? globalCookieStore.getUserAgent(rule.name, url)
    : undefined;
  if (verifiedAgent) {
    for (const key of Object.keys(headers))
      if (key.toLowerCase() === 'user-agent') delete headers[key];
    headers['User-Agent'] = verifiedAgent;
  }
  let body: string | undefined;
  if (method === 'POST' && prepared.bodyType !== 'none') {
    const data = prepared.body;
    const contentType = Object.keys(headers).find(
      key => key.toLowerCase() === 'content-type',
    );
    if (!contentType && !explicitType)
      headers['Content-Type'] =
        prepared.bodyType === 'form'
          ? 'application/x-www-form-urlencoded'
          : 'application/json';
    if (
      !contentType &&
      explicitType &&
      explicitType[1] == null &&
      data != null &&
      (typeof data === 'string' ||
        (!Array.isArray(data) &&
          typeof data === 'object' &&
          !(data instanceof SourceRuleNumber)))
    )
      headers['Content-Type'] = 'application/json';
    const actualType = Object.keys(headers).find(
      key => key.toLowerCase() === 'content-type',
    );
    body = sourceDioRequestBody(data, actualType ? headers[actualType] : '');
  }
  return { url, method, headers, body };
}

/** Execute an already validated request; JSON parsing belongs to the response phase. */
export async function requestPreparedApiText(
  rule: PluginRule,
  prepared: ReturnType<typeof prepareApiRuleRequest>,
  signal?: AbortSignal,
  onResponse?: (raw: string) => void,
): Promise<string> {
  const { url, ...request } = buildPreparedApiTransport(rule, prepared);
  const { text: raw } = await requestSourceSiteText(url, request, signal);
  onResponse?.(raw);
  return raw;
}

export function parseApiRuleResponse(raw: string): unknown {
  try {
    return decodeSourceRuleJson(raw);
  } catch (error) {
    if (!(error instanceof RuleJsonFormatError)) throw error;
    throw new ApiRuleFormatError(`API 响应不是有效 JSON: ${error.message}`);
  }
}

const value = (node: unknown, path: string) => jsonPath(node, path)[0];
const text = (v: unknown): string =>
  v == null ? '' : typeof v === 'string' ? sourceTrim(v) : ruleValueText(v);
export function validateApiSearchConfig(c: ApiSearchConfig) {
  for (const path of [
    c.listPath ?? '$.data[*]',
    c.namePath ?? '$.name',
    c.sourcePath ?? '$.url',
  ])
    validateApiJsonPath(path);
  if (c.sourceTemplate?.trim() && !c.sourceTemplate.includes('@source'))
    throw new ApiRuleFormatError('详情页地址模板必须引用 @source');
}
export function validateApiChapterConfig(c: ApiChapterConfig) {
  for (const path of Object.values(c.variables ?? {}))
    validateApiJsonPath(path);
  if (c.format === 'delimited') {
    validateApiJsonPath(c.roadNamesPath ?? '');
    validateApiJsonPath(c.roadEpisodesPath ?? '');
    if (
      c.roadSeparator === '' ||
      c.episodeSeparator === '' ||
      c.fieldSeparator === ''
    )
      throw new ApiRuleFormatError('章节分隔符不能为空');
    return;
  }
  for (const path of [
    c.roadsPath ?? '$.data.roads[*]',
    c.roadNamePath ?? '$.name',
  ])
    if (path.trim()) validateApiJsonPath(path);
  validateApiJsonPath(c.episodesPath ?? '$.episodes[*]');
  validateApiJsonPath(c.episodeNamePath ?? '$.name');
  if ((c.episodeUrlPath ?? '$.url').trim())
    validateApiJsonPath(c.episodeUrlPath ?? '$.url');
  else if (!c.episodePage)
    throw new ApiRuleFormatError('必须配置播放入口地址路径或播放页地址模板');
  if (c.episodePage && !c.episodePage.url.trim())
    throw new ApiRuleFormatError('播放页地址模板不能为空');
}
export function parseApiSearchTrace(document: unknown, rule: PluginRule) {
  const c = rule.searchApiConfig;
  if (!c) throw new ApiRuleFormatError('缺少 API 搜索配置');
  validateApiSearchConfig(c);
  const data: { name: string; src: string }[] = [];
  const fragments: string[] = [];
  const diagnostics: string[] = [];
  jsonPath(document, c.listPath ?? '$.data[*]').forEach((node, index) => {
    try {
      const name = text(value(node, c.namePath ?? '$.name'));
      const source = text(value(node, c.sourcePath ?? '$.url'));
      if (!name || !source) {
        diagnostics.push(`搜索节点 ${index} 缺少名称或来源，已跳过`);
        return;
      }
      data.push({
        name,
        src: c.sourceTemplate?.trim()
          ? c.sourceTemplate
              .trim()
              .replaceAll('@source', sourceComponent(source))
          : source,
      });
      fragments.push(encodeSourceRuleJson(node));
    } catch (error) {
      if (error instanceof ApiRuleFormatError) throw error;
      diagnostics.push(`搜索节点 ${index} 解析失败: ${String(error)}`);
    }
  });
  return { response: { pluginName: rule.name, data }, fragments, diagnostics };
}
export function parseApiSearch(
  document: unknown,
  rule: PluginRule,
): PluginSearchResponse {
  return parseApiSearchTrace(document, rule).response;
}
export function parseApiChapterTrace(
  document: unknown,
  rule: PluginRule,
  source: string,
) {
  const c = rule.chapterApiConfig;
  if (!c) throw new ApiRuleFormatError('缺少 API 章节配置');
  validateApiChapterConfig(c);
  const vars: Record<string, unknown> = Object.assign(Object.create(null), {
    source,
  });
  for (const [name, path] of Object.entries(c.variables ?? {})) {
    vars[name] = value(document, path);
    if (vars[name] == null)
      throw new ApiRuleFormatError(`章节响应变量 ${name} 未匹配到值: ${path}`);
  }
  const build = (raw: string, ri: number, ei: number) => {
    if (!c.episodePage) return resolveRuleUrl(rule.baseUrl, raw);
    const page = c.episodePage;
    const variables = {
      ...vars,
      episodeUrl: raw,
      roadIndex: ri,
      roadNumber: ri + 1,
      episodeIndex: ei,
      episodeNumber: ei + 1,
    };
    const path = template(page.url, variables, true);
    if (!sourceUriCanParse(path))
      throw new ApiRuleFormatError(`剧集页面 URL 无效: ${path}`);
    const url = sourceUriReplaceQuery(
      path,
      renderMap(page.query ?? {}, variables),
    );
    return resolveRuleUrl(rule.baseUrl, url);
  };
  const roads: Road[] = [];
  const diagnostics: string[] = [];
  if (c.format === 'delimited') {
    const names = text(value(document, c.roadNamesPath ?? '')).split(
      c.roadSeparator ?? '$$$',
    );
    const raw = text(value(document, c.roadEpisodesPath ?? ''));
    if (!raw) return { roads, diagnostics };
    raw.split(c.roadSeparator ?? '$$$').forEach((group, ri) => {
      const data: string[] = [];
      const identifier: string[] = [];
      group.split(c.episodeSeparator ?? '#').forEach((entry, ei) => {
        entry = sourceTrim(entry);
        if (!entry) return;
        const separator = c.fieldSeparator ?? '$';
        const pos = entry.indexOf(separator);
        if (pos < 0) {
          diagnostics.push(
            `线路 ${ri} 的剧集条目 ${ei} 缺少字段分隔符，已跳过`,
          );
          return;
        }
        const episodeName = sourceTrim(entry.slice(0, pos));
        const rawUrl = sourceTrim(entry.slice(pos + separator.length));
        try {
          const url = build(rawUrl, ri, ei);
          if (!url) {
            diagnostics.push(`线路 ${ri} 的剧集条目 ${ei} 缺少 URL，已跳过`);
            return;
          }
          data.push(url);
          identifier.push(episodeName || `第${ei + 1}集`);
        } catch (error) {
          if (error instanceof ApiRuleFormatError) throw error;
          diagnostics.push(
            `线路 ${ri} 的剧集条目 ${ei} 解析失败: ${String(error)}`,
          );
        }
      });
      if (data.length)
        roads.push({
          name: sourceTrim(names[ri] ?? '') || `播放线路${roads.length + 1}`,
          data,
          identifier,
        });
      else diagnostics.push(`线路 ${ri} 没有有效剧集，已跳过`);
    });
    return { roads, diagnostics };
  }
  const hasRoads = (c.roadsPath ?? '$.data.roads[*]').trim() !== '';
  const nodes = hasRoads
    ? jsonPath(document, c.roadsPath ?? '$.data.roads[*]')
    : [document];
  nodes.forEach((road, ri) => {
    try {
      const data: string[] = [];
      const identifier: string[] = [];
      const name =
        hasRoads && (c.roadNamePath ?? '$.name').trim() !== ''
          ? text(value(road, c.roadNamePath ?? '$.name'))
          : '';
      jsonPath(road, c.episodesPath ?? '$.episodes[*]').forEach(
        (episode, ei) => {
          try {
            const episodeName = text(
              value(episode, c.episodeNamePath ?? '$.name'),
            );
            const raw =
              (c.episodeUrlPath ?? '$.url').trim() === ''
                ? ''
                : text(value(episode, c.episodeUrlPath ?? '$.url'));
            const url = build(raw, ri, ei);
            if (!url) {
              diagnostics.push(`线路 ${ri} 的剧集节点 ${ei} 缺少 URL，已跳过`);
              return;
            }
            data.push(url);
            identifier.push(episodeName || `第${ei + 1}集`);
          } catch (error) {
            if (error instanceof ApiRuleFormatError) throw error;
            diagnostics.push(
              `线路 ${ri} 的剧集节点 ${ei} 解析失败: ${String(error)}`,
            );
          }
        },
      );
      if (data.length)
        roads.push({
          name: name || `播放线路${roads.length + 1}`,
          data,
          identifier,
        });
      else diagnostics.push(`线路节点 ${ri} 没有有效剧集，已跳过`);
    } catch (error) {
      if (error instanceof ApiRuleFormatError) throw error;
      diagnostics.push(`线路节点 ${ri} 解析失败: ${String(error)}`);
    }
  });
  return { roads, diagnostics };
}
export function parseApiChapters(
  document: unknown,
  rule: PluginRule,
  source: string,
): Road[] {
  return parseApiChapterTrace(document, rule, source).roads;
}
