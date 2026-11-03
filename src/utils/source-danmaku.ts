import { sourceTrim } from './source-string';
import { sourceListSort } from './source-list-sort';
import { sourcePluginNameKey as sourceLowercase } from '@/content/source-plugin-lowercase';
import {
  SourceRuleNumber,
  SourceRuleFormatError,
  sourceRuleInt,
  sourceRuleDoubleText,
  decodeSourceRuleJson,
  encodeSourceRuleJson,
} from '@/collector/parse/source-rule-values';

/** JSON integers retain int64 identity through UI keys and request paths. */
export type DanmakuInteger = number | string;
export type DanmakuEntry = {
  time: number;
  type: DanmakuInteger;
  color: string;
  text: string;
  source: string;
};
const minimum = -0x8000000000000000n,
  maximum = 0x7fffffffffffffffn;
export function sourceDanmakuInteger(n: bigint): DanmakuInteger {
  return Number.isSafeInteger(Number(n)) ? Number(n) : String(n);
}
export function readDanmakuInteger(value: unknown): DanmakuInteger {
  const n =
    value instanceof SourceRuleNumber
      ? value.integer
      : typeof value === 'number' && Number.isInteger(value)
        ? BigInt(value)
        : null;
  if (n === null || n < minimum || n > maximum)
    throw new TypeError('Invalid danmaku integer');
  return sourceDanmakuInteger(n);
}
export function danmakuRecord(value: unknown): Record<string, unknown> {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    value instanceof SourceRuleNumber
  )
    throw new TypeError('Invalid danmaku response object');
  return value as Record<string, unknown>;
}
export function danmakuString(value: unknown): string {
  if (typeof value !== 'string') throw new TypeError('Invalid danmaku string');
  return value;
}
function parseDouble(raw: string) {
  const value = sourceTrim(raw);
  if (
    !/^[+-]?(?:NaN|Infinity|(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?)$/.test(
      value,
    )
  )
    throw new SourceRuleFormatError('Invalid double', raw);
  return Number(value);
}
export function parseSourceDanmakuEntry(value: unknown): DanmakuEntry {
  const json = danmakuRecord(value),
    text = danmakuString(json.m),
    parts = danmakuString(json.p).split(',');
  const time = parseDouble(parts[0]);
  if (parts.length < 3) throw new RangeError('Invalid danmaku p field');
  const type = sourceDanmakuInteger(sourceRuleInt(parts[1])),
    rgb = sourceRuleInt(parts[2]) & 0xffffffn;
  if (parts.length < 4) throw new RangeError('Invalid danmaku p source');
  return {
    time,
    type,
    color: '#' + rgb.toString(16).padStart(6, '0'),
    text,
    source: parts[3],
  };
}
export function parseSourceDanmaku(raw: unknown): DanmakuEntry[] {
  const json = danmakuRecord(raw);
  if (!Array.isArray(json.comments))
    throw new TypeError('Invalid danmaku comments');
  return json.comments.map(parseSourceDanmakuEntry);
}
export function serializeSourceDanmaku(entry: DanmakuEntry) {
  const bytes = [1, 3, 5].map(i => parseInt(entry.color.slice(i, i + 2), 16));
  // Source toJson truncates normalized Color channels, rather than rounding.
  const [r, g, b] = bytes.map(n => Math.trunc((n / 255) * 255));
  return {
    m: entry.text,
    p: `${sourceRuleDoubleText(entry.time)},${entry.type},${(r << 16) | (g << 8) | b},${entry.source}`,
  };
}
export function sourceDanmakuSecond(time: number): string {
  if (!Number.isFinite(time)) {
    const error = new Error('Infinity or NaN toInt');
    error.name = 'UnsupportedError';
    error.toString = () => 'Unsupported operation: Infinity or NaN toInt';
    throw error;
  }
  const value = BigInt(Math.trunc(time));
  return String(value < minimum ? minimum : value > maximum ? maximum : value);
}
export function sourceDanmakuCanvasType(type: DanmakuInteger): 1 | 4 | 5 {
  return type === 4 ? 4 : type === 5 ? 5 : 1;
}
/** Source EpisodeRef.online extracts the first positive title number. Offline
 * callers pass the original downloaded number and do not parse its title. */
export function sourceDanmakuEpisodeNumber(
  title: string,
  listIndex: number,
  offline?: DanmakuInteger,
): DanmakuInteger {
  if (offline !== undefined) return sourceDanmakuInteger(BigInt(offline));
  const digits = /第?([0-9]+)[话集]?/.exec(title)?.[1];
  if (digits) {
    try {
      const n = sourceRuleInt(digits);
      if (n > 0) return sourceDanmakuInteger(n);
    } catch {
      /* Source int.tryParse falls back to listIndex. */
    }
  }
  return listIndex;
}
function compareDouble(a: number, b: number) {
  if (Number.isNaN(a)) return Number.isNaN(b) ? 0 : 1;
  if (Number.isNaN(b)) return -1;
  if (a === b)
    return a === 0
      ? (Object.is(a, -0) ? -1 : 0) - (Object.is(b, -0) ? -1 : 0)
      : 0;
  return a < b ? -1 : 1;
}
export function mergeDuplicateDanmaku(
  entries: DanmakuEntry[],
  timeWindowSeconds = 5,
): DanmakuEntry[] {
  const groups = new Map<string, DanmakuEntry[]>();
  for (const entry of entries) {
    const normalized = sourceLowercase(sourceTrim(entry.text))
      .replace(/[\u3000\uff01-\uff5e]/g, c =>
        c === '\u3000' ? ' ' : String.fromCharCode(c.charCodeAt(0) - 0xfee0),
      )
      .replace(/\s+/g, '')
      .replace(
        /[^\w\u4e00-\u9fff\u3040-\u309f\u30a0-\u30ff\u31f0-\u31ff\uff65-\uff9f]/gu,
        '',
      )
      .replace(/(.)\1{2,}/g, '$1$1$1');
    const group = groups.get(normalized) ?? [];
    group.push(entry);
    groups.set(normalized, group);
  }
  const result: DanmakuEntry[] = [];
  const append = (group: DanmakuEntry[]) => {
    if (group.length)
      result.push(
        group.length === 1
          ? group[0]
          : {
              ...group[0],
              text: `${group[0].text} x${group.length}`,
              type: 5,
              color: '#ffffff',
            },
      );
  };
  for (const group of groups.values()) {
    if (timeWindowSeconds <= 0) {
      append(group);
      continue;
    }
    sourceListSort(group, (a, b) => compareDouble(a.time, b.time));
    let current: DanmakuEntry[] = [];
    for (const entry of group) {
      if (
        current.length &&
        !(entry.time - current[current.length - 1].time <= timeWindowSeconds)
      ) {
        append(current);
        current = [];
      }
      current.push(entry);
    }
    append(current);
  }
  return result;
}
export function encodeDanmakuCache(
  entries: DanmakuEntry[],
  bangumiId: DanmakuInteger = 0,
) {
  return encodeSourceRuleJson({
    danDanBangumiID: BigInt(bangumiId),
    danmakus: entries.map(serializeSourceDanmaku),
  });
}
/** Source legacy raw arrays and wrapper first. A normalized array produced by
 * earlier target builds is an explicit migration compatibility boundary. */
export function readDanmakuCache(text: string): {
  entries: DanmakuEntry[];
  bangumiId: DanmakuInteger;
  legacyTarget?: true;
} | null {
  try {
    const value = decodeSourceRuleJson(text);
    if (Array.isArray(value)) {
      if (
        value.length &&
        value.every(v => {
          if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
          const e = v as Record<string, unknown>;
          const time =
            e.time instanceof SourceRuleNumber ? e.time.value : e.time;
          return (
            typeof time === 'number' &&
            Number.isFinite(time) &&
            typeof e.type === 'number' &&
            Number.isInteger(e.type) &&
            typeof e.text === 'string' &&
            typeof e.source === 'string' &&
            typeof e.color === 'string' &&
            /^#[\da-fA-F]{6}$/.test(e.color) &&
            !('m' in e) &&
            !('p' in e)
          );
        })
      )
        return {
          entries: value.map(v => {
            const e = v as Record<string, unknown>;
            return {
              time: (e.time instanceof SourceRuleNumber
                ? e.time.value
                : e.time) as number,
              type: e.type as number,
              color: e.color as string,
              text: e.text as string,
              source: e.source as string,
            };
          }),
          bangumiId: 0,
          legacyTarget: true,
        };
      return { entries: value.map(parseSourceDanmakuEntry), bangumiId: 0 };
    }
    const wrapper = danmakuRecord(value),
      bangumiId = readDanmakuInteger(wrapper.danDanBangumiID ?? 0),
      raw = wrapper.danmakus ?? [];
    if (!Array.isArray(raw)) throw new TypeError('Invalid cache danmakus');
    return { entries: raw.map(parseSourceDanmakuEntry), bangumiId };
  } catch {
    return null;
  }
}
