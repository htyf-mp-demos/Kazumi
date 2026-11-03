import cases from '../test-support/source-image-search/cases.json';
import expected from '../test-support/source-image-search/results.json';
import { parseTraceResponseText } from '@/services/trace-search';
import {
  imageSearchLayout,
  traceEpisode,
  traceHttpUrl,
  traceSimilarity,
  traceSortedResults,
  traceTimeRange,
  traceTitle,
} from '@/utils/source-image-search';
const round = (v: unknown) =>
  JSON.parse(
    JSON.stringify(v, (_key, x) =>
      typeof x === 'number' ? Math.round(x * 1e9) / 1e9 : x,
    ),
  );

test('actual Source model and display helpers include int64/double kinds, malformed nested data, labels and Dart sort', () => {
  const differences: unknown[] = [];
  cases.forEach((row, index) => {
    if (row.kind !== 'json') return;
    let result: unknown;
    try {
      const parsed = parseTraceResponseText(row.raw!),
        sorted = traceSortedResults(parsed.results);
      result = {
        name: row.name,
        ok: true,
        error: parsed.error,
        order: sorted.map(r => r.filename),
        results: sorted.map(r => ({
          title: traceTitle(r),
          episode: traceEpisode(r.episode),
          similarity: traceSimilarity(r),
          time: traceTimeRange(r),
          videoValid: traceHttpUrl(r.video ?? '') !== null,
        })),
      };
    } catch {
      result = { name: row.name, ok: false };
    }
    if (
      JSON.stringify(round(result)) !== JSON.stringify(round(expected[index]))
    ) {
      // Key insertion order is not part of this structured result comparison.
      try {
        expect(result).toEqual(expected[index]);
      } catch {
        differences.push({ row, result, expected: expected[index] });
      }
    }
  });
  expect(differences).toEqual([]);
});
test('Source Uri HTTP-host acceptance matches unusual drafts; normalized external-URI bytes remain a separate check', () => {
  const differences = cases.flatMap((row, i) =>
    row.kind === 'url' &&
    (traceHttpUrl(row.value!) !== null) !== expected[i].valid
      ? [
          {
            value: row.value,
            actual: traceHttpUrl(row.value!),
            expected: expected[i],
          },
        ]
      : [],
  );
  expect(differences).toEqual([]);
});
test('Source split/compact/short/pinned action expressions match every dimension boundary', () => {
  for (const [i, row] of cases.entries())
    if (row.kind === 'layout') {
      expect(
        round(
          imageSearchLayout(
            row.width!,
            row.height!,
            row.windowWidth!,
            row.windowHeight!,
            row.textScale! * 16,
            row.showResults!,
          ),
        ),
      ).toEqual(round(expected[i].layout));
    }
});
