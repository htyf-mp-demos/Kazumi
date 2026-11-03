import { decodeSourceHive, type SourceHiveValue } from '@/utils/source-hive';
import {
  sourceHistoryFromJson,
  sourceHistoryInt,
  type SourceHistory,
} from '@/utils/source-history-sync';
function fields(v: SourceHiveValue | undefined, type: number) {
  if (
    !v ||
    typeof v !== 'object' ||
    !('kind' in v) ||
    v.kind !== 'object' ||
    v.type !== type
  )
    throw Error('Invalid legacy history Hive adapter');
  return v.fields;
}
function string(v: SourceHiveValue | undefined) {
  if (typeof v !== 'string') throw Error('Invalid legacy history string');
  return v;
}
function numeric(v: SourceHiveValue | undefined): number | bigint {
  if (typeof v === 'bigint') return v;
  if (v && typeof v === 'object' && 'kind' in v && v.kind === 'double')
    return v.value;
  throw Error('Invalid legacy history number');
}
function integer(v: SourceHiveValue | undefined) {
  return sourceHistoryInt(numeric(v));
}
function list(v: SourceHiveValue | undefined): SourceHiveValue[] {
  if (Array.isArray(v)) return v;
  if (v instanceof Uint8Array) return Array.from(v, n => BigInt(n));
  if (
    v &&
    typeof v === 'object' &&
    'kind' in v &&
    v.kind === 'list' &&
    v.type >= 6 &&
    v.type <= 10
  )
    return v.values;
  throw Error('Invalid legacy history list');
}
function bangumi(v: SourceHiveValue | undefined) {
  const f = fields(v, 32),
    images = f.get(8);
  if (!(images instanceof Map)) throw Error('Invalid legacy history images');
  const imageEntries = [...images].map(([k, v]) => [string(k), string(v)]);
  return {
    id: integer(f.get(0)),
    type: integer(f.get(1)),
    name: string(f.get(2)),
    nameCn: string(f.get(3)),
    summary: string(f.get(4)),
    airDate: string(f.get(5)),
    airWeekday: integer(f.get(6)),
    rank: integer(f.get(7)),
    images: Object.fromEntries(imageEntries),
    tags:
      f.get(9) == null
        ? []
        : list(f.get(9)).map(value => {
            const t = fields(value, 36);
            return {
              name: string(t.get(0)),
              count: integer(t.get(1)),
              total_cont: integer(t.get(2)),
            };
          }),
    alias: f.get(10) == null ? [] : list(f.get(10)).map(string),
    ratingScore: f.get(11) == null ? 0 : Number(numeric(f.get(11))),
    votes: f.get(12) == null ? 0n : integer(f.get(12)),
    votesCount:
      f.get(13) == null
        ? []
        : list(f.get(13)).map(v => {
            if (typeof v !== 'bigint')
              throw Error('Invalid legacy history votes');
            return v;
          }),
    info: f.get(14) == null ? '' : string(f.get(14)),
  };
}
/** Complete generated History/Progress read contract for histories.tmp. All
 * frames and adapters must decode before the caller changes local history. */
export function decodeSourceHistoryHive(bytes: Uint8Array): SourceHistory[] {
  return decodeSourceHive(bytes).map(frame => {
    const f = fields(frame.value, 33),
      time = f.get(4),
      progresses = f.get(0);
    if (
      !(progresses instanceof Map) ||
      !time ||
      typeof time !== 'object' ||
      !('kind' in time) ||
      time.kind !== 'date'
    )
      throw Error('Invalid legacy history record');
    const values: Record<string, unknown> = {};
    for (const [key, value] of progresses) {
      if (typeof key !== 'bigint')
        throw Error('Invalid legacy history episode');
      const p = fields(value, 34);
      Object.defineProperty(values, String(key), {
        enumerable: true,
        configurable: true,
        writable: true,
        value: {
          episode: integer(p.get(0)),
          road: integer(p.get(1)),
          progressMs: integer(p.get(2)),
          updatedAtMs: p.get(3) == null ? 0n : integer(p.get(3)),
        },
      });
    }
    return sourceHistoryFromJson({
      bangumiItem: bangumi(f.get(3)),
      lastWatchEpisode: integer(f.get(1)),
      adapterName: string(f.get(2)),
      lastWatchTime: time.millis,
      lastSrc: string(f.get(5)),
      lastWatchEpisodeName: f.get(6) == null ? '' : string(f.get(6)),
      entryKind: f.get(7) == null ? 'online' : string(f.get(7)),
      episodePageUrl: f.get(8) == null ? '' : string(f.get(8)),
      progresses: values,
    });
  });
}
