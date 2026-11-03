import URLParse from 'url-parse';
import * as ipaddr from 'ipaddr.js';
import { sourceHttpOrigin } from '../utils/http-origin';
import { createScriptHttpHost } from './script-http-host';
import type { ScriptRedirectClient } from './script-redirect-transport';

/** Reject explicit local/private destinations, including alternate IP spellings.
 * This check cannot determine a domain's DNS answer or prevent DNS rebinding. */
export function isPublicScriptUrl(url: string): boolean {
  const authority = /^https?:\/\/([^/?#\\]+)/i.exec(url)?.[1];
  if (!authority || authority.includes('@')) return false;
  const origin = sourceHttpOrigin(url);
  if (!origin) return false;
  const parsed = URLParse(origin);
  let host = parsed.hostname.toLowerCase();
  if (host.startsWith('[') && host.endsWith(']')) host = host.slice(1, -1);
  if (ipaddr.IPv4.isValid(host)) return ipaddr.IPv4.parse(host).range() === 'unicast';
  if (ipaddr.IPv6.isValid(host)) {
    const address = ipaddr.IPv6.parse(host);
    return address.isIPv4MappedAddress()
      ? address.toIPv4Address().range() === 'unicast'
      : address.range() === 'unicast';
  }
  host = host.replace(/\.$/, '');
  if (!host || host.length > 253 || /(?:^|\.)(?:localhost|local|localdomain|internal)$/.test(host) ||
      /(?:^|\.)home\.arpa$/.test(host)) return false;
  const labels = host.split('.');
  return labels.length > 1 && !/^\d+$/.test(labels[labels.length - 1]) &&
    labels.every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label));
}

/** Each redirect is checked before sending and native cookie sharing is
 * disabled by the per-hop client. No XHR fallback weakens those guarantees. */
export function createScriptNetworkHost(client: ScriptRedirectClient) {
  return createScriptHttpHost({ redirectClient:client, authorize:isPublicScriptUrl, maxBytes:3_000_000 });
}

/** Resolve the optional host native module only when a script starts. */
export function createDefaultScriptNetworkHost() {
  try {
    const { createScriptNitroClient } = require('./script-nitro-client') as typeof import('./script-nitro-client');
    return createScriptNetworkHost(createScriptNitroClient());
  } catch {
    throw new Error('当前环境不支持逐跳网络请求');
  }
}
