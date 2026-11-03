import { sourceListSort } from '@/utils/source-list-sort';
import type {
  BangumiItem,
  CollectedBangumi,
  CollectTypeValue,
} from '@/types/bangumi';
import {
  decodeSourceHive,
  encodeSourceHive,
  type SourceHiveValue,
} from '@/utils/source-hive';
export type SourceCollectChange = {
  id: number;
  bangumiID: number;
  action: number;
  type: number;
  timestamp: number;
};
type ObjectValue = Extract<SourceHiveValue, { kind: 'object' }>;
function object(value: SourceHiveValue | undefined, type: number): ObjectValue {
  if (
    !value ||
    typeof value !== 'object' ||
    !('kind' in value) ||
    value.kind !== 'object' ||
    value.type !== type
  )
    throw Error('Invalid collectible Hive adapter');
  return value;
}
function string(value: SourceHiveValue | undefined): string {
  if (typeof value !== 'string') throw Error('Invalid collectible string');
  return value;
}
function num(value: SourceHiveValue | undefined): number {
  if (typeof value === 'bigint') return Number(value);
  if (
    value &&
    typeof value === 'object' &&
    'kind' in value &&
    value.kind === 'double'
  )
    return value.value;
  throw Error('Invalid collectible number');
}
function int(value: SourceHiveValue | undefined): number {
  const n = num(value);
  if (!Number.isFinite(n)) throw Error('Invalid collectible integer');
  return Math.max(
    -9223372036854775808,
    Math.min(9223372036854775807, Math.trunc(n)),
  );
}
function list(value: SourceHiveValue | undefined): SourceHiveValue[] {
  if (Array.isArray(value)) return value;
  // Dart Uint8List also implements List<int>; old typed-byte fields can be
  // cast to the generated adapter's list type (including empty tag/alias lists).
  if (value instanceof Uint8Array) return Array.from(value, n => BigInt(n));
  if (
    value &&
    typeof value === 'object' &&
    'kind' in value &&
    value.kind === 'list' &&
    value.type >= 6 &&
    value.type <= 10
  )
    return value.values;
  throw Error('Invalid collectible list');
}
/** Execute the generated Source BangumiItemAdapter field contract. Calendar
 * metadata/interest is deliberately absent from Source Hive; counted tags and
 * time-zone/legacy date wire identity are retained in the target model. */
export function sourceHiveBangumi(value: SourceHiveValue): BangumiItem {
  const f = object(value, 32).fields,
    images = f.get(8);
  if (!(images instanceof Map)) throw Error('Invalid collectible images');
  const imageMap: Record<string, string> = {};
  for (const [k, v] of images)
    Object.defineProperty(imageMap, string(k), {
      value: string(v),
      writable: true,
      enumerable: true,
      configurable: true,
    });
  return {
    id: int(f.get(0)),
    type: int(f.get(1)),
    name: string(f.get(2)),
    nameCn: string(f.get(3)),
    summary: string(f.get(4)),
    airDate: string(f.get(5)),
    airWeekday: int(f.get(6)),
    rank: int(f.get(7)),
    images: imageMap,
    tags:
      f.get(9) == null
        ? []
        : list(f.get(9)).map(tag => {
            const t = object(tag, 36).fields;
            return {
              name: string(t.get(0)),
              count: int(t.get(1)),
              totalCount: int(t.get(2)),
            };
          }),
    aliases: f.get(10) == null ? [] : list(f.get(10)).map(string),
    ratingScore: f.get(11) == null ? 0 : num(f.get(11)),
    votes: f.get(12) == null ? 0 : int(f.get(12)),
    votesCount:
      f.get(13) == null
        ? []
        : list(f.get(13)).map(v => {
            if (typeof v !== 'bigint')
              throw Error('Invalid collectible vote integer');
            return Number(v);
          }),
    info: f.get(14) == null ? '' : string(f.get(14)),
  };
}
export function sourceHiveCollect(value: SourceHiveValue): CollectedBangumi {
  const f = object(value, 35).fields,
    time = f.get(1);
  if (
    !time ||
    typeof time !== 'object' ||
    !('kind' in time) ||
    time.kind !== 'date'
  )
    throw Error('Invalid collectible time');
  return {
    bangumi: sourceHiveBangumi(f.get(0)!),
    updatedAt: Number(time.millis),
    sourceHiveDate: { utc: time.utc, legacy: !!time.legacy },
    type: int(f.get(2)) as CollectTypeValue,
  };
}
export function sourceHiveCollectChange(
  value: SourceHiveValue,
): SourceCollectChange {
  const f = object(value, 37).fields;
  return {
    id: int(f.get(0)),
    bangumiID: int(f.get(1)),
    action: int(f.get(2)),
    type: int(f.get(3)),
    timestamp: int(f.get(4)),
  };
}
const objectValue = (
  type: number,
  values: SourceHiveValue[],
): SourceHiveValue => ({
  kind: 'object',
  type,
  fields: new Map(values.map((v, i) => [i, v])),
});
const numberValue = (n: number): SourceHiveValue => {
  if (!Number.isFinite(n)) throw Error('Invalid collectible integer');
  return BigInt(Math.trunc(n));
};
export function sourceBangumiHiveValue(b: BangumiItem): SourceHiveValue {
  return objectValue(32, [
    numberValue(b.id),
    numberValue(b.type),
    b.name,
    b.nameCn,
    b.summary,
    b.airDate,
    numberValue(b.airWeekday),
    numberValue(b.rank),
    new Map(Object.entries(b.images)),
    b.tags.map(t =>
      objectValue(36, [
        t.name,
        numberValue(t.count ?? 0),
        numberValue(t.totalCount ?? t.total_cont ?? 0),
      ]),
    ),
    { kind: 'list', type: 9, values: b.aliases ?? [] },
    { kind: 'double', value: b.ratingScore },
    numberValue(b.votes ?? 0),
    { kind: 'list', type: 6, values: (b.votesCount ?? []).map(numberValue) },
    b.info ?? '',
  ]);
}
export function sourceCollectHiveValue(row: CollectedBangumi): SourceHiveValue {
  return objectValue(35, [
    sourceBangumiHiveValue(row.bangumi),
    {
      kind: 'date',
      millis: BigInt(Math.floor(row.updatedAt)),
      utc: row.sourceHiveDate?.utc ?? false,
      ...(row.sourceHiveDate?.legacy ? { legacy: true } : {}),
    },
    numberValue(row.type),
  ]);
}
export function sourceCollectChangeHiveValue(
  c: SourceCollectChange,
): SourceHiveValue {
  return objectValue(37, [
    numberValue(c.id),
    numberValue(c.bangumiID),
    numberValue(c.action),
    numberValue(c.type),
    numberValue(c.timestamp),
  ]);
}
export const decodeSourceCollectFile = (bytes: Uint8Array) =>
  decodeSourceHive(bytes).map(frame => sourceHiveCollect(frame.value!));
export const decodeSourceCollectChangesFile = (bytes: Uint8Array) =>
  decodeSourceHive(bytes).map(frame => sourceHiveCollectChange(frame.value!));
/** Compact file encoders preserve the Source adapter fields and latest values;
 * old append/delete frames need not be retained in a valid Hive backup. */
export const encodeSourceCollectFile = (rows: CollectedBangumi[]) =>
  encodeSourceHive(
    rows.map(row => ({
      key: row.bangumi.id,
      value: sourceCollectHiveValue(row),
    })),
  );
export const encodeSourceCollectChangesFile = (rows: SourceCollectChange[]) =>
  encodeSourceHive(
    rows.map(row => ({
      key: row.id,
      value: sourceCollectChangeHiveValue(row),
    })),
  );
/** Source starts with the remote collection, then replays only local change IDs
 * absent remotely, ordered by timestamp. This is not timestamp LWW merging. */
export function mergeSourceWebdavCollect(
  local: CollectedBangumi[],
  localChanges: SourceCollectChange[],
  remote: CollectedBangumi[],
  remoteChanges: SourceCollectChange[],
) {
  const items = remote.map(row => ({ ...row })),
    remoteIds = new Set(remoteChanges.map(c => c.id));
  const fresh = localChanges.filter(c => !remoteIds.has(c.id));
  sourceListSort(fresh, (a, b) => a.timestamp - b.timestamp);
  for (const change of fresh) {
    if (change.action === 3) {
      for (let i = items.length - 1; i >= 0; i--)
        if (items[i].bangumi.id === change.bangumiID) items.splice(i, 1);
      continue;
    }
    const row = local.find(v => v.bangumi.id === change.bangumiID);
    if (!row) continue;
    const updated = { ...row, type: change.type as CollectTypeValue },
      index = items.findIndex(v => v.bangumi.id === change.bangumiID);
    if (change.action === 1) {
      if (index < 0) items.push(updated);
      else items[index] = updated;
    } else if (change.action === 2 && index >= 0) items[index] = updated;
  }
  const changes = new Map(remoteChanges.map(c => [c.id, c]));
  for (const c of fresh) changes.set(c.id, c);
  return { items, changes: [...changes.values()] };
}

/** Source IDs are monotonically increasing seconds, shared across event types.
 * The Hive uint32 key bound applies to generated change IDs as in Source. */
export function appendSourceCollectChange(
  changes: SourceCollectChange[],
  bangumiID: number,
  action: number,
  type: number,
  at = Date.now(),
): SourceCollectChange[] {
  const now = Math.trunc(at / 1000);
  let maximum = 0;
  for (const c of changes) maximum = Math.max(maximum, c.id);
  const id = Math.max(now, maximum + 1);
  if (!Number.isInteger(id) || id < 0 || id > 0xffffffff)
    throw Error('Hive collection change key out of range');
  return [...changes, { id, bangumiID, action, type, timestamp: now }];
}
/** One-time migration of existing HTYF snapshots, never a fabricated Flutter
 * source log. Known local deletions and retained rows become explicit events. */
export function bootstrapSourceCollectChanges(
  items: CollectedBangumi[],
  changes: Record<string, number>,
): SourceCollectChange[] {
  const rows = new Map(items.map(row => [row.bangumi.id, row]));
  const ids = new Set([...rows.keys(), ...Object.keys(changes).map(Number)]);
  let result: SourceCollectChange[] = [];
  for (const id of ids) {
    if (!Number.isInteger(id)) continue;
    const row = rows.get(id),
      at = row?.updatedAt ?? changes[id];
    if (!Number.isFinite(at)) continue;
    result = appendSourceCollectChange(
      result,
      id,
      row ? 1 : 3,
      row?.type ?? 5,
      at,
    );
  }
  return result;
}
