import { sourceEpisodeUri } from '../parse/source-uri';
/**
 * 线路阶段：拉取详情页 HTML 并解析播放线路与集数列表。
 *
 * 对应 Kazumi `Plugin.querychapterRoads`。
 */
import type { HttpClient } from '../http/http-client';
import { defaultHttpClient, HttpResponseError } from '../http/http-client';
import type { CookieStore } from '../http/cookie-store';
import { globalCookieStore } from '../http/cookie-store';
import { HttpCancellationError } from '../http/source-site-errors';
import { detectsCaptchaChallenge } from '../anti-crawler/captcha-detector';
import type { PluginRule } from '../models/plugin-rule';
import type { Road } from '../models/road';
import { hasSourceRequestHost } from '../parse/source-request-url';
import { sourceTrim } from '@/utils/source-string';
import {
  parseHtmlDocument,
  queryXPathNodes,
  XPathRuleFormatError,
  runXPathSelector,
} from '../parse/xpath-html-parser';

/** Complete Source episode URL normalization. URI spelling, relative paths,
 * default/explicit ports and same-site scheme identity follow Dart, not WHATWG. */
export function resolveRuleUrl(baseUrl: string, raw: string): string {
  return sourceEpisodeUri(baseUrl, raw);
}

export function prepareXPathChapterUrl(
  rule: PluginRule,
  source: string,
): string {
  const url = resolveRuleUrl(rule.baseUrl, source);
  if (!hasSourceRequestHost(url))
    throw new XPathRuleFormatError('', 'invalidUrl', `章节 URL 无效: ${url}`);
  return url;
}

export class RoadStage {
  constructor(
    private readonly http: HttpClient = defaultHttpClient,
    private readonly cookieStore: CookieStore = globalCookieStore,
  ) {}

  /** 拉取详情页并解析所有播放线路，失败时返回空数组 */
  async fetchRoads(
    rule: PluginRule,
    url: string,
    signal?: AbortSignal,
  ): Promise<Road[]> {
    const htmlString = await this.fetchRoadHtml(rule, url, signal);
    return this.parseRoadHtml(rule, htmlString);
  }

  async fetchRoadHtml(
    rule: PluginRule,
    url: string,
    signal?: AbortSignal,
  ): Promise<string> {
    const queryURL = prepareXPathChapterUrl(rule, url);
    const headers = { referer: `${rule.baseUrl}/` };
    let response;
    try {
      response = await this.http.getText(queryURL, headers, signal);
    } catch (error) {
      if (
        !(error instanceof HttpResponseError) ||
        !this.isChallenge(rule, error.body, error.headers)
      )
        throw error;
      const recovered = await this.retryWithSession(
        rule,
        queryURL,
        headers,
        signal,
      );
      if (recovered === undefined) throw error;
      return recovered;
    }
    if (this.isChallenge(rule, response.text)) {
      try {
        // Some valid pages mention the detector text. If they already contain
        // usable episodes, keep the successful response and do not retry.
        if (this.parseRoadTrace(rule, response.text).roads.length)
          return response.text;
      } catch {
        // Preserve the original parser's error for an invalid chapter selector.
        return response.text;
      }
      const recovered = await this.retryWithSession(
        rule,
        queryURL,
        headers,
        signal,
      );
      if (recovered !== undefined) return recovered;
    }
    return response.text;
  }

  private isChallenge(
    rule: PluginRule,
    body: string,
    headers?: Headers,
  ): boolean {
    if (!rule.antiCrawlerConfig.enabled) return false;
    try {
      return (
        headers?.get('cf-mitigated')?.toLowerCase() === 'challenge' ||
        detectsCaptchaChallenge(body, rule.antiCrawlerConfig)
      );
    } catch {
      // A malformed detection selector must not break an ordinary chapter page.
      return false;
    }
  }

  private async retryWithSession(
    rule: PluginRule,
    url: string,
    headers: Record<string, string>,
    signal?: AbortSignal,
  ): Promise<string | undefined> {
    if (signal?.aborted) throw new HttpCancellationError(url, signal.reason);
    const cookie = this.cookieStore.getCookieHeader(rule.name, url);
    if (!cookie) return undefined;
    const agent = this.cookieStore.getUserAgent(rule.name);
    return (
      await this.http.getText(
        url,
        {
          ...headers,
          Cookie: cookie,
          ...(agent ? { 'user-agent': agent } : {}),
        },
        signal,
      )
    ).text;
  }

  parseRoadHtml(rule: PluginRule, htmlString: string): Road[] {
    return this.parseRoadTrace(rule, htmlString).roads;
  }
  parseRoadTrace(rule: PluginRule, htmlString: string) {
    const document = parseHtmlDocument(htmlString);
    const roads: Road[] = [];
    const diagnostics: string[] = [];
    runXPathSelector('播放线路列表', rule.chapterRoads, () =>
      queryXPathNodes(document, rule.chapterRoads),
    ).forEach((node, roadIndex) => {
      const data: string[] = [];
      const identifier: string[] = [];
      runXPathSelector('剧集列表', rule.chapterResult, () =>
        queryXPathNodes(node, rule.chapterResult),
      ).forEach((item, episodeIndex) => {
        try {
          const raw = sourceTrim(
            (item as Element).getAttribute?.('href') ?? '',
          );
          if (!raw) {
            diagnostics.push(
              `线路 ${roadIndex} 的剧集节点 ${episodeIndex} 缺少 URL，已跳过`,
            );
            return;
          }
          const name = (item.textContent ?? '').replace(/\s+/g, '');
          data.push(resolveRuleUrl(rule.baseUrl, raw));
          identifier.push(name || `第${episodeIndex + 1}集`);
        } catch (error) {
          if (error instanceof XPathRuleFormatError) throw error;
          diagnostics.push(
            `线路 ${roadIndex} 的剧集节点 ${episodeIndex} 解析失败: ${String(error)}`,
          );
        }
      });
      if (data.length)
        roads.push({ name: `播放线路${roads.length + 1}`, data, identifier });
      else diagnostics.push(`线路 ${roadIndex} 没有有效剧集，已跳过`);
    });
    return { roads, diagnostics };
  }

  /** 将相对路径补全为绝对 URL */
  buildFullUrl(rule: PluginRule, urlItem: string): string {
    return resolveRuleUrl(rule.baseUrl, urlItem);
  }
}

export const defaultRoadStage = new RoadStage();
