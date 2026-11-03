import React from 'react';
import Renderer from 'react-test-renderer';
import casesText from '../test-support/source-danmaku150/cases-source.json';
import results from '../test-support/source-danmaku150/results.json';
import { useSourceDanmakuData } from '@/hooks/useSourceDanmakuData';
import { parseDanmaku, type DanmakuEntry } from '@/services/danmaku';
import {
  encodeDanmakuCache,
  readDanmakuCache,
  serializeSourceDanmaku,
  sourceDanmakuEpisodeNumber,
  sourceDanmakuSecond,
  sourceDanmakuCanvasType,
} from '@/utils/source-danmaku';
import { sourceRuleDoubleText } from '@/collector/parse/source-rule-values';
import { useSettingsStore } from '@/stores/settings-store';
type Case = {
  id: string;
  op: string;
  raw?: string;
  title?: string;
  listIndex?: number;
  offlineEpisode?: string;
  bangumi?: string;
  comments?: unknown[];
  afterDedup?: boolean;
  batches?: { dedup: boolean; comments: unknown[] }[];
};
const cases = JSON.parse(casesText) as Case[],
  references = new Map<string, any>(results.map(r => [r.id, r]));
let data: ReturnType<typeof useSourceDanmakuData>,
  tree: Renderer.ReactTestRenderer;
function Harness() {
  data = useSourceDanmakuData();
  return null;
}
const snapshot = (entries: DanmakuEntry[]) =>
  entries.map(e => ({
    time: sourceRuleDoubleText(e.time),
    type: String(e.type),
    text: e.text,
    source: e.source,
    color: e.color,
    raw: serializeSourceDanmaku(e),
  }));
function seconds(entries: DanmakuEntry[]) {
  const map = new Map<string, DanmakuEntry[]>();
  for (const entry of entries) {
    const key = sourceDanmakuSecond(entry.time),
      rows = map.get(key) ?? [];
    rows.push(entry);
    map.set(key, rows);
  }
  return [...map].map(([second, rows]) => ({
    second,
    entries: snapshot(rows),
  }));
}
beforeEach(() => useSettingsStore.getState().reset());
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  useSettingsStore.getState().reset();
});
test.each(cases.filter(c => c.op === 'batch' || c.op === 'manual'))(
  'actual MobX Source controller batch/order/failure outcome: $id',
  async c => {
    const expected = references.get(c.id);
    await Renderer.act(async () => {
      tree = Renderer.create(<Harness />);
    });
    let error: unknown;
    await Renderer.act(async () => {
      try {
        if (c.op === 'manual') data.replace(parseDanmaku(JSON.parse(c.raw!)));
        else
          for (const batch of c.batches!) {
            useSettingsStore
              .getState()
              .set('danmakuDeduplication', batch.dedup);
            data.append(parseDanmaku({ comments: batch.comments }));
          }
      } catch (e) {
        error = e;
      }
    });
    if (c.afterDedup !== undefined)
      await Renderer.act(async () =>
        useSettingsStore.getState().set('danmakuDeduplication', c.afterDedup!),
      );
    if (expected.error) {
      expect(error).toBeDefined();
      expect(String(error)).toBe(expected.error);
    } else expect(error).toBeUndefined();
    expect(seconds(data.entries)).toEqual(expected.seconds);
    if ('hasDanmakus' in expected)
      expect(data.entries.length > 0).toBe(expected.hasDanmakus);
  },
);
test.each(cases.filter(c => c.op === 'episode'))(
  'original EpisodeRef/media extracted number: $id',
  c => {
    expect(
      String(
        sourceDanmakuEpisodeNumber(
          c.title!,
          c.listIndex!,
          c.offlineEpisode === undefined ? undefined : Number(c.offlineEpisode),
        ),
      ),
    ).toBe(references.get(c.id).number);
  },
);
test.each(cases.filter(c => c.op === 'cache' && c.id !== 'cache-read-5'))(
  'actual Source cache FileIO read outcome: $id',
  c => {
    const value = readDanmakuCache(c.raw!),
      expected = references.get(c.id).cache;
    expect(
      value
        ? {
            bangumiId: String(value.bangumiId),
            entries: snapshot(value.entries),
          }
        : null,
    ).toEqual(expected);
  },
);
test('previous valid normalized target cache remains an explicit compatibility input', () => {
  const c = cases.find(c => c.id === 'cache-read-5')!;
  expect(references.get(c.id).cache).toBeNull();
  expect(readDanmakuCache(c.raw!)).toMatchObject({
    legacyTarget: true,
    entries: [{ text: 'legacy-target' }],
  });
});
test('serialized raw cache matches actual Source FileIO writer for every8bit gray channel', () => {
  const c = cases.find(c => c.op === 'cache-write')!;
  expect(
    encodeDanmakuCache(parseDanmaku({ comments: c.comments }), c.bangumi!),
  ).toBe(references.get(c.id).cacheText);
});
test.each([
  [-1, 1],
  [0, 1],
  [1, 1],
  [4, 4],
  [5, 5],
  [42, 1],
  ['9223372036854775807', 1],
] as const)('Source canvas maps raw type%s to%s', (raw, type) =>
  expect(sourceDanmakuCanvasType(raw)).toBe(type),
);

test('previous normalized target caches retain fractional timestamps', () => {
  expect(
    readDanmakuCache(
      JSON.stringify([
        {
          time: 1.25,
          type: 1,
          color: '#ffffff',
          text: 'legacy fraction',
          source: 'src',
        },
      ]),
    )?.entries[0].time,
  ).toBe(1.25);
});
