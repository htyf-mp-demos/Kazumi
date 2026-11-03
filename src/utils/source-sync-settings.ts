import { traceHttpUrl } from '@/utils/source-image-search';
import { sourceTrim } from '@/utils/source-string';

/** Same Uri.tryParse/HTTP(S)/nonempty-host acceptance as Source image links.
 * Keep the trimmed draft; do not canonicalize stored credentials/URL. */
export const sourceWebdavUrl = traceHttpUrl;
export function sourceWebdavHost(value: string): string {
  const accepted = sourceWebdavUrl(value);
  if (!accepted) return '';
  const authority = /^[a-z]+:\/\/([^/?#\\]*)/i.exec(accepted)?.[1] ?? '';
  const hostPort = authority.slice(authority.lastIndexOf('@') + 1);
  const raw = hostPort.startsWith('[')
    ? hostPort.startsWith('[v')
      ? hostPort.slice(0, hostPort.indexOf(']') + 1)
      : hostPort.slice(1, hostPort.indexOf(']'))
    : hostPort.split(':')[0];
  // Uri.host keeps normalized reserved/UTF8 escapes; only unreserved ASCII
  // escapes are decoded. WHATWG URL/decodeURIComponent use different rules.
  let host = '';
  for (let i = 0; i < raw.length; ) {
    if (raw[i] === '%' && /^[\da-fA-F]{2}$/.test(raw.slice(i + 1, i + 3))) {
      const byte = raw.slice(i + 1, i + 3),
        char = String.fromCharCode(parseInt(byte, 16));
      host += /^[\w.~\-]$/.test(char)
        ? char.toLowerCase()
        : '%' + byte.toUpperCase();
      i += 3;
    } else {
      const char = String.fromCodePoint(raw.codePointAt(i)!);
      host += /^[\w.~!$&'()*+,;=:\[\]\-]$/.test(char)
        ? char.toLowerCase()
        : encodeURIComponent(char);
      i += char.length;
    }
  }
  return host;
}
export type SyncStatus =
  | 'unconnected'
  | 'unconfigured'
  | 'connecting'
  | 'connectionError'
  | 'enabled'
  | 'disabled'
  | 'contentRequired';
export function webdavSettingsStatus(
  url: string,
  enabled: boolean,
  content: boolean,
): SyncStatus {
  return !sourceTrim(url)
    ? 'unconfigured'
    : !enabled
      ? 'disabled'
      : content
        ? 'enabled'
        : 'contentRequired';
}
