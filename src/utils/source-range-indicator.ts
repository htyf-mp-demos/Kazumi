// Copyright 2014 The Flutter Authors. All rights reserved.
// RectangularSliderValueIndicatorPathPainter and discrete thumb positioning.
// BSD-3-Clause: docs/licenses/flutter.txt; reference search102-indicator.json.
export type RangeLabelMetrics = { width: number; height: number };
export type IndicatorCapsule = {
  left: number;
  right: number;
  top: number;
  bottom: number;
};
export type RangeIndicatorLayout = {
  x: number;
  y: number;
  scale: number;
  shift: number;
  rectLeft: number;
  rectTop: number;
  rectWidth: number;
  rectHeight: number;
  preferredWidth: number;
  labelX: number;
  labelY: number;
  /** Root-local logical-point displacement required only by an intersecting capsule. */
  capsuleDx: number;
  capsuleDy: number;
};

/** Source paint uses a4pt inset on rounded discrete tracks. Touch conversion
 * deliberately retains the unpadded track; they are different coordinates. */
export function sourceRangeThumbCenter(value: number, width: number, rtl = false) {
  'worklet';
  const left = Math.min(24, width - 24),
    right = Math.max(24, width - 24);
  return Math.max(left, Math.min(right, left + (rtl ? 1 - value : value) * (right - left - 4) + 2));
}

/** Installed Source path geometry before canvas translation/scaling. The
 * rectangle width is multiplied by scale here AND by the canvas, as Source
 * does. Center and viewport are root-local logical coordinates; metrics are
 * already text-scaled. No guessed viewport or pixel-ratio conversion occurs. */
export function sourceRangeIndicatorLayout(
  centerX: number,
  centerY: number,
  metrics: RangeLabelMetrics,
  textScale: number,
  viewportWidth: number,
  scale: number,
): RangeIndicatorLayout {
  'worklet';
  const preferredWidth = Math.max(16 * textScale, metrics.width) + 32,
    rectWidth = preferredWidth * scale,
    overflowLeft = Math.max(0, rectWidth / 2 - centerX + 8),
    overflowRight = Math.max(0, rectWidth / 2 - (viewportWidth - centerX - 8));
  const shift =
    rectWidth < viewportWidth
      ? overflowLeft - overflowRight
      : overflowLeft - overflowRight > 0
        ? overflowLeft - 8 * textScale
        : -overflowRight + 8 * textScale;
  const rectHeight = metrics.height + 16;
  return {
    x: centerX,
    y: centerY - 14,
    scale,
    shift,
    rectLeft: -rectWidth / 2 + shift,
    rectTop: -8 - rectHeight,
    rectWidth,
    rectHeight,
    preferredWidth,
    labelX: shift - metrics.width / 2,
    labelY: -rectHeight,
    capsuleDx: 0,
    capsuleDy: 0,
  };
}

/** Source top bubble receives a1pt outline only when the preferred lobes overlap. */
export function sourceRangeIndicatorOverlap(
  a: RangeIndicatorLayout,
  b: RangeIndicatorLayout,
) {
  'worklet';
  return (
    Math.abs(b.x - a.x) <
    (a.preferredWidth + b.preferredWidth) / 2 + a.shift - b.shift
  );
}

/** Minimum local capsule adaptation: shift this lobe/text, preserving its tip.
 * Only a rectangle intersecting on both axes moves. If neither side fits, move
 * this tooltip below the capsule. Other controls/viewport remain unchanged. */
export function avoidRangeIndicatorCapsule(
  layout: RangeIndicatorLayout,
  capsule: IndicatorCapsule | null,
  viewportWidth: number,
): RangeIndicatorLayout {
  'worklet';
  const s = layout.scale;
  if (
    s <= 0 ||
    !capsule ||
    ![capsule.left, capsule.right, capsule.top, capsule.bottom].every(
      Number.isFinite,
    ) ||
    capsule.right <= capsule.left ||
    capsule.bottom <= capsule.top
  )
    return layout;
  const blocked = {
    left: capsule.left - 8,
    right: capsule.right + 8,
    top: capsule.top - 8,
    bottom: capsule.bottom + 8,
  };
  const left = layout.x + layout.rectLeft * s,
    right = left + layout.rectWidth * s,
    top = layout.y + layout.rectTop * s,
    bottom = top + layout.rectHeight * s;
  if (
    !(
      left < blocked.right &&
      right > blocked.left &&
      top < blocked.bottom &&
      bottom > blocked.top
    )
  )
    return layout;
  const before = blocked.left - right,
    after = blocked.right - left;
  const choices = [before, after].filter(
    dx => left + dx >= 8 && right + dx <= viewportWidth - 8,
  );
  if (choices.length) {
    const dx = choices.reduce((a, b) => (Math.abs(a) <= Math.abs(b) ? a : b));
    return {
      ...layout,
      shift: layout.shift + dx / s,
      rectLeft: layout.rectLeft + dx / s,
      labelX: layout.labelX + dx / s,
      capsuleDx: dx,
    };
  }
  const dy = blocked.bottom - top;
  return { ...layout, y: layout.y + dy, capsuleDy: dy };
}

/** SVG equivalent of the Source compound Path (triangle plus rounded rect).
 * Global coordinates apply its canvas transform; stroke width scales too. */
export function sourceRangeIndicatorPath(layout: RangeIndicatorLayout) {
  'worklet';
  const { x, y, scale: s } = layout;
  if (s <= 0) return '';
  const l = x + layout.rectLeft * s,
    t = y + layout.rectTop * s,
    r = l + layout.rectWidth * s,
    b = t + layout.rectHeight * s,
    radius = Math.min(4, layout.rectWidth / 2, layout.rectHeight / 2) * s;
  return (
    `M${x},${y}L${x - 8 * s},${y - 8 * s}L${x + 8 * s},${y - 8 * s}Z` +
    `M${l + radius},${t}H${r - radius}A${radius},${radius} 0 0 1 ${r},${t + radius}` +
    `V${b - radius}A${radius},${radius} 0 0 1 ${r - radius},${b}` +
    `H${l + radius}A${radius},${radius} 0 0 1 ${l},${b - radius}` +
    `V${t + radius}A${radius},${radius} 0 0 1 ${l + radius},${t}Z`
  );
}

/** Source withOpacity quantizes alpha first, then Color.alphaBlend uses SRC
 * over DST. Keep straight floating sRGB channels for Skia Paint; RN's CSS RGB
 * parser truncates fractions and would lose the Source mixed-color precision.
 * See official dart-ui Color/alphaBlend and Color/withOpacity implementations. */
export function sourceRangeIndicatorColor(onSurface: string, surface: string) {
  const channel = (hex: string, at: number) =>
    parseInt(hex.slice(at, at + 2), 16) / 255;
  const a = Math.round(255 * 0.6) / 255,
    b = (Math.round(255 * 0.9) / 255) * (1 - a),
    opacity = a + b;
  const rgb = [1, 3, 5].map(
    at =>
      ((channel(onSurface, at) * a + channel(surface, at) * b) / opacity) * 255,
  );
  return {
    rgb,
    opacity,
    rgba: [rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, opacity],
  };
}
