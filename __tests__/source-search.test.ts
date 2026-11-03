import cases from '../test-support/source-search/cases.json';
import results from '../test-support/source-search/results.json';
import {
  sourceSearchAdvanced,
  sourceSearchEffectiveDates,
  sourceSearchEmpty,
  sourceSearchInt,
  sourceSearchParse,
  sourceSearchReadable,
  sourceSearchRequest,
  sourceSearchSerialize,
  sourceSearchSummary,
  type SourceSearchState,
} from '@/utils/source-search';

test('search query and draft normalization/display match the complete actual Dart parser and label helpers', () => {
  expect(cases.length).toBeGreaterThan(300);
  cases.forEach((row, i) => {
    const expected = results[i];
    const draft = 'state' in row ? row.state : undefined;
    const state: SourceSearchState =
      'query' in row && typeof row.query === 'string'
        ? sourceSearchParse(row.query)
        : ({
            ...sourceSearchEmpty(),
            ...draft,
            scoreRange: draft?.scoreRange
              ? {
                  min:
                    draft.scoreRange.min === null
                      ? null
                      : Number(draft.scoreRange.min),
                  max:
                    draft.scoreRange.max === null
                      ? null
                      : Number(draft.scoreRange.max),
                }
              : null,
          } as SourceSearchState);
    const transport = {
      ...state,
      scoreRange: state.scoreRange
        ? Object.fromEntries(
            Object.entries(state.scoreRange).map(([k, v]) => [
              k,
              Object.is(v, -0)
                ? '-0'
                : typeof v === 'number' && !Number.isFinite(v)
                  ? String(v)
                  : v,
            ]),
          )
        : null,
    };
    expect({ name: row.name, state: transport }).toEqual({
      name: expected.name,
      state: expected.state,
    });
    const canonical = sourceSearchSerialize(state);
    expect([row.name, canonical]).toEqual([expected.name, expected.canonical]);
    expect(sourceSearchEffectiveDates(state)).toEqual(expected.effectiveDates);
    expect(sourceSearchAdvanced(state)).toBe(expected.advanced);
    expect(sourceSearchSummary(state)).toBe(expected.summary);
    expect(
      sourceSearchReadable(
        'query' in row && typeof row.query === 'string' ? row.query : canonical,
      ),
    ).toBe(expected.readable);
    expect(sourceSearchInt(state.id)).toBe(expected.lookupId);
    expect(sourceSearchRequest(state)).toEqual(expected.request);
  });
});
