import { sourceUriScheme } from '../parse/source-uri';
import type {
  HttpTextResponse,
  SourceSiteRequestOptions,
} from './source-site-request';
import {
  HttpCancellationError,
  HttpResponseError,
  HttpReceiveTimeoutError,
  HttpUnresolvedTimeoutError,
} from './source-site-errors';
import { SourceReceiveClock } from './source-receive-clock';
import { SourceHistoryUtf8Decoder } from '@/utils/source-history-utf8';
import { decodeSourceHttpChunk } from './source-http-utf8';
import { Headers as ResponseHeaders } from './source-response-headers';
/** RN arraybuffer exposes actual bytes while public progress reports delivery.
 * Text responseType would honor native charset decoding,unlike Dio's UTF8
 * replacement decoder. Never access a private request ID/NativeNetworking API. */
export function receiveSourceXhrText(
  url: string,
  options: SourceSiteRequestOptions,
  signal?: AbortSignal,
  create: () => XMLHttpRequest = () => new XMLHttpRequest(),
): Promise<HttpTextResponse> {
  if (signal?.aborted)
    return Promise.reject(new HttpCancellationError(url, signal.reason, 'xhr'));
  return new Promise((resolve, reject) => {
    let xhr: XMLHttpRequest,
      clock: SourceReceiveClock | undefined,
      settled = false,
      headers = false,
      loaded = 0;
    const cleanup = () => {
      clock?.stop();
      signal?.removeEventListener('abort', cancel);
      if (xhr) {
        xhr.onload = null;
        xhr.onerror = null;
        xhr.onabort = null;
        xhr.ontimeout = null;
        xhr.onprogress = null;
        xhr.onreadystatechange = null;
      }
    };
    const fail = (error: unknown, abort = false) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (abort) {
        try {
          xhr?.abort();
        } catch {
          /* Rejection is already authoritative. */
        }
      }
      reject(error);
    };
    const cancel = () =>
      fail(new HttpCancellationError(url, signal?.reason, 'xhr'), true);
    try {
      if (!/^https?$/.test(sourceUriScheme(url)))
        throw new Error('Unsupported HTTP request URI');
      xhr = create();
      xhr.open(options.method, url, true);
      xhr.responseType = 'arraybuffer';
      xhr.timeout = 0;
      // Source PluginSiteClient has no ambient host CookieJar. Explicit rule
      // Cookie headers still pass through; profile/redirect isolation is N10.
      xhr.withCredentials = false;
      for (const [key, value] of Object.entries(options.headers))
        xhr.setRequestHeader(key, value);
      xhr.onreadystatechange = () => {
        if (!settled && xhr.readyState === 2 && xhr.status > 0 && !headers) {
          headers = true;
          clock?.headers();
        }
      };
      xhr.onprogress = event => {
        if (
          !settled &&
          headers &&
          Number.isFinite(event.loaded) &&
          event.loaded > loaded
        ) {
          loaded = event.loaded;
          clock?.chunk();
        }
      };
      xhr.onload = () => {
        if (settled) return;
        try {
          if (signal?.aborted) {
            cancel();
            return;
          }
          const response = xhr.response;
          if (!(response instanceof ArrayBuffer))
            throw new Error('Native HTTP arraybuffer response unavailable');
          const text = decodeSourceHttpChunk(
              new SourceHistoryUtf8Decoder(true),
              new Uint8Array(response),
              true,
            ),
            status = xhr.status,
            rawHeaders = new ResponseHeaders();
          for (const line of xhr.getAllResponseHeaders().split(/\r?\n/)) {
            const colon = line.indexOf(':');
            if (colon > 0)
              rawHeaders.append(
                line.slice(0, colon).trim(),
                line.slice(colon + 1).trim(),
              );
          }
          if (status < 200 || status >= 300)
            throw new HttpResponseError(url, status, text, rawHeaders, 'xhr');
          settled = true;
          cleanup();
          resolve({ text, status, ...(options.includeResponseUrl ? { url:xhr.responseURL || url } : {}) });
        } catch (error) {
          fail(error);
        }
      };
      // Public events do not distinguish TLS/certificate/DNS/connection classes.
      xhr.onerror = () => fail(new Error('网络请求失败'));
      xhr.ontimeout = () =>
        fail(
          headers
            ? new HttpReceiveTimeoutError(url, 'xhr')
            : new HttpUnresolvedTimeoutError(url, 'xhr'),
          true,
        );
      xhr.onabort = () =>
        fail(
          signal?.aborted
            ? new HttpCancellationError(url, signal.reason, 'xhr')
            : new Error('Native HTTP request aborted'),
        );
      signal?.addEventListener('abort', cancel, { once: true });
      if (signal?.aborted) {
        cancel();
        return;
      }
      clock = new SourceReceiveClock(phase =>
        fail(
          phase === 'receive'
            ? new HttpReceiveTimeoutError(url, 'xhr')
            : new HttpUnresolvedTimeoutError(url, 'xhr'),
          true,
        ),
      );
      xhr.send(options.body);
    } catch (error) {
      fail(error, true);
    }
  });
}
