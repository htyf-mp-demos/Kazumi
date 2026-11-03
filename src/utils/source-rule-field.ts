// Installed Flutter InputDecorator/RenderEditable subsets, BSD-3-Clause.
// Complete unchanged methods and numeric cases: test-support/source-rule-field.
export type RuleFieldMetrics = {
  width: number;
  labelWidth: number;
  labelHeight: number;
  labelBaseline: number;
  inputHeight: number;
  inputBaseline: number;
  hintHeight: number;
  hintBaseline: number;
  errorHeight: number;
  progress: number;
  stroke: number;
};
export function sourceRuleFieldLayout(m: RuleFieldMetrics) {
  'worklet';
  const labelWidth = Math.min(
    m.labelWidth,
    Math.max(0, m.width - 48) * (1 + m.progress / 3),
  );
  const inputHeight = Math.max(m.inputHeight, m.hintHeight);
  const height = Math.max(48, inputHeight + 36);
  const baseline =
    Math.max(m.inputBaseline, m.hintBaseline) + (height - inputHeight) / 2;
  const inlineY = baseline - m.labelBaseline;
  const floatY = (-m.labelHeight * 0.75) / 2 + m.stroke / 2;
  return {
    size: [m.width, height + (m.errorHeight > 0 ? m.errorHeight + 4 : 0)],
    containerHeight: height,
    input: [24, baseline - m.inputBaseline],
    inputSize: [Math.max(0, m.width - 48), m.inputHeight],
    hint: [24, baseline - m.hintBaseline],
    label: [
      24,
      inlineY * (1 - m.progress) + floatY * m.progress,
      1 - 0.25 * m.progress,
    ],
    labelSize: [labelWidth, m.labelHeight],
    gap: [24, labelWidth * 0.75],
    error: [24, height + (m.errorHeight > 0 ? 4 : 0)],
  };
}
export function sourceRuleInputHeight(textHeight: number, lineHeight: number) {
  return Math.min(Math.max(textHeight, lineHeight * 4), lineHeight * 8);
}
export function sourceRuleLabelShake(value: number) {
  'worklet';
  return (
    (value <= 0.25 ? -value : value < 0.75 ? value - 0.5 : (1 - value) * 4) * 4
  );
}
