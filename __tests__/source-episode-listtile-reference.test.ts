import cases from '../test-support/source-episode-listtile/cases.json';
import results from '../test-support/source-episode-listtile/results.json';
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
it('matches162actual original Dart no-leading discussion picker layout/dry/baseline cases', () => {
  cases.forEach((c, i) =>
    expect(rounded(sourceListTileLayout(c as SourceListTileMetrics))).toEqual(
      rounded(results[i]),
    ),
  );
});
