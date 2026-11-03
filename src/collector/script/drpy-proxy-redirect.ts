import URLParse from 'url-parse';
import { sourceUriQueryEntries } from '../parse/source-uri';
import { isPublicScriptUrl } from './script-network-policy';
import { DrpyPlaybackError, isDrpyDefaultProxyUrl, type DrpyResolutionPort } from './drpy-playback-resolver';
import type { DrpySourceDriver } from './drpy-source-driver';

/** Resolve proxy responses that redirect directly to a public media URL.
 * Playlist and segment bodies still require a local HTTP server. */
export function createDrpyProxyRedirectResolver(driver: DrpySourceDriver): DrpyResolutionPort {
  return async (url, { headers, offset, signal }) => {
    if (!driver.supportsProxy) throw new DrpyPlaybackError('proxyUnavailable', '规则代理不可用');
    let current = url;
    const visited = new Set<string>();
    for (let hop = 0; hop < 5; hop++) {
      if (signal?.aborted) throw signal.reason ?? Error('播放解析已取消');
      if (!isDrpyDefaultProxyUrl(current) || visited.has(current))
        throw new DrpyPlaybackError('proxyUnavailable', '规则代理重定向无效');
      visited.add(current);
      const params = Object.fromEntries(sourceUriQueryEntries(current));
      const result = await driver.proxy(params, signal);
      if (!Array.isArray(result) || ![301, 302, 303, 307, 308].includes(result[0]) ||
          !result[3] || typeof result[3] !== 'object' || Array.isArray(result[3]))
        throw new DrpyPlaybackError('proxyUnavailable', '规则代理需要本地服务');
      const locations = Object.entries(result[3]).filter(([key]) => key.toLowerCase() === 'location');
      const location = locations.length === 1 ? locations[0][1] : undefined;
      if (typeof location !== 'string' || !location.trim() || /[\u0000-\u001f\u007f\\]/.test(location))
        throw new DrpyPlaybackError('proxyUnavailable', '规则代理重定向无效');
      const target = URLParse(location.trim(), current).href;
      if (isDrpyDefaultProxyUrl(target)) { current = target; continue; }
      if (!isPublicScriptUrl(target)) throw new DrpyPlaybackError('proxyUnavailable', '规则代理目标不可用');
      const safeHeaders = Object.fromEntries(Object.entries(headers).filter(([key]) =>
        !/^(?:authorization|cookie|proxy-authorization)$/i.test(key)));
      return { url:target, headers:safeHeaders, offset, type:'online' };
    }
    throw new DrpyPlaybackError('proxyUnavailable', '规则代理重定向次数过多');
  };
}
