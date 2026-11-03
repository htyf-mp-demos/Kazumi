import { cubic } from '@/theme/source-motion';
/** The player dialog deliberately accepts0; the settings page has a different
 * positive-value validator. Keep int64 identity through JSON-backed settings. */
export type SourceSkipSeconds = number | string;
export function filterSourceSkipDigits(value: string) {
  return value.replace(/[^0-9]/g, '');
}
export function parseSourceSkipSeconds(
  value: string,
): SourceSkipSeconds | null {
  if (value === '') return null;
  if (!/^[0-9]+$/.test(value)) throw new TypeError('Invalid skip seconds');
  const integer = BigInt(value);
  if (integer > 0x7fffffffffffffffn)
    throw new RangeError('Skip seconds exceed int64');
  const numeric = Number(integer);
  return Number.isSafeInteger(numeric) ? numeric : String(integer);
}
/** Actual Dart Duration constructor/addition wraps at64bit microseconds before
 * seekTo normalizes/clamps milliseconds. Do not multiply a huge JSON number. */
export function sourceSkipTargetSeconds(
  position: number,
  seconds: SourceSkipSeconds,
) {
  const offset = BigInt.asIntN(64, BigInt(seconds) * 1_000_000n);
  const current = BigInt(Math.trunc(position * 1000)) * 1000n;
  return Number(BigInt.asIntN(64, current + offset) / 1000n) / 1000;
}

function interval(value: number, begin: number, end: number, back = false) {
  'worklet';
  if (value <= begin) return 0;
  if (value >= end) return 1;
  const t = (value - begin) / (end - begin);
  return back ? cubic(t, 0.215, 0.61, 0.355, 1) : cubic(t, 0, 0, 0.58, 1);
}
/** Unchanged Source screenshot pulse and corner-path formulas. */
export function sourceScreenshotFeedback(
  value: number,
  width: number,
  height: number,
) {
  'worklet';
  const pulse =
    value <= 0 || value >= 0.62
      ? 0
      : value <= 0.18
        ? interval(value, 0, 0.18, true)
        : 1 - interval(value, 0.18, 0.62, true);
  const dimOpacity = 0.12 * pulse;
  const frameOpacity =
    0.9 * interval(value, 0, 0.14) * (1 - interval(value, 0.58, 1, true));
  const frameProgress = interval(value, 0, 0.68, true);
  const left = width * (0.055 + 0.025 * frameProgress),
    top = height * (0.075 + 0.03 * frameProgress),
    right = width - left,
    bottom = height - top;
  const corner = Math.min(
      54,
      Math.max(22, Math.min(right - left, bottom - top) * 0.12),
    ),
    strokeWidth = Math.min(2.2, Math.max(1.4, 1.4 + 0.8 * (1 - frameProgress)));
  const path =
    frameOpacity <= 0 || width <= 0 || height <= 0
      ? ''
      : `M${left},${top + corner}L${left},${top}L${left + corner},${top}M${right - corner},${top}L${right},${top}L${right},${top + corner}M${right},${bottom - corner}L${right},${bottom}L${right - corner},${bottom}M${left + corner},${bottom}L${left},${bottom}L${left},${bottom - corner}`;
  return {
    dimOpacity,
    frameOpacity,
    frameProgress,
    left,
    top,
    right,
    bottom,
    corner,
    strokeWidth,
    path,
  };
}

export function sourceVideoPageLayout(
  width: number,
  height: number,
  fullscreen: boolean,
  pip: boolean,
  sideProvided = true,
) {
  const fillsWindow = fullscreen || pip || width > height;
  return { fillsWindow, hasSidePanel: fillsWindow && !pip && sideProvided };
}
export function sourceVideoSidePanelWidth(width: number) {
  return Math.min(width * 0.9, Math.min(420, Math.max(320, width / 3)));
}
export function sourcePlayerTimePlacement(
  width: number,
  height: number,
  desktop = false,
) {
  if (desktop) return 'after' as const;
  const shortest = Math.min(width, height),
    longest = Math.max(width, height);
  return shortest >= 600 && shortest / longest >= 9 / 16
    ? ('beside' as const)
    : ('above' as const);
}
