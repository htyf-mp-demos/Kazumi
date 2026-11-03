import cases from '../test-support/source-history-sync/cases.json';
import results from '../test-support/source-history-sync/results.json';
import provenance from '../test-support/source-history-sync/provenance.json';
import { SourceHistoryUtf8Decoder } from '@/utils/source-history-utf8';
import {
  decodeSourceHistoryEvents,
  emptySourceHistorySnapshot,
  encodeSourceHistoryEvents,
  encodeSourceHistoryJson,
  mergeSourceHistory,
  parseSourceHistoryJson,
  sourceHistoryEventFromJson,
  sourceHistoryEventToJson,
  sourceHistoryFromJson,
  sourceHistoryKey,
  sourceHistorySnapshotFromHistories,
  sourceHistorySnapshotFromJson,
  sourceHistorySnapshotToJson,
  sourceHistoryToJson,
  sourceHistoryVersion,
  SourceHistoryStreamMerger,
} from '@/utils/source-history-sync';
const json = (v: unknown) => JSON.parse(encodeSourceHistoryJson(v));
function run(row: any) {
  try {
    const parse = (v: unknown) => parseSourceHistoryJson(JSON.stringify(v));
    if (row.kind === 'utf8') {
      const decoder = new SourceHistoryUtf8Decoder(row.tolerate);
      const decoded =
        row.bytes
          .map((n: number) => decoder.convert(Uint8Array.of(n)))
          .join('') + decoder.convert(new Uint8Array(), true);
      return { ok: true, decoded };
    }
    if (row.kind === 'lines') {
      const events = decodeSourceHistoryEvents(row.content);
      return {
        ok: true,
        events: events.map(e => json(sourceHistoryEventToJson(e))),
        encoded: encodeSourceHistoryEvents(events),
        versions: events.map(sourceHistoryVersion),
      };
    }
    if (row.kind === 'history') {
      const h = sourceHistoryFromJson(parse(row.value)),
        history = json(sourceHistoryToJson(h)),
        key = sourceHistoryKey(h);
      return {
        ok: true,
        history,
        key,
        snapshot: json(
          sourceHistorySnapshotToJson(
            sourceHistorySnapshotFromHistories([h], 0n),
          ),
        ),
      };
    }
    const snapshot = sourceHistorySnapshotFromJson(
      parse(
        row.kind === 'snapshot'
          ? row.value
          : (row.snapshot ?? { generatedAt: 0 }),
      ),
    );
    const events = (row.events ?? []).map((e: unknown) =>
      sourceHistoryEventFromJson(parse(e)),
    );
    if (row.kind === 'snapshot' || row.mode === 'direct')
      return {
        ok: true,
        snapshot: json(
          sourceHistorySnapshotToJson(mergeSourceHistory(snapshot, events, 0n)),
        ),
      };
    const merger = new SourceHistoryStreamMerger(snapshot);
    merger.addAll(events);
    return {
      ok: true,
      snapshot: json(sourceHistorySnapshotToJson(merger.snapshot(0n))),
    };
  } catch {
    return { ok: false };
  }
}
test('all complete Source Dart history codec, snapshot, direct/stream merger reference outputs match', () => {
  expect(cases).toHaveLength(provenance.cases);
  cases.forEach((row, i) => {
    const expected = results[i];
    expect({ case: i, result: run(row) }).toEqual({
      case: i,
      result: expected.ok ? expected : { ok: false },
    });
  });
});
test('an invalid later remote event cannot mutate a previously accepted snapshot', () => {
  const old = sourceHistorySnapshotFromJson(
    parseSourceHistoryJson(
      JSON.stringify({
        histories: [
          {
            bangumiItem: { id: 7, type: 2 },
            lastWatchEpisode: 1,
            adapterName: '源',
            lastWatchTime: 100,
            progresses: {},
          },
        ],
      }),
    ),
  );
  const before = encodeSourceHistoryJson(sourceHistorySnapshotToJson(old));
  const merger = new SourceHistoryStreamMerger(old);
  merger.add(
    sourceHistoryEventFromJson(
      parseSourceHistoryJson(
        JSON.stringify({
          eventId: 'a',
          deviceId: 'a',
          seq: 1,
          op: 'upsertWatchState',
          updatedAt: 101,
          bangumiItem: { id: 7, type: 2, name: 'new' },
          adapterName: '源',
          episode: 2,
        }),
      ),
    ),
  );
  merger.snapshot();
  expect(encodeSourceHistoryJson(sourceHistorySnapshotToJson(old))).toBe(
    before,
  );
  expect(emptySourceHistorySnapshot(0n).histories).toEqual([]);
});
