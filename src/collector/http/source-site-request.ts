import { receiveSourceXhrText } from './source-xhr-text';
import { receiveSourceFetchText } from './source-fetch-text';
export { HttpResponseError, HttpCancellationError } from './source-site-errors';
export type HttpTextResponse = { text: string; status: number; url?: string };
export type SourceSiteRequestOptions = {
  method: string;
  headers: Record<string, string>;
  body?: string;
  includeResponseUrl?: boolean;
};
/** Native RN has a public byte/progress XHR boundary. Fetch is used only when
 * that boundary is absent. Byte paths preserve Source UTF8/plain decoding and
 * observable12s receive idle clocks. Buffered text-only fallback cannot prove
 * decoding/chunk parity; pre-header TCP phase remains unknown.
 * TODO(htyf-native): native phase/coalescing/TLS/redirect/cookie/abort parity
 * still needs acceptance; see docs/htyf-migration-gaps.md. No implicit retry. */
export function requestSourceSiteText(
  url: string,
  options: SourceSiteRequestOptions,
  signal?: AbortSignal,
): Promise<HttpTextResponse> {
  return typeof globalThis.XMLHttpRequest === 'function'
    ? receiveSourceXhrText(url, options, signal)
    : receiveSourceFetchText(url, options, signal);
}
