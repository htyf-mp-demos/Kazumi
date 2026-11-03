/**
 * 视频 URL 解码与过滤工具。
 *
 * Legacy 模式下 iframe src 常将真实 m3u8 藏在 query 参数中，需额外解码。
 */
import createSourceMediaUri from './source-media-uri';

let sourceMediaUri: ((input: string) => string) | undefined;

/** Keep the original Dart error category and diagnostic at the JS boundary. */
class SourceMediaUriError extends Error {
  constructor(type: string, message: string) {
    super(message);
    this.name = type;
  }
  toString() {
    return this.message;
  }
}

function runSourceMediaUri(op: 'decode' | 'encode', value: string): string {
  sourceMediaUri ??= createSourceMediaUri();
  const result = JSON.parse(sourceMediaUri(JSON.stringify({ op, value }))) as
    | { success: true; value: string }
    | { success: false; type: string; error: string };
  if (!result.success) {
    throw new SourceMediaUriError(result.type, result.error);
  }
  return result.value;
}

/** Complete original decodeVideoSource, including Dart URI/query semantics. */
export function decodeVideoSource(iframeUrl: string): string {
  return runSourceMediaUri('decode', iframeUrl);
}

/** Uri.encodeFull used by both original legacy bridge handlers. */
export function encodeVideoSource(value: string): string {
  return runSourceMediaUri('encode', value);
}

/** Exact case-sensitive preconditions of the Source legacy bridge. */
export function isEligibleLegacyVideoSource(message: string): boolean {
  return !(
    !(message.includes('http') || message.startsWith('//')) ||
    message.includes('googleads') ||
    message.includes('googlesyndication.com') ||
    message.includes('prestrain.html') ||
    message.includes('prestrain%2Ehtml') ||
    message.includes('adtrafficquality')
  );
}

/** Exact changed-value acceptance of the Source bridge. */
export function legacyVideoSourceCandidate(message: string): string | null {
  if (!isEligibleLegacyVideoSource(message)) return null;
  const encoded = encodeVideoSource(message);
  const decoded = decodeVideoSource(encoded);
  return decoded !== encoded ? decoded : null;
}

/** 过滤常见广告域名请求 */
export function isAdUrl(url: string): boolean {
  const lower = url.toLowerCase();
  return (
    lower.includes('googleads') ||
    lower.includes('googlesyndication') ||
    lower.includes('adtrafficquality') ||
    lower.includes('doubleclick')
  );
}

export function isM3u8Url(url: string): boolean {
  const cleanUrl = url.split('#', 1)[0]?.split('?', 1)[0] ?? '';
  if (cleanUrl.toLowerCase().endsWith('.m3u8')) {
    return true;
  }
  try {
    const uri = new URL(url);
    return uri.pathname.toLowerCase().endsWith('.m3u8');
  } catch {
    return url.toLowerCase().includes('.m3u8');
  }
}

/** 将页面返回的绝对、协议相对或路径相对媒体地址统一为可播放 URL。 */
export function normalizeVideoUrl(
  rawUrl: string,
  pageUrl: string,
): string | null {
  const value = rawUrl.trim();
  if (!value || value.startsWith('blob:') || isAdUrl(value)) {
    return null;
  }

  try {
    const pageProtocol = /^https:/i.test(pageUrl) ? 'https:' : 'http:';
    const normalized = value.startsWith('//')
      ? `${pageProtocol}${value}`
      : value;
    const resolved = /^https?:\/\//i.test(normalized)
      ? new URL(normalized)
      : new URL(normalized, pageUrl);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
      return null;
    }
    return resolved.toString();
  } catch {
    return null;
  }
}
