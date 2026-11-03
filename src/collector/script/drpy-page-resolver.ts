import { abortableRequest } from '../http/abortable-request';
import type { VideoSniffer } from '../webview/video-sniffer-types';
import type { DrpyResolutionPort } from './drpy-playback-resolver';

/** Use a route-scoped VideoSniffer lease. Only Cookie and User-Agent can be
 * applied to the initial page with the existing WebView interface; other rule
 * headers are still preserved by the playback adapter for the media request. */
export function createDrpyPageResolver(sniffer: VideoSniffer): DrpyResolutionPort {
  return async (url, { headers, offset, signal }) => {
    const lookup = (key: string) => Object.entries(headers)
      .find(([name]) => name.toLowerCase() === key)?.[1];
    const cookie = lookup('cookie'), userAgent = lookup('user-agent');
    const options = {
      offset,
      ...(cookie || userAgent ? { pageSession:{ cookie:cookie ?? '', userAgent } } : {}),
    };
    let active = true;
    const cancel = () => { if (active) sniffer.cancel(); };
    signal?.addEventListener('abort', cancel, { once:true });
    try {
      if (signal?.aborted) throw signal.reason ?? Error('播放解析已取消');
      const request = () => sniffer.resolve(url, options);
      return signal ? await abortableRequest(request, signal) : await request();
    } finally {
      active = false;
      signal?.removeEventListener('abort', cancel);
    }
  };
}
