import {
  CaptchaRequiredError,
  ChapterError,
  NoResultError,
  SearchError,
} from '../models/errors';
import { log } from '@/services/logger';
import { sourceTrim } from '@/utils/source-string';
import { sourceRuleInt } from '../parse/source-rule-values';
import { HttpResponseError } from '../http/source-site-errors';
import { abortableRequest } from '../http/abortable-request';
import { detectsCaptchaChallenge } from '../anti-crawler/captcha-detector';
import {
  parseSourceApiSearch,
  parseSourceApiChapter,
} from '../models/source-rule-config';
import {
  prepareApiRuleRequest,
  requestPreparedApiText,
  parseApiRuleResponse,
  parseApiSearchTrace,
  parseApiChapterTrace,
} from './api-stage';
/**
 * 规则引擎：对外统一入口，编排 Search / Road / Video 三阶段。
 *
 * 对应 Kazumi 中 PluginSearchService + Plugin.queryBangumi 等能力的 RN 聚合层。
 */
import { PLUGIN_API_LEVEL } from '../constants';
import type { CookieStore } from '../http/cookie-store';
import { globalCookieStore } from '../http/cookie-store';
import type { RoadStage } from './road-stage';
import { defaultRoadStage, prepareXPathChapterUrl } from './road-stage';
import type { SearchStage } from './search-stage';
import { defaultSearchStage, prepareXPathSearchUrl } from './search-stage';
import type { PluginRule } from '../models/plugin-rule';
import type { PluginSearchResponse } from '../models/search-item';
import type { Road } from '../models/road';
import type { ResolveVideoOptions, VideoSource } from '../models/video-source';
import type { VideoSniffer } from '../webview/video-sniffer-types';
import type { DrpySourceDriver } from '../script/drpy-source-driver';
import type { DrpyRoad } from '../script/drpy-result-adapter';
import { createDrpyPageResolver } from '../script/drpy-page-resolver';
import { createDrpyProxyRedirectResolver } from '../script/drpy-proxy-redirect';
import { DrpyPlaybackError, isDrpyDefaultProxyUrl, resolveDrpyPlayback } from '../script/drpy-playback-resolver';

export type ScriptDriverFactory = (rule: PluginRule, signal?: AbortSignal) => Promise<DrpySourceDriver>;

/** 并发搜索多个插件时的单项结果（含状态，不抛错） */
export type SearchAllResult = {
  /** 插件规则 name */
  pluginName: string;
  /**
   * 搜索状态：
   * - `success`：有搜索结果
   * - `noResult`：解析成功但列表为空
   * - `captcha`：命中验证页
   * - `error`：网络或其他异常
   */
  status: 'success' | 'noResult' | 'captcha' | 'error';
  /** status 为 success 时的搜索响应 */
  response?: PluginSearchResponse;
  /** status 非 success 时的原始错误对象 */
  error?: unknown;
};

export class RuleEngine {
  constructor(
    private readonly searchStage: SearchStage = defaultSearchStage,
    private readonly roadStage: RoadStage = defaultRoadStage,
    private readonly cookieStore: CookieStore = globalCookieStore,
    private readonly videoSniffer?: VideoSniffer,
    private readonly scriptDriver?: ScriptDriverFactory,
  ) {}

  private async getScriptDriver(rule: PluginRule, signal?: AbortSignal) {
    if (!this.scriptDriver) throw Error('JavaScript 规则执行器尚不可用');
    const factory = this.scriptDriver;
    return signal
      ? abortableRequest(() => factory(rule, signal), signal)
      : factory(rule);
  }

  async search(
    rule: PluginRule,
    keyword: string,
    signal?: AbortSignal,
    shouldRethrow = true,
  ): Promise<PluginSearchResponse> {
    try {
      return (await this.traceSearch(rule, keyword, signal)).response;
    } catch (error) {
      if (error instanceof SearchError && !shouldRethrow)
        return { pluginName: rule.name, data: [] };
      throw error;
    }
  }

  tryParseHarvestedSearch(
    rule: PluginRule,
    raw: string,
  ): PluginSearchResponse | null {
    if (!sourceTrim(raw) || rule.scriptSource || rule.searchMode === 'api' || rule.usePost)
      return null;
    try {
      const parsed = this.searchStage.parseSearchTrace(rule, raw);
      if (!parsed.response.data.length) return null;
      this.logDiagnostics(rule, 'harvested search', parsed.diagnostics);
      return parsed.response;
    } catch (error) {
      log(
        `Plugin: ${rule.name} harvested page not parseable, falling back to re-search (${String(error)})`,
      );
      return null;
    }
  }

  /** Publish a trace only after request and parsing have both succeeded. */
  async traceSearch(rule: PluginRule, keyword: string, signal?: AbortSignal) {
    if (rule.scriptSource) {
      try {
        const result = await (await this.getScriptDriver(rule, signal)).traceSearch(keyword, signal);
        if (!result.response.data.length) throw new NoResultError(rule.name);
        return result;
      } catch (error) {
        if (signal?.aborted || error instanceof NoResultError) throw error;
        throw new SearchError(rule.name, error);
      }
    }
    const apiRule = {
      ...rule,
      searchApiConfig: rule.searchApiConfig ?? parseSourceApiSearch(null),
    };
    let prepared: ReturnType<typeof prepareApiRuleRequest> | undefined;
    try {
      if (rule.searchMode === 'api')
        prepared = prepareApiRuleRequest(apiRule.searchApiConfig.request, {
          keyword,
        });
      else prepareXPathSearchUrl(rule, keyword);
    } catch (error) {
      this.logFailure(rule, 'search request preparation', error);
      throw new SearchError(rule.name, error);
    }
    let raw: string;
    try {
      raw = prepared
        ? await requestPreparedApiText(rule, prepared, signal)
        : await this.searchStage.fetchSearchHtml(rule, keyword, signal);
    } catch (error) {
      if (this.isCancellation(error)) throw error;
      this.logFailure(rule, 'search request', error);
      if (
        rule.antiCrawlerConfig.enabled &&
        error instanceof HttpResponseError
      ) {
        if (error.headers.get('cf-mitigated')?.toLowerCase() === 'challenge')
          throw new CaptchaRequiredError(rule.name);
        if (sourceTrim(error.body)) {
          try {
            if (detectsCaptchaChallenge(error.body, rule.antiCrawlerConfig))
              throw new CaptchaRequiredError(rule.name);
          } catch (detectError) {
            if (detectError instanceof CaptchaRequiredError) throw detectError;
            this.logFailure(
              rule,
              'failed response captcha detection',
              detectError,
            );
          }
        }
      }
      throw new SearchError(rule.name, error);
    }
    try {
      let parsed: ReturnType<typeof parseApiSearchTrace>;
      if (rule.searchMode === 'api') {
        let document: unknown;
        try {
          document = parseApiRuleResponse(raw);
        } catch (error) {
          // A successful API request can still return an HTML challenge. Parse
          // JSON first so ordinary results containing the marker remain valid.
          if (rule.antiCrawlerConfig.enabled && sourceTrim(raw)) {
            try {
              if (detectsCaptchaChallenge(raw, rule.antiCrawlerConfig))
                throw new CaptchaRequiredError(rule.name);
            } catch (detectError) {
              if (detectError instanceof CaptchaRequiredError) throw detectError;
              this.logFailure(rule, 'API response captcha detection', detectError);
            }
          }
          throw error;
        }
        parsed = parseApiSearchTrace(document, apiRule);
      } else parsed = this.searchStage.parseSearchTrace(rule, raw);
      if (!parsed.response.data.length) throw new NoResultError(rule.name);
      this.logDiagnostics(rule, 'search', parsed.diagnostics);
      return { raw, ...parsed };
    } catch (error) {
      if (
        error instanceof CaptchaRequiredError ||
        error instanceof NoResultError ||
        this.isCancellation(error)
      )
        throw error;
      this.logFailure(rule, 'search response parsing', error);
      throw new SearchError(rule.name, error);
    }
  }

  async traceRoads(rule: PluginRule, url: string, signal?: AbortSignal) {
    if (rule.scriptSource) {
      try {
        const result = await (await this.getScriptDriver(rule, signal)).traceRoads(url, signal);
        if (!result.roads.length) throw new ChapterError(rule.name);
        return result;
      } catch (error) {
        if (signal?.aborted || error instanceof ChapterError) throw error;
        throw new ChapterError(rule.name, error);
      }
    }
    const apiRule = {
      ...rule,
      chapterApiConfig: rule.chapterApiConfig ?? parseSourceApiChapter(null),
    };
    let prepared: ReturnType<typeof prepareApiRuleRequest> | undefined;
    try {
      if (rule.chapterMode === 'api')
        prepared = prepareApiRuleRequest(apiRule.chapterApiConfig.request, {
          source: url,
        });
      else prepareXPathChapterUrl(rule, url);
    } catch (error) {
      this.logFailure(rule, 'chapter request preparation', error);
      throw new ChapterError(rule.name, error);
    }
    let raw: string;
    try {
      raw = prepared
        ? await requestPreparedApiText(rule, prepared, signal)
        : await this.roadStage.fetchRoadHtml(rule, url, signal);
    } catch (error) {
      if (this.isCancellation(error)) throw error;
      this.logFailure(rule, 'chapter request', error);
      throw new ChapterError(rule.name, error);
    }
    try {
      const parsed =
        rule.chapterMode === 'api'
          ? parseApiChapterTrace(parseApiRuleResponse(raw), apiRule, url)
          : this.roadStage.parseRoadTrace(rule, raw);
      if (!parsed.roads.length) throw new ChapterError(rule.name);
      this.logDiagnostics(rule, 'chapter', parsed.diagnostics);
      return { raw, ...parsed };
    } catch (error) {
      if (error instanceof ChapterError || this.isCancellation(error))
        throw error;
      this.logFailure(rule, 'chapter response parsing', error);
      throw new ChapterError(rule.name, error);
    }
  }

  private isCancellation(error: unknown): boolean {
    return error instanceof Error && 'type' in error && error.type === 'cancel';
  }
  private logFailure(rule: PluginRule, phase: string, error: unknown): void {
    log(`Plugin: ${rule.name} ${phase} failed | ${String(error)}`, 'warning');
  }
  private logDiagnostics(
    rule: PluginRule,
    phase: string,
    diagnostics: string[],
  ): void {
    if (diagnostics.length)
      log(
        `Plugin: ${rule.name} ${phase} skipped ${diagnostics.length} node(s): ${diagnostics.slice(0, 3).join('; ')}`,
        'warning',
      );
  }

  /** 并发搜索全部插件，将 Captcha/NoResult/Error 转为 status 字段 */
  async searchAll(
    rules: PluginRule[],
    keyword: string,
    onResult?: (result: SearchAllResult, index: number) => void,
    signal?: AbortSignal,
  ): Promise<SearchAllResult[]> {
    const results: SearchAllResult[] = new Array(rules.length);
    let next = 0;
    async function worker(engine: RuleEngine) {
      while (next < rules.length) {
        if (signal?.aborted) throw signal.reason ?? new Error('搜索已取消');
        const index = next++;
        const result = await engine.searchOneRule(
          rules[index],
          keyword,
          signal,
        );
        if (signal?.aborted) throw signal.reason ?? new Error('搜索已取消');
        results[index] = result;
        onResult?.(result, index);
      }
    }
    const run = () => Promise.all(
      Array.from({ length: Math.min(4, rules.length) }, () => worker(this)),
    );
    if (signal) await abortableRequest(run, signal);
    else await run();
    return results;
  }

  private async searchOneRule(
    rule: PluginRule,
    keyword: string,
    signal?: AbortSignal,
  ): Promise<SearchAllResult> {
    try {
      const response = await this.search(rule, keyword, signal);
      return {
        pluginName: rule.name,
        status: response.data.length > 0 ? 'success' : 'noResult',
        response,
      };
    } catch (error) {
      if (signal?.aborted) throw error;
      const name = rule.name;
      if (error instanceof Error && error.name === 'CaptchaRequiredError') {
        return { pluginName: name, status: 'captcha', error };
      }
      if (error instanceof Error && error.name === 'NoResultError') {
        return { pluginName: name, status: 'noResult', error };
      }
      return { pluginName: name, status: 'error', error };
    }
  }

  async fetchRoads(
    rule: PluginRule,
    detailUrl: string,
    signal?: AbortSignal,
  ): Promise<Road[]> {
    return (await this.traceRoads(rule, detailUrl, signal)).roads;
  }

  buildEpisodeUrl(rule: PluginRule, href: string): string {
    return this.roadStage.buildFullUrl(rule, href);
  }

  /** 解析播放页；useWebview 是原版兼容字段，不控制是否执行嗅探。 */
  async resolveVideo(
    rule: PluginRule,
    episodeUrl: string,
    options?: ResolveVideoOptions,
  ): Promise<VideoSource> {
    if (rule.scriptSource) {
      const selection = options?.scriptSelection;
      if (!selection || !Number.isInteger(selection.roadIndex) || !Number.isInteger(selection.episodeIndex) ||
          selection.roads[selection.roadIndex]?.data[selection.episodeIndex] !== episodeUrl ||
          !selection.roads.every(road => typeof (road as Partial<DrpyRoad>).playFlag === 'string'))
        throw Error('无效的脚本规则选集');
      const driver = await this.getScriptDriver(rule, options.signal);
      const plan = await driver.play(selection.roads as DrpyRoad[], selection.roadIndex, selection.episodeIndex, options.signal);
      const playbackOptions = {
        offset: options.offset,
        signal: options.signal,
        ...(plan.parse === 0 && plan.jx === 0 ? { resolveProxy:createDrpyProxyRedirectResolver(driver) } : {}),
        ...(this.videoSniffer ? { resolvePage: createDrpyPageResolver(this.videoSniffer) } : {}),
      };
      if (selection.candidateIndex !== undefined)
        return resolveDrpyPlayback(plan, selection.candidateIndex, playbackOptions);
      let unavailable: DrpyPlaybackError | undefined;
      // Keep the pre-proxy default behavior: available non-proxy candidates
      // are attempted first, without waiting on an unsupported proxy playlist.
      const ordered = plan.candidates.map((candidate, index) => ({ index, proxy:isDrpyDefaultProxyUrl(candidate.url) }))
        .sort((a, b) => Number(a.proxy) - Number(b.proxy) || a.index - b.index);
      for (const { index } of ordered) {
        try {
          return await resolveDrpyPlayback(plan, index, playbackOptions);
        } catch (error) {
          if (!(error instanceof DrpyPlaybackError) ||
              !['proxyUnavailable', 'unsupportedContent', 'invalidUrl'].includes(error.code)) throw error;
          unavailable ??= error;
        }
      }
      throw unavailable ?? Error('没有可用的播放候选');
    }
    const fullUrl = this.roadStage.buildFullUrl(rule, episodeUrl);
    if (!this.videoSniffer) {
      throw new Error('VideoSniffer is not configured');
    }
    const snifferOptions = { ...options };
    delete snifferOptions.referer;
    delete snifferOptions.pageSession;
    delete snifferOptions.scriptSelection;
    delete snifferOptions.signal;
    const pageCookie = this.cookieStore.getCookieHeader(rule.name, fullUrl);
    const pageAgent = pageCookie
      ? this.cookieStore.getUserAgent(rule.name)
      : undefined;
    const resolved = await this.videoSniffer.resolve(fullUrl, {
      useLegacyParser: rule.useLegacyParser,
      ...snifferOptions,
      ...(pageCookie
        ? { pageSession: { cookie: pageCookie, userAgent: pageAgent } }
        : {}),
    });
    const mediaHeaders: Record<string, string> = {
      ...(rule.userAgent ? { 'User-Agent': rule.userAgent } : {}),
      Referer: options?.referer || rule.referer || rule.baseUrl,
    };
    const cookie = this.cookieStore.getCookieHeader(rule.name, resolved.url);
    if (cookie) {
      mediaHeaders.Cookie = cookie;
    }
    for (const [key, value] of Object.entries(resolved.headers ?? {})) {
      if (
        typeof value !== 'string' ||
        /^(host|connection|content-length|transfer-encoding)$/i.test(key) ||
        // 现代桥接消息含 navigator.userAgent；原版明确指定的媒体 UA 优先，
        // 不能被播放页浏览器指纹或大小写不同的同名字段覆盖。
        (rule.userAgent && key.toLowerCase() === 'user-agent')
      ) {
        continue;
      }
      const existing = Object.keys(mediaHeaders).find(
        k => k.toLowerCase() === key.toLowerCase(),
      );
      if (existing) {
        delete mediaHeaders[existing];
      }
      mediaHeaders[key] = value;
    }
    return { ...resolved, headers: mediaHeaders };
  }

  /** 验证码 WebView 验证通过后，将 document.cookie 写入内存存储 */
  saveCaptchaCookies(
    pluginName: string,
    pageUrl: string,
    cookieString: string,
  ): void {
    this.cookieStore.saveFromDocumentCookie(pluginName, pageUrl, cookieString);
  }

  /** 页面离开时释放共享 WebView 的解析任务。 */
  cancelResolve(): void {
    this.videoSniffer?.cancel();
  }

  isPluginCompatible(rule: PluginRule): boolean {
    try {
      return sourceRuleInt(rule.api) <= BigInt(PLUGIN_API_LEVEL);
    } catch {
      return false;
    }
  }
}

export function createRuleEngine(videoSniffer?: VideoSniffer, scriptDriver?: ScriptDriverFactory): RuleEngine {
  return new RuleEngine(
    defaultSearchStage,
    defaultRoadStage,
    globalCookieStore,
    videoSniffer,
    scriptDriver,
  );
}
