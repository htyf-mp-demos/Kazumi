// Copyright 2014 The Flutter Authors. BSD-3-Clause; see docs/licenses/flutter.txt.
// Tooltip adaptation; native/gesture/paint boundaries remain explicit.
/** Original painting.positionDependentBox. In particular an oversized tooltip
 * is centered horizontally and is not silently clamped to a different box. */
export function sourceTooltipPosition({
  size,
  child,
  target,
  below = true,
  offset = 24,
  margin = 10,
}: {
  size: readonly [number, number];
  child: readonly [number, number];
  target: readonly [number, number];
  below?: boolean;
  offset?: number;
  margin?: number;
}): readonly [number, number] {
  'worklet';
  const fitsBelow = target[1] + offset + child[1] <= size[1] - margin;
  const fitsAbove = target[1] - offset - child[1] >= margin;
  const useBelow = fitsAbove === fitsBelow ? below : fitsBelow;
  const y = useBelow
    ? Math.min(target[1] + offset, size[1] - margin)
    : Math.max(target[1] - offset - child[1], margin);
  const flexible = size[0] - child[0];
  const x =
    flexible <= 2 * margin
      ? flexible / 2
      : Math.max(margin, Math.min(flexible - margin, target[0] - child[0] / 2));
  return [x, y];
}
/** Material Tooltip's inspected mobile defaults, independent of ColorScheme. */
export function sourceTooltipSkin(dark: boolean) {
  return {
    minimumHeight: 32,
    paddingHorizontal: 16,
    paddingVertical: 4,
    radius: 4,
    fontSize: 14,
    background: dark ? '#ffffffe6' : '#616161e6',
    foreground: dark ? '#000000' : '#ffffff',
  };
}

/** A zero-size native paint point. x/y are parent-local logical points;
 * pageX/pageY are window logical points, not a box's AABB origin. The native
 * RN measurement port supplies affine layout points; it drops projective w. */
export type SourceTooltipPaintPoint = {
  x: number;
  y: number;
  pageX: number;
  pageY: number;
};
/** Resolve sampled paint points into the overlay's local coordinate plane.
 * Root order is TL/TR/BR/BL; anchor order is center/right-mid/bottom-mid.
 * The inverse homography preserves planar scale/skew/rotation and accepts
 * already-projected perspective points. Pinned RN measure does not provide
 * projected points: native perspective remains a known mismatch, not accepted.
 * Missing/degenerate measurements return null. Noncoplanar 4D depth cannot
 * be recovered from projected native points; see docs/htyf-migration-gaps.md.
 * Keyboard top is in window logical points, retaining the existing occlusion
 * adapter; transformed keyboard/view-inset parity still needs acceptance. */
export function sourceTooltipPaintFrame(
  root: readonly (SourceTooltipPaintPoint | null)[],
  anchor: readonly (SourceTooltipPaintPoint | null)[],
  keyboardTop: number | null,
): { width: number; height: number; target: readonly [number, number] } | null {
  'worklet';
  if (root.length !== 4 || anchor.length !== 3) return null;
  for (const p of [...root, ...anchor]) {
    if (!p || ![p.x, p.y, p.pageX, p.pageY].every(Number.isFinite)) return null;
  }
  const [p0, p1, p2, p3] = root as readonly SourceTooltipPaintPoint[];
  const [center, right, bottom] = anchor as readonly SourceTooltipPaintPoint[];
  const width = p1.x - p0.x,
    height = p3.y - p0.y;
  if (width <= 0 || height <= 0 || center.x <= 0 || center.y <= 0) return null;
  // A collapsed planar child has no invertible paint plane (RawTooltip hides
  // singular child paint transforms). Do not reuse the last valid frame.
  const ax = right.pageX - center.pageX,
    ay = right.pageY - center.pageY,
    bx = bottom.pageX - center.pageX,
    by = bottom.pageY - center.pageY;
  if (ax * by - ay * bx === 0) return null;
  const x0 = p0.pageX,
    y0 = p0.pageY,
    x1 = p1.pageX,
    y1 = p1.pageY,
    x2 = p2.pageX,
    y2 = p2.pageY,
    x3 = p3.pageX,
    y3 = p3.pageY;
  const dx1 = x1 - x2,
    dx2 = x3 - x2,
    dx3 = x0 - x1 + x2 - x3,
    dy1 = y1 - y2,
    dy2 = y3 - y2,
    dy3 = y0 - y1 + y2 - y3;
  let g = 0,
    h = 0;
  if (dx3 !== 0 || dy3 !== 0) {
    const det = dx1 * dy2 - dx2 * dy1;
    if (det === 0) return null;
    g = (dx3 * dy2 - dx2 * dy3) / det;
    h = (dx1 * dy3 - dx3 * dy1) / det;
  }
  const a = x1 - x0 + g * x1,
    b = x3 - x0 + h * x3,
    c = x0,
    d = y1 - y0 + g * y1,
    e = y3 - y0 + h * y3,
    f = y0;
  const x = center.pageX,
    y = center.pageY,
    aa = a - g * x,
    bb = b - h * x,
    dd = d - g * y,
    ee = e - h * y,
    det = aa * ee - bb * dd;
  if (det === 0) return null;
  const targetX = (((x - c) * ee - bb * (y - f)) / det) * width,
    targetY = ((aa * (y - f) - (x - c) * dd) / det) * height;
  const inset =
    keyboardTop === null
      ? 0
      : Math.max(0, Math.max(y0, y1, y2, y3) - keyboardTop);
  if (![targetX, targetY, inset].every(Number.isFinite)) return null;
  return {
    width,
    height: Math.max(0, height - inset),
    target: [targetX, targetY],
  };
}
