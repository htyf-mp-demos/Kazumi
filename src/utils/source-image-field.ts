// Source InputDecorator/OutlineInputBorder; Flutter BSD-3-Clause.
// Installed-source hashes and executable adapters: test-support/source-image-field.
export type ImageFieldMetrics = {
  width: number;
  labelWidth: number;
  labelHeight: number;
  inputHeight: number;
  inputBaseline: number;
  hintHeight: number;
  hintBaseline: number;
  progress: number;
  stroke: number;
  hasSuffix?: boolean;
};
/** Source URL-field subset: M3 outline, LTR/start-aligned label,48pt suffix,
 * no prefix/helper/counter, unbounded vertical scroll constraints. Font metrics
 * are provided by actual shaping/native measurement rather than guessed here. */
export function sourceImageFieldLayout(m: ImageFieldMetrics) {
  'worklet';
  const hasSuffix = m.hasSuffix !== false;
  const suffixSpace = hasSuffix ? 48 * (1 - m.progress) + 12 * m.progress : 12;
  const maxLabelWidth = Math.max(0, m.width - 8 - 12 - suffixSpace);
  const labelWidth = Math.min(
    m.labelWidth,
    maxLabelWidth * (1 + m.progress / 3),
  );
  const inputHeight = Math.max(m.inputHeight, m.hintHeight);
  const height = Math.max(48, 20 + inputHeight + 12);
  const baseline =
    Math.max(m.inputBaseline, m.hintBaseline) + (height - inputHeight) / 2;
  const labelY = (height - m.labelHeight) / 2;
  const floatingY = (-m.labelHeight * 0.75) / 2 + m.stroke / 2;
  return {
    size: [m.width, height],
    input: [16, baseline - m.inputBaseline],
    inputSize: [Math.max(0, m.width - (hasSuffix ? 68 : 32)), m.inputHeight],
    hint: [16, baseline - m.hintBaseline],
    label: [
      16,
      labelY * (1 - m.progress) + floatingY * m.progress,
      1 - 0.25 * m.progress,
    ],
    labelSize: [labelWidth, m.labelHeight],
    suffix: [m.width - 48, (height - 48) / 2],
    gap: [16, labelWidth * 0.75],
  };
}
export type ImageFieldPathCommand =
  | ['move', number, number]
  | ['line', number, number]
  | ['arc', number, number, number, number, number, number];
export type ImageFieldBorderVector =
  | ['rrect', number, number, number, number, number, number]
  | ['path', number, ImageFieldPathCommand[]];
/** Complete installed OutlineInputBorder gap path for equal circular corners.
 * Arc angles are radians, addArc always starts a new contour. */
export function sourceImageFieldBorder(
  width: number,
  height: number,
  radius: number,
  stroke: number,
  gapStart: number,
  gapExtent: number,
  progress: number,
): ImageFieldBorderVector {
  'worklet';
  const left = stroke / 2,
    top = stroke / 2,
    right = width - stroke / 2,
    bottom = height - stroke / 2,
    outerRadius = Math.max(0, radius - stroke / 2);
  if (gapExtent <= 0 || progress === 0)
    return ['rrect', stroke, left, top, right, bottom, outerRadius];
  const r = Math.min(
    outerRadius,
    Math.max(0, Math.min(right - left, bottom - top) / 2),
  );
  const start = Math.max(0, gapStart - 4),
    extent = (gapExtent + 8) * progress;
  const commands: ImageFieldPathCommand[] = [];
  const arc = (x: number, y: number, startAngle: number, sweep: number) =>
    commands.push(['arc', x, y, r * 2, r * 2, startAngle, sweep]);
  const quarter = Math.PI / 2,
    trStart = (3 * Math.PI) / 2;
  if (r !== 0)
    arc(left, top, Math.PI, Math.acos(Math.max(0, Math.min(1, 1 - start / r))));
  else commands.push(['move', left - stroke / 2, top]);
  if (start > r) commands.push(['line', start, top]);
  if (start + extent < width - r) {
    commands.push(['move', start + extent, top], ['line', right - r, top]);
    if (r !== 0) arc(right - r * 2, top, trStart, quarter);
  } else if (start + extent < width) {
    const dx = width - (start + extent),
      sweep = Math.asin(Math.max(0, Math.min(1, 1 - dx / r)));
    arc(right - r * 2, top, trStart + sweep, quarter - sweep);
  }
  if (r !== 0) commands.push(['move', right, top + r]);
  commands.push(['line', right, bottom - r]);
  if (r !== 0) arc(right - r * 2, bottom - r * 2, 0, quarter);
  commands.push(['line', left + r, bottom]);
  if (r !== 0) arc(left, bottom - r * 2, quarter, quarter);
  commands.push(['line', left, top + r]);
  return ['path', stroke, commands];
}
