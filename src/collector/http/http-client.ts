import { buildPluginHttpHeaders } from './headers';
import { sourceDioRequestUrl, sourceDioRequestBody } from './source-dio-wire';
import {
  requestSourceSiteText,
  type HttpTextResponse,
} from './source-site-request';
export {
  HttpResponseError,
  type HttpTextResponse,
} from './source-site-request';

/** XPath site requests share Source PluginSiteClient defaults, Dio form
 * encoding and the API text transport. Playback-only headers are not defaults. */
export class HttpClient {
  async getText(
    url: string,
    headers: Record<string, string> = {},
    signal?: AbortSignal,
  ): Promise<HttpTextResponse> {
    return requestSourceSiteText(
      sourceDioRequestUrl(url, {}),
      {
        method: 'GET',
        headers: buildPluginHttpHeaders({
          extra: { Connection: 'keep-alive', ...headers },
        }),
      },
      signal,
    );
  }
  async postFormText(
    url: string,
    data: Record<string, string>,
    headers: Record<string, string> = {},
    signal?: AbortSignal,
  ): Promise<HttpTextResponse> {
    const preparedHeaders = buildPluginHttpHeaders({
      extra: {
        Connection: 'keep-alive',
        'Content-Type': 'application/x-www-form-urlencoded',
        ...headers,
      },
    });
    const contentType =
      Object.entries(preparedHeaders).find(
        ([k]) => k.toLowerCase() === 'content-type',
      )?.[1] ?? '';
    return requestSourceSiteText(
      sourceDioRequestUrl(url, {}),
      {
        method: 'POST',
        headers: preparedHeaders,
        body: sourceDioRequestBody(data, contentType),
      },
      signal,
    );
  }
}
export const defaultHttpClient = new HttpClient();
