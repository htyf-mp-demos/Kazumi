import URLParse from 'url-parse';
import { abortableRequest } from '../http/abortable-request';
import { sourceHttpOrigin } from '../utils/http-origin';

export type ScriptRedirectRequest = {
  url: string;
  method: 'GET' | 'HEAD' | 'POST' | 'PUT' | 'DELETE';
  headers: Record<string, string>;
  body?: string | ArrayBuffer;
};

export type ScriptRedirectResponse = {
  status: number;
  url: string;
  redirected: boolean;
  headers: { key: string; value: string }[];
  bodyString?: string;
  bodyBytes?: ArrayBuffer;
  /** The client uses strict UTF-8 decoding when no other charset is selected. */
  strictUtf8Text?: boolean;
  /** Native text decoder attempted this exact response charset before any
   * fallback; this is never evidence of preserved raw bytes. */
  nativeTextCharset?: 'gbk';
};

export type ScriptRedirectClient = {
  request(request: ScriptRedirectRequest & {
    requestId: string;
    followRedirects: false;
    credentials: 'omit';
    timeoutMs: number;
  }): Promise<ScriptRedirectResponse>;
  cancelRequest(id: string): void;
};

type Policy = {
  authorize: (url: string, method: string, headers: Readonly<Record<string, string>>) => boolean | Promise<boolean>;
  maxRedirects?: number;
  timeoutMs?: number;
  followRedirects?: boolean;
};

let nextRequest = 0;
function checkUrl(url: string): string {
  const origin = sourceHttpOrigin(url);
  const parsed = URLParse(url);
  if (!origin || parsed.username || parsed.password || /[\u0000-\u0020\u007f\\]/.test(url))
    throw Error('请求地址无效');
  return origin;
}

/** Match native URL loading for literal spaces without changing escaped query
 * values. Validate the encoded address before policy evaluation or transport. */
function normalizeRequestUrl(url: string): string {
  if (!/^https?:\/\//i.test(url) || /[\u0000-\u001f\u007f\\]/.test(url))
    throw Error('请求地址无效');
  const normalized = url.replace(/ /g, '%20');
  checkUrl(normalized);
  return normalized;
}

/** Each hop must be authorized before the native client sees it. This depends
 * on a native implementation that actually honors followRedirects/credentials.
 * It does not isolate DNS, cap native buffering, or verify native behavior. */
export function createScriptRedirectTransport(client: ScriptRedirectClient, policy: Policy) {
  const maxRedirects = policy.maxRedirects ?? 5;
  const timeoutMs = policy.timeoutMs ?? 15000;
  if (!Number.isSafeInteger(maxRedirects) || maxRedirects < 0 || maxRedirects > 20 ||
      !Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 60000)
    throw Error('请求限制无效');
  const run = async (initial: ScriptRedirectRequest, signal: AbortSignal): Promise<ScriptRedirectResponse> => {
    let current = { ...initial, url: normalizeRequestUrl(initial.url), headers: { ...initial.headers } };
    const deadline = Date.now() + timeoutMs;
    for (let hop = 0; ; hop++) {
      if (signal.aborted) throw Error('请求已取消');
      const origin = checkUrl(current.url);
      const remaining = deadline - Date.now();
      if (remaining <= 0) throw Error('请求超时');
      const allowed = await abortableRequest(
        () => Promise.resolve(policy.authorize(current.url, current.method, Object.freeze({ ...current.headers }))),
        signal,
      );
      if (!allowed) throw Error('请求地址未获授权');
      if (signal.aborted) throw Error('请求已取消');
      const budget = deadline - Date.now();
      if (budget <= 0) throw Error('请求超时');
      const requestId = `kazumi-rule-${++nextRequest}`;
      const cancel = () => { try { client.cancelRequest(requestId); } catch { /* already finished */ } };
      signal.addEventListener('abort', cancel, { once: true });
      let response: ScriptRedirectResponse;
      try {
        response = await abortableRequest(() => client.request({
          ...current, requestId, followRedirects: false, credentials: 'omit', timeoutMs: budget,
        }), signal);
      } finally {
        signal.removeEventListener('abort', cancel);
      }
      if (signal.aborted) throw Error('请求已取消');
      if (response.redirected || checkUrl(response.url) !== origin)
        throw Error('网络接口未按要求禁止重定向');
      const location = response.headers.find(header => header.key.toLowerCase() === 'location')?.value;
      if (![301, 302, 303, 307, 308].includes(response.status) || !location)
        return response;
      if (policy.followRedirects === false) return response;
      if (hop >= maxRedirects) throw Error('重定向次数过多');
      if (/[\u0000-\u001f\u007f\\]/.test(location)) throw Error('请求地址无效');
      const nextUrl = normalizeRequestUrl(URLParse(location.replace(/ /g, '%20'), current.url).href);
      const nextOrigin = checkUrl(nextUrl);
      const headers = { ...current.headers };
      if (origin !== nextOrigin)
        for (const key of Object.keys(headers))
          if (/^(authorization|proxy-authorization|cookie)$/i.test(key)) delete headers[key];
      const switchToGet = (response.status === 303 && current.method !== 'HEAD') ||
        ((response.status === 301 || response.status === 302) && current.method === 'POST');
      if (switchToGet)
        for (const key of Object.keys(headers))
          if (/^(content-type|content-length|transfer-encoding)$/i.test(key)) delete headers[key];
      current = {
        url: nextUrl,
        method: switchToGet ? 'GET' : current.method,
        headers,
        ...(switchToGet || current.body === undefined ? {} : { body: current.body }),
      };
    }
  };
  return async (initial: ScriptRedirectRequest, signal: AbortSignal): Promise<ScriptRedirectResponse> => {
    if (signal.aborted) throw Error('请求已取消');
    const control = new AbortController();
    let timedOut = false;
    const cancel = () => control.abort(signal.reason);
    signal.addEventListener('abort', cancel, { once: true });
    const timer = setTimeout(() => {
      timedOut = true;
      control.abort();
    }, timeoutMs);
    try {
      if (signal.aborted) cancel();
      return await run(initial, control.signal);
    } catch (error) {
      if (timedOut) throw Error('请求超时');
      throw error;
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
    }
  };
}
