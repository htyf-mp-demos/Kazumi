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
