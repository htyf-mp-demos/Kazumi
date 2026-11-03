import URLParse from 'url-parse';
import { abortableRequest } from '../http/abortable-request';
import { sourceUriQueryEntries } from '../parse/source-uri';
import { sourceHttpOrigin } from '../utils/http-origin';
import type { VideoSource } from '../models/video-source';
import type { DrpyPlayPlan } from './drpy-result-adapter';

export type DrpyPlaybackErrorCode =
  | 'invalidSelection' | 'invalidUrl' | 'invalidHeader' | 'unsupportedContent'
  | 'proxyUnavailable' | 'pageResolverUnavailable' | 'externalParserUnavailable';
export class DrpyPlaybackError extends Error {
  constructor(readonly code: DrpyPlaybackErrorCode, message: string) {
    super(message);
    this.name = 'DrpyPlaybackError';
  }
}

export type DrpyResolutionContext = { headers: Record<string, string>; offset: number; signal?: AbortSignal };
export type DrpyResolutionPort = (url: string, context: DrpyResolutionContext) => Promise<VideoSource>;
export type DrpyPlaybackOptions = {
  offset?: number;
  signal?: AbortSignal;
  resolvePage?: DrpyResolutionPort;
  resolveProxy?: DrpyResolutionPort;
  resolveExternal?: DrpyResolutionPort;
  /** Needed when a runtime uses a non-default proxy address. */
  isProxyUrl?: (url: string) => boolean;
  /** Only enable when the rule explicitly requires credentials on a CDN. */
  allowCrossOriginSensitiveHeaders?: boolean;
};

function requestHeaders(input: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const [key, value] of Object.entries(input)) {
    if (!key || typeof value !== 'string' || /[\r\n]/.test(key + value) ||
        /^(?:host|connection|content-length|transfer-encoding)$/i.test(key))
      throw new DrpyPlaybackError('invalidHeader', '播放请求头无效');
    const old = Object.keys(headers).find(name => name.toLowerCase() === key.toLowerCase());
    if (old) delete headers[old];
    Object.defineProperty(headers, key, { value, enumerable:true, writable:true, configurable:true });
  }
  return headers;
}

/** Recognizes the default drpy3 proxy endpoint; arbitrary custom proxy URLs
 * require the runtime owner to provide isProxyUrl. A local media URL itself is
 * not assumed to be a proxy. */
export function isDrpyDefaultProxyUrl(url: string) {
  const origin = sourceHttpOrigin(url);
  if (!origin || !['http://127.0.0.1:9978', 'http://localhost:9978', 'http://[0:0:0:0:0:0:0:1]:9978'].includes(origin)) return false;
  try {
    return URLParse(url).pathname === '/proxy' &&
      sourceUriQueryEntries(url).some(([key, value]) => key === 'do' && value === 'js');
  } catch { return false; }
}

function requireVideo(result: VideoSource, offset: number): VideoSource {
  if (!result || typeof result.url !== 'string' || !sourceHttpOrigin(result.url))
    throw new DrpyPlaybackError('invalidUrl', '解析器没有返回有效的视频地址');
  return { ...result, headers: requestHeaders(result.headers ?? {}), offset, type:'online' };
}

/** Adapts one selected drpy result. The caller owns any WebView lease and proxy
 * implementation; this function neither starts a server nor silently chooses a
 * different candidate when the selected one is unavailable. */
export async function resolveDrpyPlayback(
  plan: DrpyPlayPlan,
  candidateIndex: number,
  options: DrpyPlaybackOptions,
): Promise<VideoSource> {
  if (options.signal?.aborted) throw options.signal.reason ?? Error('播放解析已取消');
  const candidate = Number.isInteger(candidateIndex) ? plan.candidates[candidateIndex] : undefined;
  if (!candidate) throw new DrpyPlaybackError('invalidSelection', '无效的播放候选');
  const url = candidate.url.trim();
  if (/^(?:novel|pics|music):\/\//i.test(url))
    throw new DrpyPlaybackError('unsupportedContent', '该来源返回的内容不是视频');
  if (!sourceHttpOrigin(url)) throw new DrpyPlaybackError('invalidUrl', '播放地址无效');
  const offset = options.offset ?? 0;
  if (!Number.isFinite(offset) || offset < 0)
    throw new DrpyPlaybackError('invalidSelection', '播放位置无效');
  const headers = requestHeaders(plan.headers);
  const context: DrpyResolutionContext = { headers, offset, signal:options.signal };
  const run = (port: DrpyResolutionPort) => options.signal
    ? abortableRequest(() => port(url, context), options.signal)
    : port(url, context);
  if (isDrpyDefaultProxyUrl(url) || options.isProxyUrl?.(url)) {
    if (!options.resolveProxy) throw new DrpyPlaybackError('proxyUnavailable', '规则代理尚不可用');
    return requireVideo(await run(options.resolveProxy), offset);
  }
  if (plan.jx === 1) {
    if (!options.resolveExternal) throw new DrpyPlaybackError('externalParserUnavailable', '外部解析器尚不可用');
    return requireVideo(await run(options.resolveExternal), offset);
  }
  if (plan.parse === 1) {
    if (!options.resolvePage) throw new DrpyPlaybackError('pageResolverUnavailable', '播放页解析器尚不可用');
    const resolved = requireVideo(await run(options.resolvePage), offset);
    const sameOrigin = sourceHttpOrigin(url) === sourceHttpOrigin(resolved.url);
    const merged = { ...(resolved.headers ?? {}) };
    for (const [key, value] of Object.entries(headers)) {
      if (!sameOrigin && !options.allowCrossOriginSensitiveHeaders &&
          /^(?:authorization|cookie|proxy-authorization)$/i.test(key)) continue;
      const old = Object.keys(merged).find(name => name.toLowerCase() === key.toLowerCase());
      if (old) delete merged[old];
      Object.defineProperty(merged, key, { value, enumerable:true, writable:true, configurable:true });
    }
    return { ...resolved, headers:merged };
  }
  return { url, headers, offset, type:'online' };
}
