import cases from '../test-support/source-collect-listtile/cases.json';
import results from '../test-support/source-collect-listtile/results.json';
import {
  sourceListTileLayout,
  type SourceListTileMetrics,
} from '@/utils/source-list-tile';
import { sourceRuleActionMetrics } from '@/utils/source-rule-dialog';
const rounded = (v: unknown) =>
  JSON.parse(
    JSON.stringify(v, (_k, n) =>
      typeof n === 'number' ? Math.round(n * 1e9) / 1e9 : n,
    ),
  );
it('matches288actual Dart CollectSync setup tile baseline/dry/layout cases at minVertical8 with24point leading/trailing', () => {
  cases.forEach((c, i) =>
    expect(rounded(sourceListTileLayout(c as SourceListTileMetrics))).toEqual(
      rounded(results[i]),
    ),
  );
});
it('keeps StateAction explicit24x12padding/20icon/48minimum while default FilledButton metrics stay unchanged', () => {
  expect(
    rounded(
      sourceRuleActionMetrics({
        kind: 'filled',
        iconSize: 20,
        labelWidth: 56.4,
        labelHeight: 20.02,
        fontScale: 1,
        minHeight: 48,
        paddingOverride: [24, 12, 24, 12],
      }),
    ),
  ).toMatchObject({
    width: 132.4,
    height: 48,
    bodyHeight: 48,
    padding: [24, 12, 24, 12],
    gap: 8,
    labelWidth: 56.4,
  });
  expect(
    rounded(
      sourceRuleActionMetrics({
        kind: 'filled',
        iconSize: 20,
        labelWidth: 112.8,
        labelHeight: 40.04,
        fontScale: 2,
        minHeight: 48,
        paddingOverride: [24, 12, 24, 12],
        available: 130,
      }),
    ),
  ).toMatchObject({
    width: 130,
    height: 64.04,
    padding: [24, 12, 24, 12],
    gap: 4,
    labelWidth: 58,
  });
});
