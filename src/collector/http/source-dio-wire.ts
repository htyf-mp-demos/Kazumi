import { sourceRequestUri, sourceReplaceUriQuery } from '../parse/source-uri';
import {
  encodeSourceRuleJson,
  isSourceRuleMap,
  sourceRuleValueText,
} from '../parse/source-rule-values';
import { sourceTrim } from '@/utils/source-string';
/** Dart Uri.encodeComponent replaces unpaired UTF-16 surrogates before UTF-8 encoding. */
export const sourceComponent = (text: string) => {
  // Dart's UTF8 encoder replaces an unpaired UTF16 surrogate with U+FFFD.
  // encodeURIComponent throws instead, including for clipboard input.
  let utf16 = '';
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = text.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) utf16 += text[i] + text[++i];
      else utf16 += '\ufffd';
    } else utf16 += code >= 0xdc00 && code <= 0xdfff ? '\ufffd' : text[i];
  }
  return encodeURIComponent(utf16);
};
/** Dart Uri.encodeQueryComponent: UTF8 form escaping, including !'()* and
 * space→plus. URL templates use encodeComponent separately. */
export const sourceQueryComponent = (text: string) => {
  return sourceComponent(text)
    .replace(/[!'()*]/g, c => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)
    .replace(/%20/g, '+');
};
/** Dio5.11 encodeMap with its default ListFormat.multi. Nested collections
 * retain indexed brackets; scalar list entries repeat the same key. Query
 * brackets stay literal, form brackets are escaped, and null emits only a key.
 * Derived from Dio (MIT), see docs/licenses/dio.txt. */
export function sourceDioEncodeMap(
  data: Record<string, unknown>,
  query = false,
): string {
  const parts: string[] = [];
  let first = true;
  const left = query ? '[' : '%5B',
    right = query ? ']' : '%5D';
  const maybeEncode = (value: unknown) =>
    query && typeof value === 'string' ? sourceQueryComponent(value) : value;
  const visit = (value: unknown, path: string) => {
    if (Array.isArray(value))
      value.forEach((item, i) =>
        visit(
          maybeEncode(item),
          `${path}${Array.isArray(item) || isSourceRuleMap(item) ? `${left}${i}${right}` : ''}`,
        ),
      );
    else if (isSourceRuleMap(value))
      for (const [k, v] of Object.entries(value))
        visit(
          maybeEncode(v),
          path === ''
            ? sourceQueryComponent(k)
            : `${path}${left}${sourceQueryComponent(k)}${right}`,
        );
    else {
      const rendered =
        value == null
          ? path
          : `${path}=${query ? sourceRuleValueText(value) : sourceQueryComponent(sourceRuleValueText(value))}`;
      const valid = sourceTrim(rendered) !== '';
      if (!first && valid) parts.push('&');
      first = false;
      if (valid) parts.push(rendered);
    }
  };
  visit(data, '');
  return parts.join('');
}
/** Dio RequestOptions.uri appends the rendered query to the original URL,
 * preserving existing/repeated query fields and the Source fragment behavior.
 * Host networking still owns transport/TLS/redirect behavior. */
export function sourceDioRequestUrl(
  url: string,
  query: Record<string, unknown>,
): string {
  return sourceRequestUri(url, sourceDioEncodeMap(query, true));
}
/** Dio Transformer JSON MIME selection. Valid common media types/parameters;
 * malformed parameter declarations are not treated as JSON by the Source. */
export function sourceDioJsonMime(contentType: string): boolean {
  const token = "[!#$%&'*+.^_`|~0-9A-Za-z-]+";
  const match = new RegExp(
    `^\\s*(${token})/(${token})\\s*((?:;[\\s\\S]*)?)$`,
  ).exec(contentType);
  if (!match) return false;
  const params = match[3];
  if (
    params &&
    !new RegExp(
      `^(?:;\\s*${token}\\s*=\\s*(?:${token}|"(?:[^"\\\\]|\\\\.)*")\\s*)*$`,
    ).test(params)
  )
    return false;
  const type = match[1].toLowerCase(),
    sub = match[2].toLowerCase();
  return (
    ((type === 'application' || type === 'text') && sub === 'json') ||
    sub.endsWith('+json')
  );
}
/** Source transformRequest respects an explicit Content-Type over bodyType.
 * String payloads remain raw even for JSON; Maps under other MIME types use
 * Dio form encoding, other values use Dart toString. */
export function sourceDioRequestBody(
  data: unknown,
  contentType: string,
): string | undefined {
  if (data == null) return undefined;
  if (typeof data === 'string') return data;
  if (sourceDioJsonMime(contentType)) return encodeSourceRuleJson(data);
  return isSourceRuleMap(data)
    ? sourceDioEncodeMap(data)
    : sourceRuleValueText(data);
}

/** Source Uri.replace(queryParameters): collapse original repeated keys to the
 * last value, keep first key order, then overlay Dart-toString rendered values.
 * Empty strings encode as a bare key, and whitespace is retained. */
export function sourceUriReplaceQuery(
  uri: string,
  query: Record<string, unknown>,
): string {
  return sourceReplaceUriQuery(
    uri,
    Object.entries(query).map(([key, value]) => [
      key,
      sourceRuleValueText(value),
    ]),
  );
}
