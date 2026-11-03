import { sourceListSort } from '@/utils/source-list-sort';
import { sourceTrim as imageSearchTrim } from '@/utils/source-string';
export { sourceTrim as imageSearchTrim } from '@/utils/source-string';

export type TraceTitle = {
  chinese: string | null;
  native: string | null;
  romaji: string | null;
  english: string | null;
};
export type TraceResult = {
  anilist: { title: TraceTitle | null } | null;
  filename: string | null;
  episode: number | bigint | (number | bigint)[] | null;
  from: number | null;
  at: number | null;
  to: number | null;
  duration: number | null;
  similarity: number | null;
  video: string | null;
  image: string | null;
};
/** Source title fallback order; only display strings are trimmed. */
export function traceTitle(result: TraceResult) {
  const title = result.anilist?.title;
  return (
    [
      title?.chinese,
      title?.native,
      title?.romaji,
      title?.english,
      result.filename,
    ]
      .map(value =>
        value === null || value === undefined ? '' : imageSearchTrim(value),
      )
      .find(Boolean) || '未知番剧'
  );
}
const maxInt = 9223372036854775807n;
function truncatedInt(value: number) {
  if (value >= Number(maxInt)) return maxInt;
  if (value <= -Number(maxInt) - 1) return -maxInt - 1n;
  return BigInt(Math.trunc(value));
}
/** Source finite episode labels, preserving list order and duplicates. */
export function traceEpisode(value: TraceResult['episode']) {
  const number = (n: number | bigint) =>
    typeof n === 'bigint'
      ? String(n)
      : n % 1 === 0
        ? String(truncatedInt(n))
        : String(n);
  if (typeof value === 'bigint') return `第 ${value} 集`;
  if (typeof value === 'number' && Number.isFinite(value))
    return `第 ${number(value)} 集`;
  if (Array.isArray(value)) {
    const numbers = value
      .filter(n => typeof n === 'bigint' || Number.isFinite(n))
      .map(number);
    if (numbers.length) return `第 ${numbers.join(' / ')} 集`;
  }
  return '集数未知';
}
export function traceSimilarity(result: TraceResult) {
  const value = result.similarity;
  return value === null || !Number.isFinite(value)
    ? '未知'
    : `${(Math.max(0, Math.min(1, value)) * 100).toFixed(1)}%`;
}
export function traceTimeRange(result: TraceResult) {
  const from = result.from ?? result.at,
    to = result.to;
  const time = (value: number) => {
    const seconds = truncatedInt(Math.floor(value));
    return `${String(seconds / 60n).padStart(2, '0')}:${String(seconds % 60n).padStart(2, '0')}`;
  };
  if (from === null || !Number.isFinite(from) || from < 0) return '时间未知';
  if (to === null || !Number.isFinite(to) || to < from) return time(from);
  return `${time(from)} – ${time(to)}`;
}
/** Dart double.compareTo: NaN sorts highest; negative zero precedes zero. */
function compare(a: number, b: number) {
  if (Number.isNaN(a)) return Number.isNaN(b) ? 0 : 1;
  if (Number.isNaN(b)) return -1;
  if (a === b)
    return a === 0
      ? (Object.is(a, -0) ? -1 : 0) - (Object.is(b, -0) ? -1 : 0)
      : 0;
  return a < b ? -1 : 1;
}
export function traceSortedResults(results: TraceResult[]) {
  const copy = [...results];
  sourceListSort(copy, (a, b) => compare(b.similarity ?? 0, a.similarity ?? 0));
  return copy;
}
/** Source accepts a nonempty HTTP(S) Uri host; transport can still reject an
 * unusual draft. Normal remote links retain their original trimmed text. */
export function traceHttpUrl(text: string): string | null {
  const value = imageSearchTrim(text);
  if (!/^https?:\/\//i.test(value)) return null;
  const authority = /^[a-z]+:\/\/([^/?#\\]*)/i.exec(value)?.[1] ?? '';
  const hostPort = authority.slice(authority.lastIndexOf('@') + 1);
  if (
    !hostPort ||
    (authority.includes('@') &&
      authority.slice(0, authority.lastIndexOf('@')).includes('@'))
  )
    return null;
  let port = '';
  if (hostPort.startsWith('[')) {
    const end = hostPort.indexOf(']');
    if (end < 0 || (end + 1 < hostPort.length && hostPort[end + 1] !== ':'))
      return null;
    const address = hostPort.slice(1, end).split('%')[0];
    if (address.startsWith('v')) {
      if (!/^v[\da-fA-F]+\.[A-Za-z0-9._~!$&'()*+,;=:-]+$/.test(address))
        return null;
    } else {
      try {
        new URL(`http://[${address}]/`);
      } catch {
        return null;
      }
    }
    port = hostPort.slice(end + 2);
  } else {
    const at = hostPort.lastIndexOf(':'),
      host = at < 0 ? hostPort : hostPort.slice(0, at);
    if (!host || /[\[\]:@]/.test(host)) return null;
    port = at < 0 ? '' : hostPort.slice(at + 1);
  }
  if (port && !imageSearchTrim(port)) return null;
  port = imageSearchTrim(port);
  if (port && !/^[+-]?(?:0[xX][\da-fA-F]+|\d+)$/.test(port)) return null;
  if (port) {
    try {
      // Uri host access need not force its lazy integer port getter, so a
      // digit-only port beyond int64 can still be an accepted UI draft.
      BigInt(port.replace(/^[+-]/, ''));
    } catch {
      return null;
    }
  }
  return value;
}

/** Source _buildContent expressions. Dimensions are logical points; scaled16
 * is the already-scaled Source16pt text size, not display pixel density. */
export function imageSearchLayout(
  width: number,
  height: number,
  windowWidth: number,
  windowHeight: number,
  scaled16: number,
  showResults: boolean,
) {
  const split =
    width >= 840 ||
    (width >= 600 && windowWidth > windowHeight && scaled16 / 16 < 1.5);
  const padding = width < 600 ? 16 : 24,
    short = height < 440;
  const inset = (width - Math.max(0, Math.min(1440, width))) / 2 + padding;
  const sourceWidth = showResults
    ? Math.max(264, Math.min(400, (width - padding * 2 - 24) * 0.36))
    : Math.max(0, Math.min(520, width - padding * 2));
  return {
    split,
    short,
    padding,
    inset,
    sourceWidth,
    pinAction: split && (showResults || short) && height >= 240,
    compactMaxWidth: showResults ? 640 : 520,
  };
}
