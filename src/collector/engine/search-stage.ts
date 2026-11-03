import { sourceUriQueryEntries, sourceUriPostUrl } from '../parse/source-uri';
/**
 * 搜索阶段：HTTP 请求搜索页 → 反爬检测 → XPath 解析结果。
 *
 * 对应 Kazumi `Plugin.queryBangumi`。
 */
import { detectsCaptchaChallenge } from '../anti-crawler/captcha-detector';
import { CaptchaDetectType } from '../models/anti-crawler-config';
import type { CookieStore } from '../http/cookie-store';
import { globalCookieStore } from '../http/cookie-store';
import { HttpResponseError, type HttpClient } from '../http/http-client';
import { defaultHttpClient } from '../http/http-client';
import { sourceQueryComponent } from '../http/source-dio-wire';
import { sourceRuleOrderedMap } from '../parse/source-rule-values';
import { hasSourceRequestHost } from '../parse/source-request-url';
import { HttpCancellationError } from '../http/source-site-errors';
import { sourceTrim } from '@/utils/source-string';
import {
  CaptchaRequiredError,
  NoResultError,
  SearchError,
} from '../models/errors';
import type { PluginRule } from '../models/plugin-rule';
import type { PluginSearchResponse } from '../models/search-item';
import {
  parseHtmlDocument,
  queryXPathNodes,
  queryXPathText,
  queryXPathAttribute,
  XPathRuleFormatError,
  runXPathSelector,
} from '../parse/xpath-html-parser';

export type SearchStageOptions = {
  /** 为 true 时非 Captcha/NoResult 错误会包装为 SearchError 抛出；false 时返回空 data */
  shouldRethrow?: boolean;
  /** 传入 AbortSignal 可在请求中途取消搜索 */
  signal?: AbortSignal;
};

/** 将 @keyword 替换为 URL 编码后的搜索词 */
export function prepareXPathSearchUrl(
  rule: PluginRule,
  keyword: string,
): string {
  const url = rule.searchURL.replaceAll('@keyword', () =>
    sourceQueryComponent(keyword),
  );
  if (!hasSourceRequestHost(url))
    throw new XPathRuleFormatError('', 'invalidUrl', `搜索 URL 无效: ${url}`);
  return url;
}

/** usePost 模式下，从 searchURL 的 query 提取 POST body 参数 */
function parseQueryParams(url: string): Record<string, string> {
  return sourceRuleOrderedMap(sourceUriQueryEntries(url)) as Record<
    string,
    string
  >;
}

/** The ordinary search and captcha WebView must submit the same XPath form. */
export function prepareXPathPost(queryURL: string) {
  return { url: sourceUriPostUrl(queryURL), data: parseQueryParams(queryURL) };
}

export class SearchStage {
  constructor(
    private readonly http: HttpClient = defaultHttpClient,
    private readonly cookieStore: CookieStore = globalCookieStore,
  ) {}

  /**
   * 执行完整搜索流程。
   * shouldRethrow 为 false（默认）时，普通错误返回空结果而非抛错。
   */
  async search(
    rule: PluginRule,
    keyword: string,
    options: SearchStageOptions = {},
  ): Promise<PluginSearchResponse> {
    try {
      const htmlString = await this.fetchSearchHtml(
        rule,
        keyword,
        options.signal,
      );
      return this.parseSearchHtml(rule, htmlString);
    } catch (error) {
      if (
        options.signal?.aborted ||
        (error instanceof Error && error.name === 'AbortError')
      )
        throw error;
      if (
        error instanceof HttpResponseError &&
        rule.antiCrawlerConfig.enabled &&
        (error.headers?.get('cf-mitigated')?.toLowerCase() === 'challenge' ||
          detectsCaptchaChallenge(error.body, rule.antiCrawlerConfig))
      )
        throw new CaptchaRequiredError(rule.name);
      if (
        error instanceof CaptchaRequiredError ||
        error instanceof NoResultError
      ) {
        throw error;
      }
      if (options.shouldRethrow) {
        throw new SearchError(rule.name, error);
      }
      return { pluginName: rule.name, data: [] };
    }
  }

  /**
   * 解析已获取的 HTML（可用于验证码 WebView 验证后重试解析）。
   * 命中反爬配置时抛出 CaptchaRequiredError。
   */
  parseSearchHtml(rule: PluginRule, htmlString: string): PluginSearchResponse {
    const trace = this.parseSearchTrace(rule, htmlString);
    if (!trace.response.data.length) throw new NoResultError(rule.name);
    return trace.response;
  }
  parseSearchTrace(rule: PluginRule, htmlString: string) {
    const document = parseHtmlDocument(htmlString);
    const challenge = detectsCaptchaChallenge(
      htmlString,
      rule.antiCrawlerConfig,
      document,
    );
    if (challenge) {
      const config = rule.antiCrawlerConfig;
      // Structural detectors and visible configured verification controls are
      // stronger evidence than a text marker embedded in a normal result page.
      if (config.captchaDetectType === CaptchaDetectType.xpath)
        throw new CaptchaRequiredError(rule.name);
      let hasControl: boolean;
      try {
        hasControl = detectsCaptchaChallenge(
          htmlString,
          { ...config, captchaDetectValue: '' },
          document,
        );
      } catch {
        // An unusable configured control must not hide a detected challenge.
        throw new CaptchaRequiredError(rule.name);
      }
      if (hasControl) throw new CaptchaRequiredError(rule.name);
    }
    const data: { name: string; src: string }[] = [];
    const fragments: string[] = [];
    const diagnostics: string[] = [];
    try {
      runXPathSelector('搜索结果列表', rule.searchList, () =>
        queryXPathNodes(document, rule.searchList),
      ).forEach((node, index) => {
        try {
          const name = runXPathSelector('条目名称', rule.searchName, () =>
            queryXPathText(node, rule.searchName),
          );
          const src = sourceTrim(
            runXPathSelector('条目链接', rule.searchResult, () =>
              queryXPathAttribute(node, rule.searchResult, 'href'),
            ),
          );
          if (!name || !src) {
            diagnostics.push(`搜索节点 ${index} 缺少名称或来源，已跳过`);
            return;
          }
          data.push({ name, src });
          fragments.push(node.toString());
        } catch (error) {
          if (error instanceof XPathRuleFormatError) throw error;
          diagnostics.push(`搜索节点 ${index} 解析失败: ${String(error)}`);
        }
      });
    } catch (error) {
      // A challenge page need not have the structure expected by the rule.
      if (challenge) throw new CaptchaRequiredError(rule.name);
      throw error;
    }
    // A normal result page may mention the configured marker in its text or
    // markup. Match the API path and keep useful results in that situation.
    if (challenge && !data.length) throw new CaptchaRequiredError(rule.name);
    return {
      response: { pluginName: rule.name, data },
      fragments,
      diagnostics,
    };
  }

  /** 仅拉取搜索页 HTML，不做解析（供验证码 WebView 预加载等场景） */
  async fetchSearchHtml(
    rule: PluginRule,
    keyword: string,
    signal?: AbortSignal,
  ): Promise<string> {
    const queryURL = prepareXPathSearchUrl(rule, keyword);
    const referer = `${rule.baseUrl}/`;
    const cookie = this.cookieStore.getCookieHeader(rule.name, queryURL);
    const verifiedAgent = cookie
      ? this.cookieStore.getUserAgent(rule.name)
      : undefined;
    const headers = {
      referer,
      ...(cookie ? { Cookie: cookie } : {}),
      ...(verifiedAgent ? { 'user-agent': verifiedAgent } : {}),
    };
    if (signal?.aborted)
      throw new HttpCancellationError(queryURL, signal.reason);
    if (rule.usePost) {
      // Source Uri.replace(query:null) retains the original query. It is sent
      // both in the POST URL and as the last-value form map; keep its fragment.
      const prepared = prepareXPathPost(queryURL);
      return (
        await this.http.postFormText(
          prepared.url,
          prepared.data,
          headers,
          signal,
        )
      ).text;
    }
    return (await this.http.getText(queryURL, headers, signal)).text;
  }
}
export const defaultSearchStage = new SearchStage();
