import {
  sourceRangeIndicatorLayout,
  sourceRangeThumbCenter,
  sourceRangeIndicatorPath,
} from '@/utils/source-range-indicator';
import cases from '../test-support/source-range-indicator/cases.json';
import reference from '../test-support/source-range-indicator/results.json';
const rounded = (v: unknown) =>
  JSON.parse(
    JSON.stringify(v, (_k, x) =>
      typeof x === 'number' ? Math.round(x * 1e8) / 1e8 : x,
    ),
  );

test('actual Source painter commands and center excerpt match fractional scale, large labels, edges and parent origins', () => {
  for (const [index, row] of cases.entries()) {
    const result = reference[index];
    const layout = sourceRangeIndicatorLayout(
      row.centerX + row.originX,
      row.centerY + row.originY,
      { width: row.labelWidth, height: row.labelHeight },
      row.textScale,
      row.viewportWidth,
      row.scale,
    );
    expect(
      rounded([layout.preferredWidth, layout.rectHeight, layout.shift]),
    ).toEqual(rounded([...result.preferred, result.shift]));
    expect(
      rounded([
        sourceRangeThumbCenter(row.start, row.controlWidth),
        sourceRangeThumbCenter(row.end, row.controlWidth),
      ]),
    ).toEqual(rounded(result.centers.map(center => center[0])));
    if (row.scale === 0) {
      expect(result.commands).toEqual([]);
      expect(sourceRangeIndicatorPath(layout)).toBe('');
      continue;
    }
    const paths = result.commands.filter(c => c[0] === 'path');
    expect(paths.map(c => c[1])).toEqual(
      row.stroke ? ['stroke', 'fill'] : ['fill'],
    );
    const fill = paths.at(-1)!;
    expect(rounded(fill[4])).toEqual(
      rounded([
        ['line', -8, -8],
        ['line', 8, -8],
        ['close'],
        [
          'rrect',
          layout.rectLeft,
          layout.rectTop,
          layout.rectWidth,
          layout.rectHeight,
          4,
        ],
      ]),
    );
    expect(rounded(result.commands[1])).toEqual(
      rounded(['translate', layout.x - row.originX, layout.y - row.originY]),
    );
    expect(rounded(result.commands[2])).toEqual(
      rounded(['scale', row.scale, row.scale]),
    );
    const text = result.commands.find(c => c[0] === 'text')!;
    expect(
      rounded([
        layout.x + layout.labelX * row.scale,
        layout.y + layout.labelY * row.scale,
      ]),
    ).toEqual(
      rounded([Number(text[1]) + row.originX, Number(text[2]) + row.originY]),
    );
    const svg = sourceRangeIndicatorPath(layout);
    expect(svg.startsWith(`M${layout.x},${layout.y}L`)).toBe(true);
    expect(svg.match(/A/g)).toHaveLength(4);
    expect(/NaN|Infinity/.test(svg)).toBe(false);
  }
});
