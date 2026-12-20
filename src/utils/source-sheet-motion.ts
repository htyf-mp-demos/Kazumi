import { cubic } from '@/theme/source-motion';

/** _ModalBottomSheet's ProxyAnimation: identity while dragging, then Split. */
export function sourceSheetPosition(
  progress: number,
  dragging = false,
  split = -1,
) {
  'worklet';
  const t = Math.max(0, Math.min(1, progress));
  if (dragging || t === 0 || t === 1 || t === split) return t;
  if (split >= 0) {
    if (t < split) return t; // Split's default beginCurve is linear.
    return split + (1 - split) * cubic((t - split) / (1 - split), 0, 0, 0.2, 1);
  }
  return cubic(t, 0, 0, 0.2, 1);
}

/** AnimationController Duration multiplication rounds to the nearest μs. */
export function sourceSheetDuration(from: number, to: number, reduced = false) {
  'worklet';
  return reduced
    ? 0
    : Math.round((to === 0 ? 200 : 250) * 1000 * Math.abs(to - from)) / 1000;
}

/** Adaptive source sheet size in logical points before safe-area constraints. */
export function sourceSheetSize(
  width: number,
  height: number,
  factor = 0.75,
  compactLandscapeFactor = 0.9,
) {
  return {
    width: width < 600 && width <= height ? width : Math.min(width * 0.72, 640),
    height:
      height *
      (width > height && height < 600 ? compactLandscapeFactor : factor),
  };
}

/** The modal route centers its constraints inside the top and side safe area. */
export function sourceSheetRouteBounds(
  window: { width: number; height: number },
  safe: { top: number; left: number; right: number },
  factor: number,
  compactLandscapeFactor = 0.9,
) {
  const size = sourceSheetSize(
    window.width,
    window.height,
    factor,
    compactLandscapeFactor,
  );
  const availableWidth = Math.max(0, window.width - safe.left - safe.right);
  const width = Math.min(size.width, availableWidth);
  return {
    width,
    left: safe.left + (availableWidth - width) / 2,
    maxHeight: Math.min(size.height, Math.max(0, window.height - safe.top)),
  };
}
