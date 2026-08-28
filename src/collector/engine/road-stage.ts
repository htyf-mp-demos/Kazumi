/**
 * 线路阶段：拉取详情页 HTML 并解析播放线路与集数列表。
 *
 * 对应 Kazumi `Plugin.querychapterRoads`。
 */
import type { HttpClient } from '../http/http-client';
import { defaultHttpClient } from '../http/http-client';
import type { CookieStore } from '../http/cookie-store';
import { globalCookieStore } from '../http/cookie-store';
import type { PluginRule } from '../models/plugin-rule';
import type { Road } from '../models/road';
import { parseHtmlDocument, queryXPathNodes } from '../parse/xpath-html-parser';

/** 按标准 URL 语义补全规则中的相对链接，不修改协议、端口或查询参数。 */
export function resolveRuleUrl(baseUrl: string, url: string): string {
  const value = url.trim();
  if (!value) {
    throw new Error('播放地址为空');
  }

  // RN 0.86 的非标准 URL 实现允许 `new URL('/path')` 并原样返回，不能像
  // 浏览器/Node 一样依赖构造函数抛错来区分相对地址和绝对地址。
  const absoluteHttpUrl = /^https?:\/\//i.test(value);
  try {
    const base = new URL(baseUrl);
    if (!/^https?:$/i.test(base.protocol) || !base.hostname) {
      throw new Error('invalid base URL');
    }

    const resolved = absoluteHttpUrl
      ? value
      : new URL(value, base.toString()).toString();
    const absolute = new URL(resolved);
    if (
      base.protocol === 'https:' &&
      absolute.protocol === 'http:' &&
      absolute.hostname === base.hostname &&
      !absolute.port
    ) {
      return resolved.replace(/^http:/i, 'https:');
    }
    return resolved;
  } catch {
    throw new Error('规则缺少有效的 baseUrl');
  }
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
    if (signal?.aborted) {
      return [];
    }

    const queryURL = resolveRuleUrl(rule.baseUrl, url);
    const referer = `${rule.baseUrl.replace(/\/$/, '')}/`;
    const cookie = this.cookieStore.getCookieHeader(rule.name, queryURL);
    const htmlString = (
      await this.http.getText(queryURL, {
        referer,
        ...(rule.userAgent.trim()
          ? { 'user-agent': rule.userAgent.trim() }
          : {}),
        ...(cookie ? { Cookie: cookie } : {}),
      })
    ).text;
    if (signal?.aborted) {
      return [];
    }
    return this.parseRoadHtml(rule, htmlString);
  }

  parseRoadHtml(rule: PluginRule, htmlString: string): Road[] {
    const document = parseHtmlDocument(htmlString);
    const roadList: Road[] = [];
    let count = 1;
    for (const element of queryXPathNodes(document, rule.chapterRoads)) {
      try {
        const chapterUrlList: string[] = [];
        const chapterNameList: string[] = [];

        for (const item of queryXPathNodes(element, rule.chapterResult)) {
          const el = item as Element & {
            getAttribute?: (n: string) => string | null;
          };
          const itemUrl = (el.getAttribute?.('href') ?? '').trim();
          const itemName = (el.textContent ?? '').replace(/\s+/g, '');
          if (itemUrl) {
            chapterUrlList.push(resolveRuleUrl(rule.baseUrl, itemUrl));
            chapterNameList.push(itemName || `第${chapterUrlList.length}集`);
          }
        }

        if (chapterUrlList.length > 0 && chapterNameList.length > 0) {
          roadList.push({
            name: `播放线路${count}`,
            data: chapterUrlList,
            identifier: chapterNameList,
          });
          count += 1;
        }
      } catch {
        // 单条线路失败跳过，与 Kazumi 一致
      }
    }

    return roadList;
  }

  /** 将相对路径补全为绝对 URL */
  buildFullUrl(rule: PluginRule, urlItem: string): string {
    return resolveRuleUrl(rule.baseUrl, urlItem);
  }
}

export const defaultRoadStage = new RoadStage();
