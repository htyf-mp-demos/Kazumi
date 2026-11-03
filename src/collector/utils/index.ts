import URLParse from 'url-parse';
import Clipboard from '@react-native-clipboard/clipboard';
import { Platform } from 'react-native';
import { HttpCancellationError } from '../http/source-site-errors';
import {
  buildPrefixMirrorTransforms,
  getGitHubMirrorPrefixMirrors,
} from './githubMirrorConfig';

/** GitHub 资源 host：raw 直链与 blob 页域名 */
const GITHUB_HOST_REGEX = /^(?:raw\.githubusercontent\.com|github\.com)$/i;

/** Build the configured GitHub mirror candidates plus the original URL. */
export function githubMirrorCandidates(url: string): string[] {
  if (!url || !GITHUB_HOST_REGEX.test(URLParse(url, true).host)) return [url];
  return [
    ...new Set([
      ...buildPrefixMirrorTransforms(getGitHubMirrorPrefixMirrors().prefixes).map(
        transform => transform(url),
      ),
      url,
    ]),
  ];
}

/**
 * 并发测速，返回最快可访问的 URL
 */
async function electFastest(
  urls: string[],
  signal?: AbortSignal,
): Promise<string | null> {
  const controller = new AbortController();
  return new Promise((resolve, reject) => {
    let finished = false,
      remaining = urls.length;
    const finish = (selected: string | null, cancelled = false) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      controller.abort();
      if (cancelled)
        reject(
          new HttpCancellationError(
            urls[urls.length - 1] ?? '',
            signal?.reason,
          ),
        );
      else resolve(selected);
    };
    const abort = () => finish(null, true);
    const timer = setTimeout(() => finish(null), 5000);
    signal?.addEventListener('abort', abort, { once: true });
    if (signal?.aborted) {
      abort();
      return;
    }
    if (!remaining) {
      finish(null);
      return;
    }
    for (const url of urls) {
      Promise.resolve()
        .then(() =>
          finished
            ? undefined
            : fetch(url, { method: 'HEAD', signal: controller.signal }),
        )
        .then(response => {
          if (response?.ok) finish(url);
        })
        .catch(() => undefined)
        .finally(() => {
          if (--remaining === 0) finish(null);
        });
    }
  });
}

export const getFastestURL = async (
  url: string,
  signal?: AbortSignal,
): Promise<string> => {
  if (signal?.aborted) throw new HttpCancellationError(url, signal.reason);
  if (!url) return url;

  const candidates = githubMirrorCandidates(url);
  if (candidates.length === 1 && candidates[0] === url) return url;

  try {
    const fastest = await electFastest(candidates, signal);
    return fastest || url;
  } catch (e) {
    if (e instanceof HttpCancellationError) throw e;
    console.warn('获取最快URL失败，回退原始:', e);
    return url;
  }
};

/** 将文本写入系统剪贴板，web 与 native 均可用 */
export async function copyToClipboard(text: string): Promise<boolean> {
  const value = text.trim();
  if (!value) {
    return false;
  }

  try {
    if (Platform.OS === 'web') {
      await navigator.clipboard.writeText(value);
      return true;
    }
    Clipboard.setString(value);
    return true;
  } catch {
    return false;
  }
}
