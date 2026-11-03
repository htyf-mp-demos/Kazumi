import casesText from '../test-support/source-danmaku150/cases-source.json';
import results from '../test-support/source-danmaku150/results.json';
import {
  parseDanmaku,
  matchDanmaku,
  fetchDanmaku,
  mergeDuplicateDanmaku,
  type DanmakuEntry,
} from '@/services/danmaku';
import { sourceRuleDoubleText } from '@/collector/parse/source-rule-values';
import { useSettingsStore } from '@/stores/settings-store';
type Case = {
  id: string;
  op: string;
  raw?: string;
  mapping?: string;
  bgm?: string;
  episode?: string;
  conversion?: number;
  batches?: { dedup: boolean; comments: unknown[] }[];
};
const cases = JSON.parse(casesText) as Case[];
const references = new Map<string, any>(results.map(r => [r.id, r]));
const snapshot = (entries: DanmakuEntry[]) =>
  entries.map(e => ({
    time: sourceRuleDoubleText(e.time),
    type: String(e.type),
    text: e.text,
    source: e.source,
    color: e.color,
  }));
const fields = (entries: any[]) => entries.map(({ raw: _raw, ...e }) => e);
beforeEach(() => {
  useSettingsStore.getState().reset();
  useSettingsStore.getState().set('dandanAppId', 'owned-fixture150');
  useSettingsStore.getState().set('dandanAppKey', 'owned-fixture150-key');
});
afterEach(() => {
  jest.restoreAllMocks();
  useSettingsStore.getState().reset();
});
test.each(cases.filter(c => c.op === 'raw'))(
  'unchanged Dart entry parse/order/outcome: $id',
  c => {
    const expected = references.get(c.id);
    let error: unknown,
      value: DanmakuEntry[] = [];
    try {
      value = parseDanmaku(JSON.parse(c.raw!));
    } catch (e) {
      error = e;
    }
    if (expected.error) expect(error).toBeDefined();
    else {
      expect(error).toBeUndefined();
      expect(snapshot(value)).toEqual(fields(expected.entries));
    }
  },
);
test.each(cases.filter(c => c.op === 'match'))(
  'unchanged Source automatic ID/DTO and wire path: $id',
  async c => {
    const request = jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async input => {
        const url = new URL(String(input)),
          raw = url.pathname.includes('/bangumi/') ? c.mapping! : c.raw!;
        return {
          ok: true,
          status: 200,
          text: async () => raw,
          json: async () => JSON.parse(raw),
        } as Response;
      });
    const expected = references.get(c.id);
    let error: unknown,
      value: DanmakuEntry[] = [];
    try {
      value = await matchDanmaku(Number(c.bgm), Number(c.episode));
    } catch (e) {
      error = e;
    }
    if (expected.error) expect(error).toBeDefined();
    else {
      expect(error).toBeUndefined();
      expect(snapshot(value)).toEqual(fields(expected.entries));
      const trace = request.mock.calls.map(([input]) => {
        const url = new URL(String(input));
        return {
          url: url.origin + url.pathname,
          query: Object.fromEntries(url.searchParams),
        };
      });
      expect(trace).toEqual(expected.trace);
    }
  },
);
test.each(cases.filter(c => c.id.startsWith('chconvert-')))(
  'Source conversion enum normalizes wire query: $id',
  async c => {
    useSettingsStore.getState().set('danmakuChConvert', c.conversion!);
    const request = jest.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      text: async () => c.raw!,
      json: async () => JSON.parse(c.raw!),
    } as Response);
    await fetchDanmaku(9);
    expect(
      new URL(String(request.mock.calls[0][0])).searchParams.get('chConvert'),
    ).toBe(references.get(c.id).trace[0].query.chConvert);
  },
);
test('dedup keeps Source normalized-group insertion order rather than a final global time sort', () => {
  const c = cases.find(c => c.id === 'group-insertion-order')!,
    expected = references.get(c.id);
  const entries = parseDanmaku({ comments: c.batches![0].comments });
  expect(snapshot(mergeDuplicateDanmaku(entries))).toEqual(
    fields(expected.seconds.flatMap((s: any) => s.entries)),
  );
});

test.each(cases.filter(c => c.op === 'match'))(
  'complete episode DTO preserves original lexical integer checks: $id',
  async c => {
    const expected = references.get(c.id);
    jest.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      text: async () => c.mapping!,
      json: async () => JSON.parse(c.mapping!),
    } as Response);
    let error: unknown;
    try {
      await require('@/services/danmaku').danmakuEpisodes(76);
    } catch (e) {
      error = e;
    }
    if (expected.error) expect(error).toBeDefined();
    else expect(error).toBeUndefined();
  },
);
