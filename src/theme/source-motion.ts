/** Flutter Cubic.transformInternal, including its 0.001 binary-search bound. */
export function cubic(t: number, a: number, b: number, c: number, d: number) {
  'worklet';
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  let start = 0,
    end = 1;
  for (let i = 0; i < 100; i++) {
    const m = (start + end) / 2,
      inverse = 1 - m;
    const estimate =
      3 * a * inverse * inverse * m + 3 * c * inverse * m * m + m * m * m;
    if (Math.abs(t - estimate) < 0.001)
      return (
        3 * b * inverse * inverse * m + 3 * d * inverse * m * m + m * m * m
      );
    if (estimate < t) start = m;
    else end = m;
  }
  return t;
}
/** Flutter Curves.easeInOutCubicEmphasized (ThreePointCubic). */
export function easeInOutCubicEmphasized(t: number) {
  'worklet';
  const midpoint = 0.166666;
  return t < midpoint
    ? 0.4 *
        cubic(t / midpoint, 0.05 / midpoint, 0, 0.133333 / midpoint, 0.06 / 0.4)
    : 0.4 +
        0.6 *
          cubic(
            (t - midpoint) / (1 - midpoint),
            (0.208333 - midpoint) / (1 - midpoint),
            (0.82 - 0.4) / 0.6,
            (0.25 - midpoint) / (1 - midpoint),
            1,
          );
}
