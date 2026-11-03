import {
  avoidRangeIndicatorCapsule,
  sourceRangeIndicatorColor,
  sourceRangeIndicatorLayout,
  sourceRangeIndicatorOverlap,
  sourceRangeThumbCenter,
} from '@/utils/source-range-indicator';
const metrics = { width: 36, height: 24 };
test('Source discrete painted positions differ from touch coordinates and strict endpoints', () => {
  expect([0, 0.5, 1].map(v => sourceRangeThumbCenter(v, 300))).toEqual([
    26, 150, 274,
  ]);
  const a = sourceRangeIndicatorLayout(150, 24, metrics, 1, 402, 1);
  expect(
    sourceRangeIndicatorOverlap(
      a,
      sourceRangeIndicatorLayout(217.999, 24, metrics, 1, 402, 1),
    ),
  ).toBe(true);
  expect(
    sourceRangeIndicatorOverlap(
      a,
      sourceRangeIndicatorLayout(218, 24, metrics, 1, 402, 1),
    ),
  ).toBe(false);
});
test('capsule avoidance changes only a truly intersecting bubble and preserves its pointer on a side shift', () => {
  const layout = sourceRangeIndicatorLayout(370, 70, metrics, 1, 402, 1);
  const capsule = { left: 310, right: 390, top: 20, bottom: 60 };
  const moved = avoidRangeIndicatorCapsule(layout, capsule, 402);
  expect(moved.capsuleDx).toBeLessThan(0);
  expect(moved.x).toBe(layout.x);
  expect(moved.y).toBe(layout.y);
  expect(
    moved.x + (moved.rectLeft + moved.rectWidth) * moved.scale,
  ).toBeLessThanOrEqual(302);
  for (const value of [
    null,
    { ...capsule, right: NaN },
    { ...capsule, bottom: 20 },
  ])
    expect(avoidRangeIndicatorCapsule(layout, value, 402)).toBe(layout);
  const below = sourceRangeIndicatorLayout(370, 200, metrics, 1, 402, 1);
  expect(avoidRangeIndicatorCapsule(below, capsule, 402)).toBe(below);
  const left = sourceRangeIndicatorLayout(40, 70, metrics, 1, 402, 1);
  expect(avoidRangeIndicatorCapsule(left, capsule, 402)).toBe(left);
});
test('only an oversized intersecting tooltip moves vertically when neither side fits', () => {
  const layout = sourceRangeIndicatorLayout(
    200,
    70,
    { width: 500, height: 48 },
    2,
    402,
    1,
  );
  const moved = avoidRangeIndicatorCapsule(
    layout,
    { left: 150, right: 350, top: 0, bottom: 70 },
    402,
  );
  expect(moved.capsuleDx).toBe(0);
  expect(moved.capsuleDy).toBeGreaterThan(0);
  expect(moved.y + moved.rectTop * moved.scale).toBe(78);
});
test('Source indicator alpha is quantized by withOpacity before SRC-over-DST blending', () => {
  const color = sourceRangeIndicatorColor('#000000', '#ffffff');
  expect(color.opacity).toBeCloseTo(245 / 255, 12);
  expect(color.rgb[0]).toBeCloseTo((255 * 92) / 245, 12);
  expect(color.rgb[1]).toBe(color.rgb[0]);
  expect(color.rgb[2]).toBe(color.rgb[0]);
  expect(sourceRangeIndicatorColor('#ffffff', '#000000').rgb[0]).toBeCloseTo(
    (255 * 153) / 245,
    12,
  );
});
