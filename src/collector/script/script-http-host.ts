import { abortableRequest } from '../http/abortable-request';
import { sourceComponent } from '../http/source-dio-wire';
import { sourceUriScheme } from '../parse/source-uri';
import { hasSourceRequestHost } from '../parse/source-request-url';
import { SourceHistoryUtf8Decoder } from '@/utils/source-history-utf8';
import { decodeSourceHttpChunk } from '../http/source-http-utf8';
import { decodeBase64Bytes, encodeBase64Bytes } from '@/utils/base64';
import { strictUtf8Bytes } from './script-utf8';
import type { ScriptHostRequest } from './script-worker-session';
import { createScriptRedirectTransport, type ScriptRedirectClient } from './script-redirect-transport';

type RequestPolicy = {
  authorize: (url: string, method: string, headers: Readonly<Record<string, string>>) => boolean | Promise<boolean>;
  createXhr?: () => XMLHttpRequest;
  /** Experimental alternative; callers must independently verify the native
   * client's redirect and cookie isolation on the platform they ship. */
  redirectClient?: ScriptRedirectClient;
  maxBytes?: number;
};
type RequestResult = {
  content: string;
  headers: Record<string, string>;
  __kazumiBytes?: true;
  __kazumiEncoding?: string;
};
function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw Error('请求参数无效');
  return value as Record<string, unknown>;
}
const formPart = (value: string) => sourceComponent(value)
  .replace(/[!'()~]/g, char => `%${char.charCodeAt(0).toString(16).toUpperCase()}`)
  .replace(/%20/g, '+');
// Decode application/x-www-form-urlencoded with replacement for invalid UTF-8.
// Prefix one byte because SourceHistoryUtf8Decoder normally strips a BOM,
// while URLSearchParams preserves it in names and values.
function formDecode(input: string): string {
  const bytes: number[] = [0x78];
  const tokens = input.replace(/\+/g, ' ').match(/%[0-9a-fA-F]{2}|[^%]+|%/g) ?? [];
  for (const token of tokens) {
    const encoded = /^%[0-9a-fA-F]{2}$/.test(token) ? token : sourceComponent(token);
    for (let i = 0; i < encoded.length; i++) {
      if (encoded[i] === '%') {
        bytes.push(parseInt(encoded.slice(i + 1, i + 3), 16));
        i += 2;
      } else bytes.push(encoded.charCodeAt(i));
    }
  }
  return new SourceHistoryUtf8Decoder(true).convert(Uint8Array.from(bytes), true).slice(1);
}
function parseForm(input: string, stripQuestion = true): [string, string][] {
  const result: [string, string][] = [];
  const value = stripQuestion ? input.replace(/^\?/, '') : input;
  for (const pair of value.split('&')) {
    if (!pair) continue;
    const equals = pair.indexOf('=');
    result.push([formDecode(equals < 0 ? pair : pair.slice(0, equals)),
      formDecode(equals < 0 ? '' : pair.slice(equals + 1))]);
  }
  return result;
}
function queryDataEntries(value: unknown): [string, string][] {
  if (value == null) return [];
  return Object.entries(Object(value)).map(([key, item]) => [key, String(item)]);
}
function formDataEntries(value: unknown): [string, string][] {
  if (Array.isArray(value)) return value.map(pair => {
    if (!Array.isArray(pair) || pair.length !== 2) throw Error('表单数据无效');
    return [String(pair[0]), String(pair[1])];
  });
  if (value && typeof value === 'object')
    return Object.entries(value).map(([key, item]) => [key, String(item)]);
  return parseForm(String(value));
}
function serializeForm(entries: [string, string][]): string {
  return entries.map(([key, value]) => `${formPart(key)}=${formPart(value)}`).join('&');
}
function queryUrl(input: string, entries: [string, string][]) {
  if (!entries.length) return input;
  const hash = input.indexOf('#'), tail = hash < 0 ? '' : input.slice(hash);
  const head = hash < 0 ? input : input.slice(0, hash), query = head.indexOf('?');
  const base = query < 0 ? head : head.slice(0, query);
  // A URL's search string excludes its question mark before parsing.
  const items = query < 0 ? [] : parseForm(head.slice(query + 1), false);
  for (const [rawKey, value] of entries) {
    // URLSearchParams converts the name to a scalar-value string before set().
    const key = formDecode(formPart(rawKey));
    const first = items.findIndex(([name]) => name === key);
    if (first < 0) items.push([key, value]);
    else {
      items[first] = [key, value];
      for (let i = items.length - 1; i > first; i--)
        if (items[i][0] === key) items.splice(i, 1);
    }
  }
  return `${base}?${serializeForm(items)}${tail}`;
}
function responseHeaders(raw: string, status: number): Record<string, string> {
  const result: Record<string, string> = { status: `HTTP ${status}` };
  for (const line of raw.split(/\r?\n/)) {
    const colon = line.indexOf(':');
    if (colon <= 0) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (!key || key === 'status' || key === '__proto__') continue;
    Object.defineProperty(result, key, {
      value: Object.prototype.hasOwnProperty.call(result, key) ? `${result[key]}, ${value}` : value,
      enumerable: true, writable: true, configurable: true,
    });
  }
  return result;
}

function hasUtf8NativeCharset(headers: Record<string, string>): boolean {
  const contentType = headers['content-type'] ?? '';
  if (!/charset\s*=/i.test(contentType)) return true;
  const declared = [...contentType.matchAll(/charset\s*=\s*(?:"([^"]*)"|'([^']*)'|([^;,\s]+))/gi)];
  return declared.length === 1 && /^(?:utf-?8)$/i.test(declared[0][1] ?? declared[0][2] ?? declared[0][3]);
}

/** Explicit caller policy is mandatory. Native XHR can follow redirects before
 * JavaScript sees them, so authorization here covers the initial URL only.
 * Do not expose to untrusted rules until redirect/cookie isolation is solved. */
export function createScriptHttpHost(policy: RequestPolicy): ScriptHostRequest {
  const limit = policy.maxBytes ?? 2 * 1024 * 1024;
  if (!Number.isSafeInteger(limit) || limit < 1) throw Error('响应大小限制无效');
  return async (operation, input, signal) => {
    if (operation !== 'request') throw Error('不支持的宿主请求');
    if (signal.aborted) throw Error('请求已取消');
    const request = record(input), options = request.options == null ? {} : record(request.options);
    if (typeof request.url !== 'string' ||
        !/^https?$/.test(sourceUriScheme(request.url)) ||
        !hasSourceRequestHost(request.url)) throw Error('请求地址无效');
    const method = typeof options.method === 'string' ? options.method.toUpperCase() : 'GET';
    if (!['GET', 'POST', 'PUT', 'DELETE', 'HEAD'].includes(method)) throw Error('请求方法不支持');
    if (options.redirect === 0 && !policy.redirectClient) throw Error('当前网络接口无法禁止重定向');
    if (options.encoding != null && (typeof options.encoding !== 'string' || !options.encoding.trim() || options.encoding.length > 80))
      throw Error('响应编码无效');
    if (options.buffer != null && options.buffer !== 1 && options.buffer !== 2)
      throw Error('二进制模式无效');
    const headers: Record<string, string> = {};
    for (const [key, value] of Object.entries(options.headers == null ? {} : record(options.headers))) {
      if (typeof value !== 'string' || /[\r\n]/.test(key + value) ||
          /^(?:host|connection|content-length|transfer-encoding)$/i.test(key))
        throw Error('请求头无效');
      Object.defineProperty(headers, key, { value, enumerable: true, writable: true, configurable: true });
    }
    // Only interpret data as key/value pairs when it is actually used for a
    // query or form. JSON data may be an array, and an explicit body wins.
    const url = method === 'GET' ? queryUrl(request.url, queryDataEntries(options.data)) : request.url;
    let body: string | ArrayBuffer | undefined;
    if (method !== 'GET' && method !== 'HEAD') {
      if (options.body && typeof options.body === 'object' && '__kazumiBodyBytes' in options.body) {
        const encoded = options.body.__kazumiBodyBytes;
        if (typeof encoded !== 'string' || encoded.length > Math.ceil(2 * 1024 * 1024 / 3) * 4)
          throw Error('二进制请求体无效或过大');
        const bytes = decodeBase64Bytes(encoded);
        if (bytes.length > 2 * 1024 * 1024 || encodeBase64Bytes(bytes) !== encoded)
          throw Error('二进制请求体无效或过大');
        body = Uint8Array.from(bytes).buffer;
      } else if (options.body != null && options.body !== '') body = String(options.body);
      else if (options.data) {
        const contentType = Object.keys(headers).find(key => key.toLowerCase() === 'content-type');
        if (contentType && headers[contentType].toLowerCase().includes('json'))
          body = JSON.stringify(options.data);
        else {
          body = serializeForm(formDataEntries(options.data));
          if (!contentType) headers['Content-Type'] = 'application/x-www-form-urlencoded';
        }
      }
    }
    const timeout = typeof options.timeout === 'number' && Number.isFinite(options.timeout) && options.timeout > 0
      ? Math.min(Math.ceil(options.timeout), 60000) : 5000;
    if (policy.redirectClient) {
      const transport = createScriptRedirectTransport(policy.redirectClient, {
        authorize: policy.authorize, timeoutMs: timeout, followRedirects: options.redirect !== 0,
      });
      const response = await transport({
        url, method: method as 'GET' | 'POST' | 'PUT' | 'DELETE' | 'HEAD', headers, body,
      }, signal);
      const received = responseHeaders(response.headers.map(header => `${header.key}: ${header.value}`).join('\r\n'), response.status);
      const charset = /charset\s*=\s*["']?([^\s;"']+)/i.exec(received['content-type'] ?? '')?.[1];
      const encoding = charset || (typeof options.encoding === 'string' ? options.encoding.trim() : undefined);
      if (response.bodyBytes != null) {
        if (!(response.bodyBytes instanceof ArrayBuffer)) throw Error('二进制响应不可用');
        const bytes = new Uint8Array(response.bodyBytes);
        if (bytes.length > limit) throw Error('响应过大');
        const binary = options.buffer === 1 || options.buffer === 2;
        const content = binary || (encoding && !/^(?:utf-?8)$/i.test(encoding))
          ? encodeBase64Bytes(bytes)
          : decodeSourceHttpChunk(new SourceHistoryUtf8Decoder(true), bytes, true);
        return { content, headers: received,
          ...(options.buffer === 1 ? { __kazumiBytes: true as const } : {}),
          ...(!binary && encoding && !/^(?:utf-?8)$/i.test(encoding) ? { __kazumiEncoding: encoding } : {}) };
      }
      const content = response.bodyString ?? '';
      // iOS can strip a UTF-8 BOM during decoding. Only reconstruct bytes when
      // strict decoding, charset, no content coding and wire length all agree.
      const binary = options.buffer === 1 || options.buffer === 2;
      // For text only, the native client may have decoded GBK before the
      // bridge. This cannot establish byte identity for binary callers.
      const nativeText = !binary && typeof response.bodyString === 'string' &&
        response.nativeTextCharset === 'gbk' && encoding?.toLowerCase() === 'gbk';
      const needsBytes = binary || Boolean(encoding && !/^(?:utf-?8)$/i.test(encoding) && !nativeText);
      if (needsBytes) {
        if (!response.strictUtf8Text || typeof response.bodyString !== 'string' ||
            !hasUtf8NativeCharset(received) || received['content-encoding'] || received['transfer-encoding'] ||
            !/^\d+$/.test(received['content-length'] ?? ''))
          throw Error('当前网络接口未保留响应原始字节');
        const bytes = strictUtf8Bytes(content, limit);
        if (Number(received['content-length']) !== bytes.length)
          throw Error('当前网络接口未保留响应原始字节');
        return { content:encodeBase64Bytes(bytes), headers:received,
          ...(options.buffer === 1 ? { __kazumiBytes:true as const } : {}),
          ...(!binary && encoding ? { __kazumiEncoding:encoding } : {}) };
      }
      let size = 0;
      for (const char of content) {
        const code = char.codePointAt(0)!;
        size += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
        if (size > limit) throw Error('响应过大');
      }
      return { content, headers: received,
        ...(options.buffer === 1 ? { __kazumiBytes: true as const } : {}) };
    }
    let approved: boolean;
    try {
      approved = await abortableRequest(() => Promise.resolve(policy.authorize(url, method, Object.freeze({ ...headers }))), signal);
    } catch (error) {
      if (signal.aborted) throw Error('请求已取消');
      throw error;
    }
    if (!approved) throw Error('请求地址未获授权');
    return new Promise<RequestResult>((resolve, reject) => {
      let xhr: XMLHttpRequest | undefined, settled = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const cleanup = () => {
        clearTimeout(timer);
        signal.removeEventListener('abort', cancel);
        if (xhr) { xhr.onload = null; xhr.onerror = null; xhr.onabort = null; xhr.onprogress = null; }
      };
      const fail = (error: Error, abort = false) => {
        if (settled) return;
        settled = true; cleanup();
        if (abort) try { xhr?.abort(); } catch { /* already settled */ }
        reject(error);
      };
      const cancel = () => fail(Error('请求已取消'), true);
      try {
        if (signal.aborted) { cancel(); return; }
        xhr = (policy.createXhr ?? (() => new XMLHttpRequest()))();
        xhr.open(method, url, true);
        xhr.responseType = 'arraybuffer';
        xhr.withCredentials = false;
        for (const [key, value] of Object.entries(headers)) xhr.setRequestHeader(key, value);
        xhr.onprogress = event => {
          if (Number.isFinite(event.loaded) && event.loaded > limit) fail(Error('响应过大'), true);
        };
        xhr.onload = () => {
          if (settled || !xhr) return;
          try {
            if (signal.aborted) { cancel(); return; }
            const raw = xhr.response;
            if (raw != null && !(raw instanceof ArrayBuffer)) throw Error('二进制响应不可用');
            const bytes = new Uint8Array(raw ?? new ArrayBuffer(0));
            if (bytes.length > limit) throw Error('响应过大');
            const received = responseHeaders(xhr.getAllResponseHeaders(), xhr.status);
            let content: string, encoding: string | undefined;
            if (options.buffer === 1 || options.buffer === 2) content = encodeBase64Bytes(bytes);
            else {
              const charset = /charset\s*=\s*["']?([^\s;"']+)/i.exec(received['content-type'] ?? '')?.[1];
              encoding = charset || (typeof options.encoding === 'string' ? options.encoding.trim() : undefined);
              content = encoding && !/^(?:utf-?8)$/i.test(encoding)
                ? encodeBase64Bytes(bytes)
                : decodeSourceHttpChunk(new SourceHistoryUtf8Decoder(true), bytes, true);
            }
            settled = true; cleanup();
            resolve({ content, headers: received,
              ...(options.buffer === 1 ? { __kazumiBytes: true as const } : {}),
              ...(encoding && !/^(?:utf-?8)$/i.test(encoding) ? { __kazumiEncoding: encoding } : {}) });
          } catch (error) { fail(error instanceof Error ? error : Error('响应解析失败')); }
        };
        xhr.onerror = () => { if (!settled) { settled = true; cleanup(); resolve({ content: '', headers: { error: '网络请求失败' } }); } };
        xhr.onabort = () => fail(Error('请求已取消'));
        signal.addEventListener('abort', cancel, { once: true });
        if (signal.aborted) { cancel(); return; }
        timer = setTimeout(() => {
          if (settled) return;
          settled = true; cleanup();
          try { xhr?.abort(); } catch { /* already settled */ }
          resolve({ content: '', headers: { error: '请求超时' } });
        }, timeout);
        xhr.send(body);
      } catch (error) { fail(error instanceof Error ? error : Error('请求失败'), true); }
    });
  };
}
