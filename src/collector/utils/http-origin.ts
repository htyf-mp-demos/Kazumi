import URLParse from 'url-parse';
import * as ipaddr from 'ipaddr.js';

const tr46 = require('tr46') as { toASCII(value: string): string | null };

/** Strict HTTP origin comparison for RN, including IDNA and explicit ports. */
export function sourceHttpOrigin(input: string): string | undefined {
  const value = input.trim();
  if (/[\u0000-\u001f\u007f]/.test(value)) return undefined;
  const authority = /^https?:\/\/([^/?#\\]+)/i.exec(value)?.[1];
  if (!authority) return undefined;
  const hostPort = authority.slice(authority.lastIndexOf('@') + 1);
  const parts = hostPort.startsWith('[')
    ? /^\[[^\]]+\](?::(\d*))?$/.exec(hostPort)
    : /^[^:]+(?::(\d*))?$/.exec(hostPort);
  if (!parts) return undefined;
  const parsed = URLParse(value);
  if (!parsed.hostname || !['http:', 'https:'].includes(parsed.protocol))
    return undefined;
  let host: string;
  try {
    if (parsed.hostname.startsWith('[')) {
      const ipv6 = parsed.hostname.slice(1, -1);
      if (ipv6.includes('%')) return undefined;
      host = `[${ipaddr.IPv6.parse(ipv6).toNormalizedString()}]`;
    } else {
      const decoded = decodeURIComponent(parsed.hostname);
      const ascii = /[^\x00-\x7f]/.test(decoded)
        ? tr46.toASCII(decoded)
        : decoded;
      if (!ascii || /[\x00-\x20\x7f#/:<>?@[\\\]^|%]/.test(ascii))
        return undefined;
      const ipv4 = ascii.endsWith('.') ? ascii.slice(0, -1) : ascii;
      host = ipaddr.IPv4.isValid(ipv4)
        ? ipaddr.IPv4.parse(ipv4).toString()
        : ascii.toLowerCase();
    }
  } catch {
    return undefined;
  }
  const port = parts[1]
    ? Number(parts[1])
    : parsed.protocol === 'https:'
      ? 443
      : 80;
  if (!Number.isSafeInteger(port) || port < 0 || port > 65535) return undefined;
  return `${parsed.protocol}//${host}:${port}`;
}
