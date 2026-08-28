/**
 * 插件 HTTP 客户端，基于 fetch 封装 GET / POST form。
 *
 * 所有请求自动附加随机 UA、Accept-Language 等头（见 headers.ts）。
 */
import { buildPluginHttpHeaders } from './headers';

/** HTTP 文本响应 */
export type HttpTextResponse = {
  /** 响应体文本（通常为 HTML） */
  text: string;
  /** HTTP 状态码，非 2xx 时 getText/postFormText 会抛错 */
  status: number;
};

function isNativeNetworkFailure(error: unknown): boolean {
  return (
    error instanceof TypeError &&
    /network request failed|load failed|fetch failed/i.test(error.message)
  );
}

/**
 * URLSession 偶尔会拒绝由 JS 覆盖的传输相关请求头，并只向 RN 暴露一个
 * `TypeError: Network request failed`。首次请求保持浏览器指纹；仅在这种底层
 * 网络错误时，用系统 User-Agent 和精简请求头重试一次。
 */
async function fetchGetWithNativeFallback(
  url: string,
  headers: Record<string, string>,
): Promise<Response> {
  try {
    return await fetch(url, { method: 'GET', headers });
  } catch (error) {
    if (!isNativeNetworkFailure(error)) {
      throw error;
    }
    const fallbackHeaders: Record<string, string> = { Accept: 'text/html,*/*;q=0.8' };
    for (const [name, value] of Object.entries(headers)) {
      const lower = name.toLowerCase();
      if (lower === 'referer' || lower === 'cookie') {
        fallbackHeaders[name] = value;
      }
    }
    try {
      return await fetch(url, { method: 'GET', headers: fallbackHeaders });
    } catch (fallbackError) {
      throw new TypeError(
        `Network request failed for ${url} (retry: ${String(fallbackError)})`,
      );
    }
  }
}

export class HttpClient {
  async getText(
    url: string,
    headers: Record<string, string> = {},
  ): Promise<HttpTextResponse> {
    const response = await fetchGetWithNativeFallback(
      url,
      buildPluginHttpHeaders({ extra: headers }),
    );
    const text = await response.text();
    if (response.status < 200 || response.status >= 300) {
      throw new Error(`HTTP ${response.status} for ${url}`);
    }
    return { text, status: response.status };
  }

  async postFormText(
    url: string,
    data: Record<string, string>,
    headers: Record<string, string> = {},
  ): Promise<HttpTextResponse> {
    const body = new URLSearchParams(data).toString();
    const response = await fetch(url, {
      method: 'POST',
      headers: buildPluginHttpHeaders({
        extra: {
          'Content-Type': 'application/x-www-form-urlencoded',
          ...headers,
        },
      }),
      body,
    });
    const text = await response.text();
    if (response.status < 200 || response.status >= 300) {
      throw new Error(`HTTP ${response.status} for ${url}`);
    }
    return { text, status: response.status };
  }
}

export const defaultHttpClient = new HttpClient();
