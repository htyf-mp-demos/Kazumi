import cases from '../test-support/source-image-field/cases.json';
import results from '../test-support/source-image-field/results.json';
import {
  sourceImageFieldBorder,
  sourceImageFieldLayout,
} from '@/utils/source-image-field';
const rounded = (value: unknown) =>
  JSON.parse(
    JSON.stringify(value, (_k, v) =>
      typeof v === 'number' ? Math.round(v * 1e9) / 1e9 : v,
    ),
  );
test('Source full decoration layout/performLayout/paint methods match URL field offsets, baseline, scale and label gap', () => {
  for (const [i, r] of cases.entries())
    if (r.kind === 'layout') {
      expect(
        rounded({
          name: r.name,
          ...sourceImageFieldLayout({
            width: r.width,
            progress: r.progress,
            stroke: r.stroke,
            labelWidth: r.labelWidth!,
            labelHeight: r.labelHeight!,
            inputHeight: r.inputHeight!,
            inputBaseline: r.inputBaseline!,
            hintHeight: r.hintHeight!,
            hintBaseline: r.hintBaseline!,
          }),
        }),
      ).toEqual(rounded(results[i]));
    }
});
test('complete Source outline paint/gap path matches stroke/corner/partial-gap and narrow-box vector commands', () => {
  for (const [i, r] of cases.entries())
    if (r.kind === 'border')
      expect(
        rounded({
          name: r.name,
          commands: [
            sourceImageFieldBorder(
              r.width,
              r.height!,
              r.radius!,
              r.stroke,
              r.gapStart!,
              r.gapExtent!,
              r.progress,
            ),
          ],
        }),
      ).toEqual(rounded(results[i]));
});
