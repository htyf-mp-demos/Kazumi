import { getRandomUserAgent } from './headers';
import { requestSourceSiteText } from './source-site-request';

// DioFactory.rulesRepoDio chooses its UA once per lazily created client. It
// does not add the plugin-site language/referer headers or a JSON Accept value.
let userAgent: string | undefined;
/** RulesRepoClient.getText's plain UTF8/status/cancel boundary. Mirror routing
 * is chosen by its caller. ECH, proxy and native phase equivalence remain open;
 * the public transport's 24s pre-header adaptation is not Dio's TCP timer. */
export async function requestSourceRulesRepoText(
  url: string,
  signal?: AbortSignal,
): Promise<string> {
  userAgent ??= getRandomUserAgent();
  return (
    await requestSourceSiteText(
      url,
      { method: 'GET', headers: { 'user-agent': userAgent } },
      signal,
    )
  ).text;
}

/** Script assets resolve relative to the final URL after any import redirect. */
export async function requestSourceRulesRepoResource(url:string, signal?:AbortSignal):Promise<{text:string;url:string}> {
  userAgent ??= getRandomUserAgent();
  const result = await requestSourceSiteText(url,
    { method:'GET', headers:{ 'user-agent':userAgent }, includeResponseUrl:true }, signal);
  return { text:result.text, url:result.url || url };
}
