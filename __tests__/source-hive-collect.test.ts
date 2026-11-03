import cases from '../test-support/source-hive-collect/cases.json';
import results from '../test-support/source-hive-collect/results.json';
import { toByteArray, fromByteArray } from 'base64-js';
import {
  decodeSourceHive,
  encodeSourceHive,
  type SourceHiveValue,
} from '@/utils/source-hive';
import {
  sourceBangumiHiveValue,
  sourceCollectHiveValue,
  sourceCollectChangeHiveValue,
  sourceHiveBangumi,
  sourceHiveCollect,
  sourceHiveCollectChange,
} from '@/utils/source-collect-file';
import type { BangumiItem, CollectedBangumi } from '@/types/bangumi';
function item(r: any): BangumiItem {
  return {
    id: r.id,
    type: r.type ?? 2,
    name: r.name ?? '',
    nameCn: r.nameCn ?? '',
    summary: r.summary ?? '',
    airDate: r.airDate ?? '',
    airWeekday: r.airWeekday ?? 0,
    rank: r.rank ?? 0,
    images: r.images ?? {},
    tags: (r.tags ?? []).map((t: any) => ({
      name: t.name,
      count: t.count ?? 0,
      totalCount: t.totalCount ?? 0,
    })),
    aliases: r.aliases ?? [],
    ratingScore: r.ratingScore ?? 0,
    votes: r.votes ?? 0,
    votesCount: r.votesCount ?? [],
    info: r.info ?? '',
  };
}
function value(r: any): SourceHiveValue {
  if (r === null || typeof r === 'string' || typeof r === 'boolean') return r;
  if (typeof r === 'number') return BigInt(r);
  if (Array.isArray(r)) return r.map(value);
  switch (r.kind) {
    case 'int':
      return BigInt(r.value);
    case 'double':
      return { kind: 'double', value: Number(r.value) };
    case 'date':
      return {
        kind: 'date',
        millis: BigInt(r.millis),
        utc: !!r.utc,
        legacy: r.legacy,
      };
    case 'strings':
      return { kind: 'list', type: 9, values: r.values };
    case 'ints':
      return { kind: 'list', type: 6, values: r.values.map(BigInt) };
    case 'bytes':
      return Uint8Array.from(r.values);
    case 'map':
      return new Map(r.entries.map((e: any[]) => e.map(value)));
    case 'raw':
      return {
        kind: 'object',
        type: r.type,
        fields: new Map(r.fields.map(([k, v]: any[]) => [k, value(v)])),
      };
    case 'item':
      return sourceBangumiHiveValue(item(r));
    case 'collect':
      return sourceCollectHiveValue({
        bangumi: item(r.item),
        updatedAt: r.time.millis,
        sourceHiveDate: { utc: !!r.time.utc, legacy: !!r.time.legacy },
        type: r.type,
      });
    case 'change':
      return sourceCollectChangeHiveValue(r);
    default:
      throw Error('fixture');
  }
}
const normalItem = (b: BangumiItem) => ({
  kind: 'item',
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
    kind: 'tag',
    name: t.name,
    count: t.count,
    totalCount: t.totalCount,
  })),
  aliases: b.aliases,
  ratingScore: b.ratingScore,
  votes: b.votes,
  votesCount: b.votesCount,
  info: b.info,
});
function normal(v: SourceHiveValue): any {
  if (typeof v === 'bigint') return { kind: 'int', value: v.toString() };
  if (v === null || typeof v !== 'object') return v;
  if (v instanceof Uint8Array) return { kind: 'bytes', values: [...v] };
  if (v instanceof Map)
    return {
      kind: 'map',
      entries: [...v].map(([k, c]) => [normal(k), normal(c)]),
    };
  if (Array.isArray(v)) return v.map(normal);
  if (v.kind === 'bigint') return { kind: 'bigint', value: v.value.toString() };
  if (v.kind === 'duration')
    return { kind: 'duration', millis: v.millis.toString() };
  if (v.kind === 'date')
    return { kind: 'date', millis: Number(v.millis), utc: v.utc };
  if (v.kind === 'double')
    return {
      kind: 'double',
      value: Number.isInteger(v.value) ? v.value.toFixed(1) : String(v.value),
    };
  if (v.kind === 'list') return v.values.map(normal);
  if (v.type === 32) return normalItem(sourceHiveBangumi(v));
  if (v.type === 35) {
    const r: CollectedBangumi = sourceHiveCollect(v);
    return {
      kind: 'collect',
      item: normalItem(r.bangumi),
      time: { kind: 'date', millis: r.updatedAt, utc: r.sourceHiveDate!.utc },
      type: r.type,
    };
  }
  if (v.type === 37) return { kind: 'change', ...sourceHiveCollectChange(v) };
  throw Error('unexpected adapter');
}
test('Source generated collection adapters and installed Hive frame/CRC bytes match in both directions', () => {
  cases.forEach((row: any, index) => {
    const expected: any = results[index];
    let bytes: Uint8Array;
    if (row.frames) {
      bytes = encodeSourceHive(
        row.frames.map((f: any) => ({
          key: f.key,
          deleted: f.deleted,
          value: f.deleted ? undefined : value(f.value),
        })),
      );
      expect({ index, encoded: fromByteArray(bytes) }).toEqual({
        index,
        encoded: expected.encoded,
      });
    } else bytes = toByteArray(row.bytes);
    let decoded;
    try {
      decoded = {
        ok: true,
        values: decodeSourceHive(bytes).map(f => ({
          key: f.key,
          value: normal(f.value!),
        })),
      };
    } catch {
      decoded = { ok: false };
    }
    expect({ index, ...decoded }).toEqual({
      index,
      ok: expected.ok,
      ...(expected.ok ? { values: expected.values } : {}),
    });
  });
});

import mergeCases from '../test-support/source-hive-collect/merge-cases.json';
import mergeResults from '../test-support/source-hive-collect/merge-results.json';
import { mergeSourceWebdavCollect } from '@/utils/source-collect-file';
test('WebDAV merge matches complete actual Source method, change-ID collision rules and unstable equal-time sort', () => {
  mergeCases.forEach((r, index) => {
    const out = mergeSourceWebdavCollect(
      r.local.map(v => sourceHiveCollect(value(v))),
      r.localChanges.map(v => sourceHiveCollectChange(value(v))),
      r.remote.map(v => sourceHiveCollect(value(v))),
      r.remoteChanges.map(v => sourceHiveCollectChange(value(v))),
    );
    const normalized = {
      items: out.items.map(v => normal(sourceCollectHiveValue(v))),
      changes: out.changes.map(v => ({ kind: 'change', ...v })),
    };
    expect({ index, ...normalized }).toEqual({ index, ...mergeResults[index] });
  });
});
