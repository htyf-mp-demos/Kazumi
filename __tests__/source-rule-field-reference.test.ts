import cases from '../test-support/source-rule-field/cases.json';
import results from '../test-support/source-rule-field/results.json';
import {
  sourceRuleFieldLayout,
  sourceRuleInputHeight,
  sourceRuleLabelShake,
} from '@/utils/source-rule-field';
const rounded = (v: unknown) =>
  JSON.parse(
    JSON.stringify(v, (_k, n) =>
      typeof n === 'number' ? Math.round(n * 1e9) / 1e9 : n,
    ),
  );
it('matches full Source multiline decoration layout/paint offsets including baseline-aligned label and error subtext', () => {
  cases.forEach((c, i) => {
    if (c.kind !== 'layout') return;
    expect(
      rounded(
        sourceRuleFieldLayout({
          width: c.width!,
          labelWidth: c.labelWidth!,
          labelHeight: c.labelHeight!,
          labelBaseline: c.labelBaseline!,
          inputHeight: c.inputHeight!,
          inputBaseline: c.inputBaseline!,
          hintHeight: c.hintHeight!,
          hintBaseline: c.hintBaseline!,
          errorHeight: c.errorHeight!,
          progress: c.progress!,
          stroke: c.stroke!,
        }),
      ),
    ).toEqual(rounded(results[i]));
  });
});
it('matches original RenderEditable preferred height and shaking-label branch boundaries', () => {
  cases.forEach((c, i) => {
    if (c.kind === 'height')
      expect(sourceRuleInputHeight(c.textHeight!, c.lineHeight!)).toBeCloseTo(
        results[i] as number,
        9,
      );
    if (c.kind === 'shake')
      expect(sourceRuleLabelShake(c.value!)).toBeCloseTo(
        results[i] as number,
        9,
      );
  });
});
