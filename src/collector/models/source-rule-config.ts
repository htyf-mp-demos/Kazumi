import { sourceRuleUppercase } from '@/content/source-rule-uppercase';
import type {
  ApiRequestConfig,
  ApiSearchConfig,
  ApiChapterConfig,
} from '../engine/api-stage';
import {
  isSourceRuleMap,
  sourceRuleMap,
  sourceRuleString,
  sourceRuleValueText,
  sourceRuleOrderedMap,
} from '../parse/source-rule-values';
import { sourceTrim } from '@/utils/source-string';

export function parseSourceApiRequest(value: unknown): ApiRequestConfig {
  const json = sourceRuleMap(value);
  return {
    method: sourceRuleUppercase(sourceRuleString(json.method, 'GET')),
    url: sourceRuleString(json.url),
    headers: sourceRuleMap(json.headers),
    query: sourceRuleMap(json.query),
    bodyType:
      json.bodyType === 'json'
        ? 'json'
        : json.bodyType === 'form'
          ? 'form'
          : 'none',
    body: json.body ?? null,
  };
}
export function sourceApiRequestToJson(
  config: ApiRequestConfig,
): Record<string, unknown> {
  const bodyType = config.bodyType ?? 'none';
  return {
    method: sourceRuleUppercase(config.method ?? 'GET'),
    url: config.url,
    ...(Object.keys(config.headers ?? {}).length
      ? { headers: config.headers }
      : {}),
    ...(Object.keys(config.query ?? {}).length ? { query: config.query } : {}),
    ...(bodyType !== 'none' ? { bodyType } : {}),
    ...(bodyType !== 'none' && config.body != null
      ? { body: config.body }
      : {}),
  };
}
export function parseSourceApiSearch(value: unknown): ApiSearchConfig {
  const json = sourceRuleMap(value);
  return {
    request: parseSourceApiRequest(json.request),
    listPath: sourceRuleString(json.listPath, '$.data[*]'),
    namePath: sourceRuleString(json.namePath, '$.name'),
    sourcePath: sourceRuleString(json.sourcePath, '$.url'),
    sourceTemplate: sourceTrim(sourceRuleString(json.sourceTemplate)),
  };
}
export function sourceApiSearchToJson(
  config: ApiSearchConfig,
): Record<string, unknown> {
  return {
    request: sourceApiRequestToJson(config.request),
    listPath: config.listPath ?? '$.data[*]',
    namePath: config.namePath ?? '$.name',
    sourcePath: config.sourcePath ?? '$.url',
    ...(config.sourceTemplate ? { sourceTemplate: config.sourceTemplate } : {}),
  };
}
export function parseSourceApiChapter(value: unknown): ApiChapterConfig {
  const json = sourceRuleMap(value),
    page = sourceRuleMap(json.episodePage);
  return {
    request: parseSourceApiRequest(json.request),
    format: json.format === 'delimited' ? 'delimited' : 'nested',
    roadsPath: sourceRuleString(json.roadsPath, '$.data.roads[*]'),
    roadNamePath: sourceRuleString(json.roadNamePath, '$.name'),
    episodesPath: sourceRuleString(json.episodesPath, '$.episodes[*]'),
    episodeNamePath: sourceRuleString(json.episodeNamePath, '$.name'),
    episodeUrlPath: sourceRuleString(json.episodeUrlPath, '$.url'),
    roadNamesPath: sourceRuleString(json.roadNamesPath),
    roadEpisodesPath: sourceRuleString(json.roadEpisodesPath),
    roadSeparator: sourceRuleString(json.roadSeparator, '$$$'),
    episodeSeparator: sourceRuleString(json.episodeSeparator, '#'),
    fieldSeparator: sourceRuleString(json.fieldSeparator, '$'),
    variables: sourceRuleOrderedMap(
      Object.entries(sourceRuleMap(json.variables)).map(([k, v]) => [
        k,
        sourceRuleValueText(v),
      ]),
    ) as Record<string, string>,
    ...(isSourceRuleMap(json.episodePage)
      ? {
          episodePage: {
            url: sourceRuleString(page.url),
            query: sourceRuleMap(page.query),
          },
        }
      : {}),
  };
}
export function sourceApiChapterToJson(
  config: ApiChapterConfig,
): Record<string, unknown> {
  const format = config.format ?? 'nested';
  const nested = {
    roadsPath: config.roadsPath ?? '$.data.roads[*]',
    roadNamePath: config.roadNamePath ?? '$.name',
    episodesPath: config.episodesPath ?? '$.episodes[*]',
    episodeNamePath: config.episodeNamePath ?? '$.name',
    episodeUrlPath: config.episodeUrlPath ?? '$.url',
  };
  const customized = Object.entries(nested).some(
    ([k, v]) =>
      v !==
      {
        roadsPath: '$.data.roads[*]',
        roadNamePath: '$.name',
        episodesPath: '$.episodes[*]',
        episodeNamePath: '$.name',
        episodeUrlPath: '$.url',
      }[k as keyof typeof nested],
  );
  return {
    request: sourceApiRequestToJson(config.request),
    format,
    ...(format === 'nested' || customized ? nested : {}),
    ...(format === 'delimited' ||
    config.roadNamesPath ||
    config.roadEpisodesPath
      ? {
          roadNamesPath: config.roadNamesPath ?? '',
          roadEpisodesPath: config.roadEpisodesPath ?? '',
          roadSeparator: config.roadSeparator ?? '$$$',
          episodeSeparator: config.episodeSeparator ?? '#',
          fieldSeparator: config.fieldSeparator ?? '$',
        }
      : {}),
    ...(Object.keys(config.variables ?? {}).length
      ? { variables: config.variables }
      : {}),
    ...(config.episodePage
      ? {
          episodePage: {
            url: config.episodePage.url,
            query: config.episodePage.query ?? {},
          },
        }
      : {}),
  };
}
