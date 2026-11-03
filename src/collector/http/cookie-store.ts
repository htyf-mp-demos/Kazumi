import { sourceUriHost } from '../parse/source-uri';
import { sourceTrim } from '@/utils/source-string';

/** Exact Dart URI host. Invalid URIs do not save cookies; relative URIs retain
 * their empty host. Browser cookie acquisition/profile isolation remains N10. */
function cookieHost(url: string): string | undefined {
  try {
    return sourceUriHost(url);
  } catch {
    return undefined;
  }
}

/** Dart Cookie(name,value) validation, after Source's substring/trim. Quoted
 * values retain their quotes. A malformed pair leaves an earlier value intact. */
function validCookie(name: string, value: string) {
  if (!name || /[\x00-\x20\x7f-\uffff()<>@,;:\\"/\[\]?={}]/.test(name))
    return false;
  const inner =
    value.length >= 2 && value.startsWith('"') && value.endsWith('"')
      ? value.slice(1, -1)
      : value;
  return !/[^\x21-\x7e]|[",;\\]/.test(inner);
}

/** Source PluginCookieManager uses one in-memory CookieJar per rule and one UA
 * per rule. Its parser sets domain=URI.host and path=/ on every valid pair;
 * cookie_jar4.0.9 therefore shares them with child domains across schemes/ports.
 * No expiry/secure/HttpOnly attribute parsing occurs in this string boundary.
 * Native cookie acquisition/profile isolation remains N10, separate from this
 * Source-compatible storage policy. Old persisted migration keys are ignored. */
export class CookieStore {
  private readonly userAgents = new Map<string, string>();
  private readonly jars = new Map<string, Map<string, Map<string, string>>>();

  hasCookies(pluginName: string): boolean {
    return [...(this.jars.get(pluginName)?.values() ?? [])].some(
      values => values.size > 0,
    );
  }

  clear(pluginName: string): void {
    this.jars.delete(pluginName);
    this.userAgents.delete(pluginName);
  }

  saveFromDocumentCookie(
    pluginName: string,
    pageUrl: string,
    cookieString: string,
    userAgent?: string,
  ): void {
    // Source saves UA before checking the cookie string or parsing the URI.
    const agent = userAgent == null ? '' : sourceTrim(userAgent);
    if (agent) this.userAgents.set(pluginName, agent);
    if (!sourceTrim(cookieString)) return;
    const host = cookieHost(pageUrl);
    if (host === undefined) return;
    const domain = host.startsWith('.') ? host.slice(1) : host;
    const jar = this.jars.get(pluginName) ?? new Map();
    const values = jar.get(domain) ?? new Map<string, string>();
    for (const part of cookieString.split(';')) {
      const piece = sourceTrim(part),
        index = piece.indexOf('=');
      if (index <= 0) continue;
      const name = sourceTrim(piece.slice(0, index)),
        value = sourceTrim(piece.slice(index + 1));
      if (validCookie(name, value)) values.set(name, value);
    }
    if (!values.size) return;
    jar.set(domain, values);
    this.jars.set(pluginName, jar);
  }

  /** UA belongs to the rule, including a later verification on another host.
   * Request callers apply it only when a matching cookie header is nonempty. */
  getUserAgent(pluginName: string, _url?: string): string | undefined {
    return this.userAgents.get(pluginName);
  }

  getCookieHeader(pluginName: string, url: string): string {
    const jar = this.jars.get(pluginName),
      host = cookieHost(url);
    if (!jar || host === undefined) return '';
    const pairs: string[] = [];
    // Source's domain/path/name maps preserve insertion order, including two
    // same-named cookies from a parent and a more specific child domain.
    for (const [domain, values] of jar)
      if (host === domain || host.endsWith(`.${domain}`))
        for (const [name, value] of values) pairs.push(`${name}=${value}`);
    return pairs.join('; ');
  }
}

export const globalCookieStore = new CookieStore();
