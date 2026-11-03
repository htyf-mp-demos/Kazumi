import { decodeSourceHttpChunk } from '@/collector/http/source-http-utf8';
import { SourceHistoryUtf8Decoder } from '@/utils/source-history-utf8';
import { DownloadHttpError } from './download-errors';

const MAX_PLAYLIST_BYTES = 2 * 1024 * 1024;
const TIMEOUT_MS = 15000;
const PRE_HEADER_TIMEOUT_MS = 30000;
export class NotHlsPlaylistError extends Error {}

function validate(text: string, url: string) {
  if (!text.trimStart().startsWith('#EXTM3U'))
    throw new NotHlsPlaylistError('不是有效 HLS 清单');
  return { text, url };
}

/** A public RN XHR progress callback can stop oversized probes during receipt.
 * A fetch fallback remains for environments without XHR. */
export function readHlsPlaylist(
  url: string,
  headers: Record<string, string>,
  signal?: AbortSignal,
  createXhr?: () => XMLHttpRequest,
): Promise<{ text: string; url: string }> {
  if (signal?.aborted) return Promise.reject(new Error('已暂停'));
  const factory = createXhr ?? (typeof globalThis.XMLHttpRequest === 'function'
    ? () => new XMLHttpRequest()
    : undefined);
  if (!factory) return readWithFetch(url, headers, signal);
  return new Promise((resolve, reject) => {
    let xhr: XMLHttpRequest;
    let settled = false;
    let receivedHeaders = false;
    let receivedBytes = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const cleanup = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', cancel);
      xhr.onload = null;
      xhr.onerror = null;
      xhr.ontimeout = null;
      xhr.onabort = null;
      xhr.onprogress = null;
      xhr.onreadystatechange = null;
    };
    const fail = (error: Error, abort = false) => {
      if (settled) return;
      settled = true;
      if (xhr) {
        cleanup();
        if (abort) {
          try { xhr.abort(); } catch { /* already settled */ }
        }
      }
      reject(error);
    };
    const cancel = () => fail(new Error('已暂停'), true);
    const tooLarge = () => fail(new NotHlsPlaylistError('响应过大，非 M3U8 播放列表'), true);
    const arm = (delay: number) => {
      clearTimeout(timer);
      timer = setTimeout(() => fail(new Error('读取清单超时'), true), delay);
    };
    try {
      xhr = factory();
      xhr.open('GET', url, true);
      xhr.responseType = 'arraybuffer';
      // XHR's timeout is total elapsed time; Dio's receive timeout resets
      // when bytes arrive. Native XHR doesn't expose the TCP-open boundary.
      xhr.timeout = 0;
      xhr.withCredentials = false;
      for (const [key, value] of Object.entries(headers)) xhr.setRequestHeader(key, value);
      xhr.onreadystatechange = () => {
        if (settled || xhr.readyState !== 2 || receivedHeaders) return;
        if (xhr.status < 200 || xhr.status >= 300) {
          fail(
            new DownloadHttpError(xhr.status, `读取清单失败 HTTP ${xhr.status}`),
            true,
          );
          return;
        }
        const declared = Number(xhr.getResponseHeader('content-length') ?? NaN);
        if (Number.isFinite(declared) && declared > MAX_PLAYLIST_BYTES) {
          tooLarge();
          return;
        }
        receivedHeaders = true;
        arm(TIMEOUT_MS);
      };
      xhr.onprogress = event => {
        if (!Number.isFinite(event.loaded) || event.loaded <= receivedBytes) return;
        receivedBytes = event.loaded;
        if (receivedBytes > MAX_PLAYLIST_BYTES) {
          tooLarge();
          return;
        }
        receivedHeaders = true;
        arm(TIMEOUT_MS);
      };
      xhr.onerror = () => fail(new Error('读取清单失败：网络错误'));
      xhr.ontimeout = () => fail(new Error('读取清单超时'));
      xhr.onabort = () => fail(new Error('读取清单已取消'));
      xhr.onload = () => {
        if (settled) return;
        try {
          if (xhr.status < 200 || xhr.status >= 300)
            throw new DownloadHttpError(
              xhr.status,
              `读取清单失败 HTTP ${xhr.status}`,
            );
          if (!(xhr.response instanceof ArrayBuffer))
            throw new Error('读取清单失败：原生响应不可用');
          if (xhr.response.byteLength > MAX_PLAYLIST_BYTES) {
            tooLarge();
            return;
          }
          const text = decodeSourceHttpChunk(new SourceHistoryUtf8Decoder(true), new Uint8Array(xhr.response), true);
          const result = validate(text, xhr.responseURL || url);
          settled = true;
          cleanup();
          resolve(result);
        } catch (error) {
          fail(error instanceof Error ? error : new Error(String(error)));
        }
      };
      signal?.addEventListener('abort', cancel, { once: true });
      if (signal?.aborted) cancel();
      else {
        // 15s connect + 15s receive is a guard, not separate phase evidence.
        arm(PRE_HEADER_TIMEOUT_MS);
        xhr.send();
      }
    } catch (error) {
      fail(error instanceof Error ? error : new Error(String(error)), true);
    }
  });
}

async function readWithFetch(url: string, headers: Record<string, string>, signal?: AbortSignal) {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal?.addEventListener('abort', cancel, { once: true });
  const timeout = setTimeout(cancel, TIMEOUT_MS);
  try {
    if (signal?.aborted) throw new Error('已暂停');
    const response = await fetch(url, { headers, signal: controller.signal });
    if (!response.ok)
      throw new DownloadHttpError(
        response.status,
        `读取清单失败 HTTP ${response.status}`,
      );
    const declared = Number(response.headers?.get('content-length') ?? NaN);
    if (Number.isFinite(declared) && declared > MAX_PLAYLIST_BYTES)
      throw new NotHlsPlaylistError('响应过大，非 M3U8 播放列表');
    const text = await response.text();
    if (text.length > MAX_PLAYLIST_BYTES)
      throw new NotHlsPlaylistError('响应过大，非 M3U8 播放列表');
    return validate(text, response.url || url);
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', cancel);
  }
}
