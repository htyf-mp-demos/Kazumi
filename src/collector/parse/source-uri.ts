import createSourceUri from './source-uri-runtime';
import { sourceRuleInt, SourceRuleFormatError } from './source-rule-values';

type Operation =
  | 'dio'
  | 'episode'
  | 'replaceQuery'
  | 'host'
  | 'http'
  | 'canParse'
  | 'requestHost'
  | 'queryEntries'
  | 'scheme'
  | 'postUrl';
let runtime: ((input: string) => string) | undefined;

/** Original Dart URI diagnostic at the JS boundary; native Error identity is
 * adapted, while category/toString and the operation's success remain intact. */
class SourceUriError extends Error {
  constructor(type: string, diagnostic: string) {
    super(diagnostic);
    this.name = type;
  }
  toString() {
    return this.message;
  }
}

/** Dart2JS uses doubles for int; the native Source VM uses signed int64. URI
 * port parsing calls the already Source-verified VM integer parser. BigInts
 * remain private numeric ports; public results are strings, booleans or pairs.
 * No regex port substitution, host polyfill or prototype mutation is used. */
function parseInteger(source: string) {
  try {
    const exact = sourceRuleInt(source);
    return {
      success: true as const,
      value:
        exact >= -9007199254740991n && exact <= 9007199254740991n
          ? Number(exact)
          : exact,
    };
  } catch (error) {
    if (!(error instanceof SourceRuleFormatError)) throw error;
    return {
      success: false as const,
      message: error.message,
      source: error.source ?? null,
      offset: error.offset ?? null,
    };
  }
}
function run<T>(op: Operation, args: Record<string, unknown>): T {
  runtime ??= createSourceUri(parseInteger);
  const result = JSON.parse(runtime(JSON.stringify({ op, ...args }))) as
    | { success: true; value: T }
    | { success: false; type: string; error: string };
  if (!result.success) throw new SourceUriError(result.type, result.error);
  return result.value;
}

/** Complete pinned Dio RequestOptions.uri getter with its query encoding
 * supplied by sourceDioEncodeMap. Preserves Dart parse/normalizePath/errors. */
export const sourceRequestUri = (value: string, encodedQuery: string) =>
  run<string>('dio', { value, query: encodedQuery });
/** Complete unchanged Source normalizeEpisodeUrl, including trim, relative
 * resolution, same-host/port scheme rules, empty fields and trailing slashes. */
export const sourceEpisodeUri = (base: string, value: string) =>
  run<string>('episode', { base, value });
/** Uri.replace(queryParameters) overlays rendered strings after the original
 * last-value query map. Pair arrays preserve Dart's first-key insertion order. */
export const sourceReplaceUriQuery = (
  value: string,
  entries: [string, string][],
) => run<string>('replaceQuery', { value, entries });
/** Uri.queryParameters as insertion-ordered, last-value string pairs. */
export const sourceUriQueryEntries = (value: string) =>
  run<[string, string][]>('queryEntries', { value });
/** Uri.parse(value).host, including relative URI empty hosts and IPv6 spelling. */
export const sourceUriHost = (value: string) => run<string>('host', { value });
/** Uri.tryParse only; does not add a host, scheme or HTTP restriction. */
export const sourceUriCanParse = (value: string) =>
  run<boolean>('canParse', { value });
/** Source request validation: successful Uri.tryParse, hasScheme and host. */
export const sourceUriHasRequestHost = (value: string) =>
  run<boolean>('requestHost', { value });
/** Parsed lowercase scheme; a relative URI returns an empty string. */
export const sourceUriScheme = (value: string) =>
  run<string>('scheme', { value });
/** Source POST preparation calls replace(query:null), which retains the query.
 * It still normalizes URI components before Dio sees the resulting string. */
export const sourceUriPostUrl = (value: string) =>
  run<string>('postUrl', { value });
