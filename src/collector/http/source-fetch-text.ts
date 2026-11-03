import { abortableRequest } from './abortable-request';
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
/** Real ReadableStream boundaries can reset idle time. A buffered text-only
 * fetch cannot observe chunks and retains an explicitly unproven body budget;
 * it must never be described as Source receive-clock equivalence. */
export async function receiveSourceFetchText(
  url: string,
  options: SourceSiteRequestOptions,
  signal?: AbortSignal,
): Promise<HttpTextResponse> {
  const control = new AbortController();
  let stoppedByClock: Error | undefined,
    reader: ReadableStreamDefaultReader<Uint8Array> | undefined,
    observable = true;
  const clock = new SourceReceiveClock(phase => {
    stoppedByClock =
      phase === 'receive' && observable
        ? new HttpReceiveTimeoutError(url, 'fetch')
        : new HttpUnresolvedTimeoutError(
            url,
            'fetch',
            phase === 'receive' ? 'bodyUnobservable' : 'beforeHeaders',
          );
    control.abort(stoppedByClock);
  });
  const cancel = () => control.abort(signal?.reason);
  if (signal?.aborted) cancel();
  else signal?.addEventListener('abort', cancel, { once: true });
  try {
    const { includeResponseUrl, ...requestOptions } = options;
    const response = await abortableRequest(
      () => fetch(url, { ...requestOptions, signal: control.signal }),
      control.signal,
    );
    clock.headers();
    let text = '';
    if (response.body && typeof response.body.getReader === 'function') {
      reader = response.body.getReader();
      const decoder = new SourceHistoryUtf8Decoder(true);
      while (true) {
        const chunk = await abortableRequest(
          () => reader!.read(),
          control.signal,
        );
        if (chunk.done) {
          text += decodeSourceHttpChunk(decoder, new Uint8Array(), true);
          break;
        }
        clock.chunk();
        text += decodeSourceHttpChunk(decoder, chunk.value);
      }
    } else {
      observable = false;
      text = await abortableRequest(() => response.text(), control.signal);
    }
    if (signal?.aborted) throw new HttpCancellationError(url, signal.reason);
    if (!response.ok)
      throw new HttpResponseError(url, response.status, text, response.headers);
    return { text, status: response.status, ...(includeResponseUrl ? { url:response.url || url } : {}) };
  } catch (error) {
    if (signal?.aborted)
      throw new HttpCancellationError(url, signal.reason ?? error);
    if (stoppedByClock) throw stoppedByClock;
    throw error;
  } finally {
    clock.stop();
    signal?.removeEventListener('abort', cancel);
    if (reader) {
      if (control.signal.aborted) {
        try {
          void reader.cancel(control.signal.reason).catch(() => {});
        } catch {
          /* Native cancellation remains unaccepted. */
        }
      }
      try {
        reader.releaseLock();
      } catch {
        /* A late ignored native read remains consumed by abortableRequest. */
      }
    }
  }
}
