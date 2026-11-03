import cases from '../test-support/source-rule-listtile/cases.json';
import results from '../test-support/source-rule-listtile/results.json';
import {
  sourceListTileLayout,
  type SourceListTileMetrics,
} from '@/utils/source-list-tile';
const rounded = (v: unknown) =>
  JSON.parse(
    JSON.stringify(v, (_k, n) =>
      typeof n === 'number' ? Math.round(n * 1e9) / 1e9 : n,
    ),
  );
it('matches complete Source ListTile baseline/compact/alignment/dry/perform layout with both directions and three-line modes', () => {
  cases.forEach((c, i) => {
    if (c.subtitleHeight === null) return;
    expect(rounded(sourceListTileLayout(c as SourceListTileMetrics))).toEqual(
      rounded(results[i]),
    );
  });
});
it('matches Source single-line heights, optional accessories and density changes', () => {
  cases.forEach((c, i) => {
    if (c.subtitleHeight !== null) return;
    expect(rounded(sourceListTileLayout(c as SourceListTileMetrics))).toEqual(
      rounded(results[i]),
    );
  });
});
