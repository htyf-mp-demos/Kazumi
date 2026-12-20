import {
  sourceSheetDuration,
  sourceSheetPosition,
} from '@/utils/source-sheet-motion';
const reference =
  require('../test-support/reference-results/flutter-reference/sheet149-position.json') as {
    cases: {
      dragging: boolean;
      split: number;
      height: number;
      samples: { progress: number; value: number; position: number }[];
    }[];
  };
test.each(reference.cases.map((c, i) => [i, c] as const))(
  'original Flutter curve/Split and child offset case %s',
  (_i, c) => {
    for (const sample of c.samples) {
      const value = sourceSheetPosition(sample.progress, c.dragging, c.split);
      expect(value).toBeCloseTo(sample.value, 12);
      expect(900 - c.height * value).toBeCloseTo(sample.position, 10);
    }
  },
);
test.each([
  [0.4, 0, 80],
  [0.4, 1, 150],
  [1, 0, 200],
  [0, 1, 250],
  [0, 0, 0],
  [1, 1, 0],
  [0.1234567, 0, 24.691],
])('original remaining fraction from%s to%s takes%s ms', (from, to, ms) => {
  expect(sourceSheetDuration(from, to)).toBe(ms);
  expect(sourceSheetDuration(from, to, true)).toBe(0);
});
