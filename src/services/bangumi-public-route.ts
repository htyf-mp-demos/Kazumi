/** Source BangumiClient signs these mirror-only protected public routes with
 * release-injected KAZUMI_APPID/KAZUMI_KEY. This target has no such credentials.
 * Use the same public official APIs for them; do not invent signatures or ask
 * users to log in. Ordinary mirror and custom-server requests keep their URL. */
export function publicBangumiRequestUrl(url: string, method = 'GET'): string {
  let uri: URL;
  try {
    uri = new URL(url);
  } catch {
    // Let the fetch loop handle malformed custom entries and try its next URL.
    return url;
  }
  if (uri.username || uri.password) return url;
  if (uri.origin !== 'https://api.kazumi.fyi') return url;
  const verb = method.toUpperCase();
  const search = verb === 'POST' && uri.pathname === '/v0/search/subjects';
  const comments =
    verb === 'GET' &&
    /^\/p1\/(subjects|episodes|characters)\/.*\/comments$/.test(uri.pathname);
  if (!search && !comments) return url;
  // React Native's URL exposes hostname as a getter only. Assignment can be
  // ignored, leaving the protected mirror URL unchanged and returning401.
  const origin = search ? 'https://api.bgm.tv' : 'https://next.bgm.tv';
  return origin + uri.pathname + uri.search + uri.hash;
}
