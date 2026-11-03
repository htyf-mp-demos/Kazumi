import cases from '../test-support/source-rule-dialog/cases.json';
import results from '../test-support/source-rule-dialog/results.json';
import {
  sourceDialogOverflow,
  sourceDialogPaddingScale,
  sourceDialogIntrinsicWidth,
  sourceDialogTapSize,
  sourceButtonPadding,
  type SourceOverflowOptions,
  type DialogInsets,
} from '@/utils/source-rule-dialog';
const rounded = (value: unknown) =>
  JSON.parse(
    JSON.stringify(value, (_k, v) =>
      typeof v === 'number' ? Math.round(v * 1e9) / 1e9 : v,
    ),
  );
it('matches complete Source OverflowBar intrinsic/dry/perform layouts for narrow widths, all alignments and both directions', () => {
  cases.forEach((c, i) => {
    if (c.kind === 'overflow')
      expect(rounded(sourceDialogOverflow(c as SourceOverflowOptions))).toEqual(
        rounded(results[i]),
      );
  });
});
it('matches Source dialog/text-scale padding, intrinsic-width constraints and separate material/tap size', () => {
  cases.forEach((c, i) => {
    let actual: unknown;
    if (c.kind === 'padding') actual = sourceDialogPaddingScale(c.scale!);
    if (c.kind === 'buttonPadding')
      actual = sourceButtonPadding(
        c.a as DialogInsets,
        c.b as DialogInsets,
        c.d as DialogInsets,
        c.scale!,
      );
    if (c.kind === 'intrinsic')
      actual = [sourceDialogIntrinsicWidth(c.available!, c.intrinsic!), 20];
    if (c.kind === 'tap')
      actual = sourceDialogTapSize(
        c.width!,
        c.height!,
        c.maxWidth!,
        c.maxHeight!,
      );
    if (c.kind !== 'overflow')
      expect(rounded(actual)).toEqual(rounded(results[i]));
  });
});
