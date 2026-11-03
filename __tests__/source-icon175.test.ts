import {
  sourceIconButtonInkPosition,
  sourceStandardIconButtonState,
} from '@/utils/source-icon-button';
const cases: {
  id: string;
  states: string[];
  palette: { text: string; textSecondary: string; primary: string };
  points: [number, number][];
}[] = require('../test-support/source-icon175/cases.json');
const source = require('../test-support/source-icon175/source-results.json');
test.each(cases)(
  'original standardIconButton getters and InputPadding hit result: $id',
  (c: any) => {
    const expected = source.find((r: any) => r.id === c.id);
    const states = Object.fromEntries(c.states.map((s: string) => [s, true]));
    const actual = sourceStandardIconButtonState(states, c.palette);
    expect(actual.foreground).toBe(expected.foreground);
    expect(actual.overlay).toBe(expected.overlay);
    expect([actual.materialSize, actual.materialSize]).toEqual(
      expected.minimum,
    );
    expect([actual.tapSize, actual.tapSize]).toEqual(expected.tapSize);
    expect(actual.padding).toBe(expected.padding);
    expect(actual.iconSize).toBe(expected.iconSize);
    expect(actual.animationMs).toBe(expected.animationMs);
    const bounds = {
      x: expected.materialOffset[0],
      y: expected.materialOffset[1],
      width: expected.minimum[0],
      height: expected.minimum[1],
    };
    expect(
      c.points.map((point: [number, number]) =>
        sourceIconButtonInkPosition(point, bounds),
      ),
    ).toEqual(expected.positions);
  },
);
test('unmeasured/invalid native coordinates cannot create a splash', () => {
  for (const bounds of [
    { x: 4, y: 4, width: 0, height: 40 },
    { x: 4, y: 4, width: 40, height: -1 },
    { x: NaN, y: 4, width: 40, height: 40 },
  ])
    expect(sourceIconButtonInkPosition([20, 20], bounds)).toBeUndefined();
  expect(
    sourceIconButtonInkPosition([Infinity, 20], {
      x: 4,
      y: 4,
      width: 40,
      height: 40,
    }),
  ).toBeUndefined();
});
