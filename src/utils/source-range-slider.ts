// Copyright 2014 The Flutter Authors. All rights reserved.
// RangeSlider's thumb selection/discrete update algorithms, BSD-3-Clause.
// docs/licenses/flutter.txt; installed range_slider.dart reference100.
export function sourceRangeThumb(
  start: number,
  end: number,
  value: number,
  width: number,
  dx: number,
): 0 | 1 | null {
  const inStart = Math.abs(value - start) * width < 24,
    inEnd = Math.abs(value - end) * width < 24;
  if (inStart && inEnd) return dx < 0 ? 0 : dx > 0 ? 1 : null;
  return value * 2 < start + end ? 0 : 1;
}
export function sourceRangeStep(value: number, divisions: number) {
  return Math.round(Math.max(0, Math.min(1, value)) * divisions) / divisions;
}
export function sourceRangeValues(
  start: number,
  end: number,
  value: number,
  thumb: 0 | 1,
  divisions: number,
) {
  const next = sourceRangeStep(value, divisions);
  return thumb === 0
    ? ([
        sourceRangeStep(Math.min(next, end), divisions),
        sourceRangeStep(end, divisions),
      ] as const)
    : ([
        sourceRangeStep(start, divisions),
        sourceRangeStep(Math.max(next, start), divisions),
      ] as const);
}
