import { decodeRuleJson } from '@/collector/parse/rule-json';
import { sourceTrim } from '@/utils/source-string';
import { sourceListSort } from '@/utils/source-list-sort';

/** Native Dart integers remain lossless on the wire. UI projections are kept
 * outside this module so large IDs, sequence numbers and tombstones survive. */
export type SourceHistorySubject = {
  id: bigint;
  type: bigint;
  name: string;
  nameCn: string;
  summary: string;
  airDate: string;
  airWeekday: bigint;
  rank: bigint;
  images: Map<string, string>;
  tags: { name: string; count: bigint; totalCount: bigint }[];
  alias: string[];
  ratingScore: number;
  votes: bigint;
  votesCount: bigint[];
  info: string;
};
export type SourceHistoryProgress = {
  episode: bigint;
  road: bigint;
  progressMs: bigint;
  updatedAtMs: bigint;
};
export type SourceHistory = {
  bangumiItem: SourceHistorySubject;
  lastWatchEpisode: bigint;
  adapterName: string;
  lastWatchTime: bigint;
  lastSrc: string;
  lastWatchEpisodeName: string;
  entryKind: string;
  episodePageUrl: string;
  progresses: Map<bigint, SourceHistoryProgress>;
};
export type SourceHistoryOp =
  | 'upsertProgress'
  | 'upsertWatchState'
  | 'deleteHistory'
  | 'clearAll';
export type SourceHistoryEvent = {
  eventId: string;
  deviceId: string;
  seq: bigint;
  op: SourceHistoryOp;
  updatedAt: bigint;
  entityKey?: string | null;
  bangumiItem?: SourceHistorySubject | null;
  adapterName?: string | null;
  episode?: bigint | null;
  road?: bigint | null;
  progressMs?: bigint | null;
  lastSrc?: string | null;
  lastWatchEpisodeName?: string | null;
  entryKind?: string | null;
  episodePageUrl?: string | null;
  carriesWatchState: boolean;
};
export type SourceHistorySnapshot = {
  generatedAt: bigint;
  histories: SourceHistory[];
  itemVersions: Map<string, string>;
  progressVersions: Map<string, Map<bigint, string>>;
  deletedVersions: Map<string, string>;
  clearVersion?: string | null;
};
const min = -9223372036854775808n,
  max = 9223372036854775807n;
class JsonNumber {
  integer: bigint | null;
  value: number;
  constructor(raw: string) {
    const n = /[.eE]/.test(raw) ? null : BigInt(raw);
    this.integer = n !== null && n >= min && n <= max ? n : null;
    this.value = Number(raw);
  }
}
/** Explicit double marker preserves Dart jsonEncode's .0 for ratingScore. */
class DoubleValue {
  constructor(readonly value: number) {}
}
function typeError(): never {
  throw new TypeError('Invalid Source history field');
}
function map(value: unknown): Record<string, unknown> {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    value instanceof JsonNumber
  )
    return typeError();
  return value as Record<string, unknown>;
}
function string(value: unknown): string {
  return typeof value === 'string' ? value : typeError();
}
function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : typeError();
}
export function sourceHistoryInt(value: unknown): bigint {
  if (typeof value === 'bigint') return value;
  if (value instanceof JsonNumber && value.integer !== null)
    return value.integer;
  const v = value instanceof JsonNumber ? value.value : value;
  if (typeof v !== 'number' || !Number.isFinite(v)) return typeError();
  const n = BigInt(Math.trunc(v));
  return n < min ? min : n > max ? max : n;
}
function number(value: unknown): number {
  if (value instanceof JsonNumber) return value.value;
  if (typeof value === 'bigint' || typeof value === 'number')
    return Number(value);
  return typeError();
}
function intKey(value: string): bigint {
  const text = sourceTrim(value),
    negative = text.startsWith('-');
  if (!/^[+-]?(?:0[xX][\da-fA-F]+|\d+)$/.test(text))
    throw Error('Invalid Source history episode key');
  let n = BigInt(text.replace(/^[+-]/, ''));
  if (/^[+-]?0[xX]/.test(text) && n > max && !negative)
    n = BigInt.asIntN(64, n);
  else if (negative) n = -n;
  if (n < min || n > max) throw Error('Invalid Source history episode key');
  return n;
}
function date(value: bigint) {
  if (value < -8640000000000000n || value > 8640000000000000n)
    throw RangeError('Source history time outside DateTime range');
  return value;
}
export const sourceHistoryKind = (value: string) =>
  value === 'offline' ? 'offline' : 'online';
export const sourceHistoryLegacyKey = (
  h: Pick<SourceHistory, 'adapterName' | 'bangumiItem'>,
) => h.adapterName + h.bangumiItem.id;
export const sourceHistoryKey = (
  h: Pick<SourceHistory, 'adapterName' | 'bangumiItem' | 'entryKind'>,
) => `${sourceHistoryLegacyKey(h)}::${sourceHistoryKind(h.entryKind)}`;
export const sourceHistoryVersion = (
  event: Pick<SourceHistoryEvent, 'updatedAt' | 'eventId'>,
) => `${event.updatedAt.toString().padStart(16, '0')}|${event.eventId}`;
export const sourceHistoryNow = () => BigInt(Date.now());
export function parseSourceHistoryJson(content: string) {
  return decodeRuleJson(content, raw => new JsonNumber(raw));
}
function doubleText(value: number) {
  if (!Number.isFinite(value)) throw Error('Unencodable Source history number');
  if (Object.is(value, -0)) return '-0.0';
  const text = String(value);
  if ((Math.abs(value) >= 1e-6 && Math.abs(value) < 1e21) || value === 0)
    return Number.isInteger(value) ? text + '.0' : text;
  return value.toExponential();
}
function dartText(value: unknown): string {
  if (value instanceof JsonNumber)
    return value.integer !== null
      ? String(value.integer)
      : doubleText(value.value);
  if (value == null) return 'null';
  if (Array.isArray(value)) return `[${value.map(dartText).join(', ')}]`;
  if (typeof value === 'object')
    return `{${Object.entries(value)
      .map(([k, v]) => `${k}: ${dartText(v)}`)
      .join(', ')}}`;
  return String(value);
}
/** Insertion-ordered maps retain episode order, including numeric JSON keys. */
export function encodeSourceHistoryJson(value: unknown): string {
  if (typeof value === 'bigint') return String(value);
  if (value instanceof DoubleValue) return doubleText(value.value);
  if (value instanceof JsonNumber)
    return value.integer !== null
      ? String(value.integer)
      : doubleText(value.value);
  if (value instanceof Map)
    return `{${[...value].map(([k, v]) => `${JSON.stringify(String(k))}:${encodeSourceHistoryJson(v)}`).join(',')}}`;
  if (Array.isArray(value))
    return `[${value.map(encodeSourceHistoryJson).join(',')}]`;
  if (value && typeof value === 'object')
    return `{${Object.entries(value)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => `${JSON.stringify(k)}:${encodeSourceHistoryJson(v)}`)
      .join(',')}}`;
  if (typeof value === 'number' && !Number.isFinite(value))
    throw Error('Unencodable Source history number');
  return JSON.stringify(value);
}
export function sourceHistorySubjectFromJson(
  value: unknown,
): SourceHistorySubject {
  const o = map(value),
    images = new Map<string, string>();
  for (const [key, v] of Object.entries(map(o.images ?? {})))
    images.set(key, string(v));
  return {
    id: sourceHistoryInt(o.id),
    type: sourceHistoryInt(o.type),
    name: string(o.name ?? ''),
    nameCn: string(o.nameCn ?? ''),
    summary: string(o.summary ?? ''),
    airDate: string(o.airDate ?? ''),
    airWeekday: sourceHistoryInt(o.airWeekday ?? 0),
    rank: sourceHistoryInt(o.rank ?? 0),
    images,
    tags: list(o.tags ?? []).map(value => {
      const t = map(value);
      // BangumiTag.fromJson passes values directly to int constructors.
      const strictInt = (v: unknown) => {
        if (
          (v instanceof JsonNumber && v.integer === null) ||
          (typeof v === 'number' && !Number.isInteger(v))
        )
          return typeError();
        return sourceHistoryInt(v);
      };
      return {
        name: string(t.name ?? ''),
        count: strictInt(t.count ?? 0),
        totalCount: strictInt(t.total_cont ?? 0),
      };
    }),
    alias: list(o.alias ?? []).map(dartText),
    ratingScore: number(o.ratingScore ?? 0),
    votes: sourceHistoryInt(o.votes ?? 0),
    votesCount: list(o.votesCount ?? []).map(sourceHistoryInt),
    info: string(o.info ?? ''),
  };
}
export function sourceHistorySubjectToJson(b: SourceHistorySubject) {
  return {
    id: b.id,
    type: b.type,
    name: b.name,
    nameCn: b.nameCn,
    summary: b.summary,
    airDate: b.airDate,
    airWeekday: b.airWeekday,
    rank: b.rank,
    images: b.images,
    tags: b.tags.map(t => ({
      name: t.name,
      count: t.count,
      total_cont: t.totalCount,
    })),
    alias: b.alias,
    ratingScore: new DoubleValue(b.ratingScore),
    votes: b.votes,
    votesCount: b.votesCount,
    info: b.info,
  };
}
export function sourceHistoryFromJson(value: unknown): SourceHistory {
  const o = map(value);
  return {
    bangumiItem: sourceHistorySubjectFromJson(o.bangumiItem),
    lastWatchEpisode: sourceHistoryInt(o.lastWatchEpisode),
    adapterName: string(o.adapterName),
    lastWatchTime: date(sourceHistoryInt(o.lastWatchTime)),
    lastSrc: string(o.lastSrc ?? ''),
    lastWatchEpisodeName: string(o.lastWatchEpisodeName ?? ''),
    entryKind: string(o.entryKind ?? 'online'),
    episodePageUrl: string(o.episodePageUrl ?? ''),
    progresses: new Map(
      Object.entries(map(o.progresses)).map(([key, value]) => {
        const p = map(value);
        return [
          intKey(key),
          {
            episode: sourceHistoryInt(p.episode),
            road: sourceHistoryInt(p.road),
            progressMs: sourceHistoryInt(p.progressMs),
            updatedAtMs: sourceHistoryInt(p.updatedAtMs ?? 0),
          },
        ];
      }),
    ),
  };
}
// Duration(milliseconds:x).inMilliseconds uses wrapped native microseconds.
const durationMillis = (value: bigint) =>
  BigInt.asIntN(64, value * 1000n) / 1000n;
export function sourceHistoryToJson(h: SourceHistory) {
  return {
    bangumiItem: sourceHistorySubjectToJson(h.bangumiItem),
    lastWatchEpisode: h.lastWatchEpisode,
    adapterName: h.adapterName,
    lastWatchTime: h.lastWatchTime,
    lastSrc: h.lastSrc,
    lastWatchEpisodeName: h.lastWatchEpisodeName,
    entryKind: h.entryKind,
    episodePageUrl: h.episodePageUrl,
    progresses: new Map(
      [...h.progresses].map(([episode, p]) => [
        String(episode),
        { ...p, progressMs: durationMillis(p.progressMs) },
      ]),
    ),
  };
}
export function sourceHistoryEventFromJson(value: unknown): SourceHistoryEvent {
  const o = map(value),
    op = string(o.op);
  if (
    ![
      'upsertProgress',
      'upsertWatchState',
      'deleteHistory',
      'clearAll',
    ].includes(op)
  )
    throw Error('Unknown Source history operation');
  const result: SourceHistoryEvent = {
    eventId: string(o.eventId),
    deviceId: string(o.deviceId),
    seq: sourceHistoryInt(o.seq),
    op: op as SourceHistoryOp,
    updatedAt: sourceHistoryInt(o.updatedAt),
    carriesWatchState:
      o.carriesWatchState == null
        ? Object.prototype.hasOwnProperty.call(o, 'lastSrc') ||
          Object.prototype.hasOwnProperty.call(o, 'lastWatchEpisodeName')
        : typeof o.carriesWatchState === 'boolean'
          ? o.carriesWatchState
          : typeError(),
  };
  for (const key of [
    'entityKey',
    'adapterName',
    'lastSrc',
    'lastWatchEpisodeName',
    'entryKind',
    'episodePageUrl',
  ] as const)
    if (o[key] != null) result[key] = string(o[key]);
  for (const key of ['episode', 'road', 'progressMs'] as const)
    if (o[key] != null) result[key] = sourceHistoryInt(o[key]);
  if (o.bangumiItem != null)
    result.bangumiItem = sourceHistorySubjectFromJson(o.bangumiItem);
  return result;
}
export function sourceHistoryEventToJson(e: SourceHistoryEvent) {
  const value: Record<string, unknown> = {
    eventId: e.eventId,
    deviceId: e.deviceId,
    seq: e.seq,
    op: e.op,
    updatedAt: e.updatedAt,
  };
  for (const key of [
    'entityKey',
    'bangumiItem',
    'adapterName',
    'episode',
    'road',
    'progressMs',
    'lastSrc',
    'lastWatchEpisodeName',
    'entryKind',
    'episodePageUrl',
  ] as const)
    if (e[key] != null)
      value[key] =
        key === 'bangumiItem'
          ? sourceHistorySubjectToJson(e.bangumiItem!)
          : e[key];
  if (e.carriesWatchState) value.carriesWatchState = true;
  return value;
}
export const sourceHistoryLines = (content: string) =>
  content
    .split(/\r\n|[\r\n]/)
    .map(sourceTrim)
    .filter(Boolean);
export const decodeSourceHistoryEvents = (content: string) =>
  sourceHistoryLines(content).map(line =>
    sourceHistoryEventFromJson(parseSourceHistoryJson(line)),
  );
export function encodeSourceHistoryEvents(
  events: Iterable<SourceHistoryEvent>,
) {
  const lines = [...events]
    .map(e => encodeSourceHistoryJson(sourceHistoryEventToJson(e)))
    .join('\n');
  return lines ? lines + '\n' : '';
}
export function emptySourceHistorySnapshot(
  now = sourceHistoryNow(),
): SourceHistorySnapshot {
  return {
    generatedAt: now,
    histories: [],
    itemVersions: new Map(),
    progressVersions: new Map(),
    deletedVersions: new Map(),
  };
}
function canonicalVersions<T>(
  input: Map<string, T>,
  canonical: (key: string) => string,
  combine: (old: T | undefined, next: T) => T,
) {
  const result = new Map<string, T>();
  for (const [key, value] of input) {
    const target = canonical(key);
    result.set(target, combine(result.get(target), value));
  }
  return result;
}
const newer = (a: string | undefined, b: string) =>
  a === undefined || b > a ? b : a;
function canonicalSnapshot(snapshot: SourceHistorySnapshot) {
  const aliases = new Map<string, string>();
  for (const h of snapshot.histories)
    aliases.set(sourceHistoryKey(h), sourceHistoryKey(h));
  for (const h of snapshot.histories)
    if (h.entryKind === 'online')
      aliases.set(sourceHistoryLegacyKey(h), sourceHistoryKey(h));
  const key = (k: string) => aliases.get(k) ?? k;
  return {
    ...snapshot,
    itemVersions: canonicalVersions(snapshot.itemVersions, key, newer),
    deletedVersions: canonicalVersions(snapshot.deletedVersions, key, newer),
    progressVersions: canonicalVersions(
      snapshot.progressVersions,
      key,
      (old, next) => {
        const result = new Map(old);
        for (const [episode, version] of next)
          result.set(episode, newer(result.get(episode), version));
        return result;
      },
    ),
  };
}
export function sourceHistorySnapshotFromJson(
  value: unknown,
): SourceHistorySnapshot {
  const o = map(value);
  const versions = (v: unknown) =>
    new Map(Object.entries(map(v ?? {})).map(([k, v]) => [k, string(v)]));
  return canonicalSnapshot({
    generatedAt:
      o.generatedAt == null
        ? sourceHistoryNow()
        : sourceHistoryInt(o.generatedAt),
    histories: list(o.histories ?? []).map(sourceHistoryFromJson),
    itemVersions: versions(o.itemVersions),
    deletedVersions: versions(o.deletedVersions),
    progressVersions: new Map(
      Object.entries(map(o.progressVersions ?? {})).map(([key, value]) => [
        key,
        new Map(
          Object.entries(map(value)).map(([ep, version]) => [
            intKey(ep),
            dartText(version),
          ]),
        ),
      ]),
    ),
    clearVersion: o.clearVersion == null ? undefined : string(o.clearVersion),
  });
}
export function sourceHistorySnapshotToJson(s: SourceHistorySnapshot) {
  return {
    schemaVersion: 1,
    generatedAt: s.generatedAt,
    histories: s.histories.map(sourceHistoryToJson),
    itemVersions: s.itemVersions,
    progressVersions: s.progressVersions,
    deletedVersions: s.deletedVersions,
    ...(s.clearVersion == null ? {} : { clearVersion: s.clearVersion }),
  };
}
export const encodeSourceHistorySnapshot = (s: SourceHistorySnapshot) =>
  encodeSourceHistoryJson(sourceHistorySnapshotToJson(s));
export const decodeSourceHistorySnapshot = (text: string) =>
  sourceHistorySnapshotFromJson(parseSourceHistoryJson(text));
export function sourceHistorySnapshotFromHistories(
  histories: SourceHistory[],
  now = sourceHistoryNow(),
) {
  const result = emptySourceHistorySnapshot(now);
  result.histories = histories;
  for (const h of histories) {
    h.entryKind = sourceHistoryKind(h.entryKind);
    const key = sourceHistoryKey(h);
    result.itemVersions.set(
      key,
      sourceHistoryVersion({
        updatedAt: h.lastWatchTime,
        eventId: `local-import:${key}`,
      }),
    );
    result.progressVersions.set(
      key,
      new Map(
        [...h.progresses].map(([ep, p]) => [
          ep,
          sourceHistoryVersion({
            updatedAt: p.updatedAtMs > 0n ? p.updatedAtMs : h.lastWatchTime,
            eventId: `local-import:${key}:${ep}`,
          }),
        ]),
      ),
    );
  }
  return result;
}
const carriesWatchState = (e: SourceHistoryEvent) =>
  (e.carriesWatchState ||
    e.lastSrc != null ||
    e.lastWatchEpisodeName != null) &&
  !e.eventId.startsWith('local-state:');
function validate(e: SourceHistoryEvent) {
  if (
    ((e.op === 'upsertProgress' || e.op === 'upsertWatchState') &&
      (e.bangumiItem == null || e.adapterName == null || e.episode == null)) ||
    (e.op === 'upsertProgress' && (e.road == null || e.progressMs == null))
  )
    throw Error(`Invalid ${e.op} history event`);
}
function entity(e: SourceHistoryEvent) {
  return sourceHistoryKey({
    adapterName: e.adapterName!,
    bangumiItem: e.bangumiItem!,
    entryKind: e.entryKind ?? 'online',
  });
}
/** Each state owns copies as Source's isolate request does. A rejected remote
 * file cannot mutate the snapshot accepted before that file began. */
export function mergeSourceHistory(
  snapshot: SourceHistorySnapshot,
  events: Iterable<SourceHistoryEvent>,
  now = sourceHistoryNow(),
): SourceHistorySnapshot {
  const initial = canonicalSnapshot({
    ...snapshot,
    histories: snapshot.histories.map(h => ({
      ...h,
      entryKind: sourceHistoryKind(h.entryKind),
      progresses: new Map(h.progresses),
    })),
  });
  const histories = new Map(
      initial.histories.map(h => [sourceHistoryKey(h), h]),
    ),
    items = initial.itemVersions,
    progress = initial.progressVersions,
    deleted = initial.deletedVersions;
  let clear = initial.clearVersion;
  const applyWatch = (e: SourceHistoryEvent, version: string) => {
    const key = entity(e),
      kind = sourceHistoryKind(e.entryKind ?? 'online'),
      legacy = e.adapterName! + e.bangumiItem!.id;
    const barrier =
      kind === 'online'
        ? newer(deleted.get(key), deleted.get(legacy) ?? '')
        : deleted.get(key);
    if (
      (clear != null && version <= clear) ||
      (barrier != null && version <= barrier)
    )
      return;
    const h = histories.get(key) ?? create(e, kind);
    if (!items.has(key) || version >= items.get(key)!) {
      Object.assign(h, {
        bangumiItem: e.bangumiItem!,
        adapterName: e.adapterName!,
        lastWatchEpisode: e.episode!,
        lastWatchTime: date(e.updatedAt),
        entryKind: kind,
      });
      if (e.lastSrc) h.lastSrc = e.lastSrc;
      if (e.lastWatchEpisodeName)
        h.lastWatchEpisodeName = e.lastWatchEpisodeName;
      if (e.episodePageUrl) h.episodePageUrl = e.episodePageUrl;
      items.set(key, version);
    }
    histories.set(key, h);
    deleted.delete(key);
    if (kind === 'online') deleted.delete(legacy);
  };
  const sorted = [...events];
  sourceListSort(sorted, (a, b) =>
    sourceHistoryVersion(a) < sourceHistoryVersion(b)
      ? -1
      : sourceHistoryVersion(a) > sourceHistoryVersion(b)
        ? 1
        : 0,
  );
  for (const e of sorted) {
    validate(e);
    const version = sourceHistoryVersion(e);
    if (clear != null && version <= clear) continue;
    if (e.op === 'clearAll') {
      histories.clear();
      items.clear();
      progress.clear();
      deleted.clear();
      clear = version;
    } else if (e.op === 'deleteHistory') {
      if (e.entityKey == null) continue;
      let key = e.entityKey;
      if (!histories.has(key) && !items.has(key) && !progress.has(key)) {
        for (const h of histories.values())
          if (h.entryKind === 'online' && sourceHistoryLegacyKey(h) === key) {
            key = sourceHistoryKey(h);
            break;
          }
      }
      if (
        (!items.has(key) || version >= items.get(key)!) &&
        (!deleted.has(key) || version >= deleted.get(key)!)
      ) {
        histories.delete(key);
        items.delete(key);
        progress.delete(key);
        deleted.set(key, version);
      }
    } else if (e.op === 'upsertWatchState') applyWatch(e, version);
    else {
      const key = entity(e),
        kind = sourceHistoryKind(e.entryKind ?? 'online'),
        legacy = e.adapterName! + e.bangumiItem!.id;
      const barrier =
        kind === 'online'
          ? newer(deleted.get(key), deleted.get(legacy) ?? '')
          : deleted.get(key);
      if (barrier != null && version <= barrier) continue;
      const h = histories.get(key) ?? create(e, kind),
        versions = progress.get(key) ?? new Map<bigint, string>();
      if (!versions.has(e.episode!) || version >= versions.get(e.episode!)!) {
        h.progresses.set(e.episode!, {
          episode: e.episode!,
          road: e.road!,
          progressMs: e.progressMs!,
          updatedAtMs: e.updatedAt,
        });
        versions.set(e.episode!, version);
      }
      progress.set(key, versions);
      histories.set(key, h);
      deleted.delete(key);
      if (kind === 'online') deleted.delete(legacy);
      if (carriesWatchState(e)) applyWatch(e, version);
    }
  }
  return {
    generatedAt: now,
    histories: [...histories.values()],
    itemVersions: items,
    progressVersions: progress,
    deletedVersions: deleted,
    clearVersion: clear,
  };
}
function create(e: SourceHistoryEvent, kind: string): SourceHistory {
  return {
    bangumiItem: e.bangumiItem!,
    adapterName: e.adapterName!,
    lastWatchEpisode: e.episode!,
    lastWatchTime: date(e.updatedAt),
    lastSrc: e.lastSrc ?? '',
    lastWatchEpisodeName: e.lastWatchEpisodeName ?? '',
    entryKind: kind,
    episodePageUrl: e.episodePageUrl ?? '',
    progresses: new Map(),
  };
}
/** Source bounded reduction keeps only strictly newer candidates, retaining
 * first equal-version slots and the clear/delete/watch/progress materialization order. */
export class SourceHistoryStreamMerger {
  private progress = new Map<string, SourceHistoryEvent>();
  private watch = new Map<string, SourceHistoryEvent>();
  private deleted = new Map<string, SourceHistoryEvent>();
  private clear?: SourceHistoryEvent;
  constructor(private initial: SourceHistorySnapshot) {}
  add(e: SourceHistoryEvent) {
    validate(e);
    const keep = (target: Map<string, SourceHistoryEvent>, key: string) => {
      const old = target.get(key);
      if (!old || sourceHistoryVersion(e) > sourceHistoryVersion(old))
        target.set(key, e);
    };
    if (e.op === 'upsertProgress') {
      keep(this.progress, `${entity(e)}:${e.episode}`);
      if (carriesWatchState(e)) keep(this.watch, entity(e));
    } else if (e.op === 'upsertWatchState') keep(this.watch, entity(e));
    else if (e.op === 'deleteHistory')
      keep(this.deleted, e.entityKey ?? `invalid-delete:${e.eventId}`);
    else if (
      !this.clear ||
      sourceHistoryVersion(e) > sourceHistoryVersion(this.clear)
    )
      this.clear = e;
  }
  addAll(events: Iterable<SourceHistoryEvent>) {
    for (const e of events) this.add(e);
  }
  snapshot(now = sourceHistoryNow()) {
    const unique = new Map<string, SourceHistoryEvent>();
    if (this.clear) unique.set(this.clear.eventId, this.clear);
    for (const group of [this.deleted, this.watch, this.progress])
      for (const e of group.values()) unique.set(e.eventId, e);
    return mergeSourceHistory(this.initial, unique.values(), now);
  }
}
export function sourceHistoryStateEvents(histories: Iterable<SourceHistory>) {
  const events: SourceHistoryEvent[] = [];
  for (const h of histories) {
    h.entryKind = sourceHistoryKind(h.entryKind);
    const key = sourceHistoryKey(h),
      common = {
        deviceId: 'local-state',
        seq: 0n,
        entityKey: key,
        bangumiItem: h.bangumiItem,
        adapterName: h.adapterName,
        lastSrc: h.lastSrc,
        lastWatchEpisodeName: h.lastWatchEpisodeName,
        entryKind: h.entryKind,
        episodePageUrl: h.episodePageUrl,
      };
    for (const p of h.progresses.values())
      events.push({
        ...common,
        eventId: `local-state:${key}:${p.episode}:${p.road}`,
        op: 'upsertProgress',
        episode: p.episode,
        road: p.road,
        progressMs: durationMillis(p.progressMs),
        updatedAt: p.updatedAtMs > 0n ? p.updatedAtMs : h.lastWatchTime,
        carriesWatchState: false,
      });
    events.push({
      ...common,
      eventId: `local-state:${key}:watch-state`,
      op: 'upsertWatchState',
      episode: h.lastWatchEpisode,
      updatedAt: h.lastWatchTime,
      carriesWatchState: true,
    });
  }
  return events;
}
