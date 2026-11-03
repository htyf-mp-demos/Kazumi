import { cubic } from '@/theme/source-motion';
/** Source controller projection. Milliseconds enter at the host frame boundary;
 * simulations preserve Dart's microsecond duration rounding and seconds ratio. */
export type SourceInkClock = {
  value: number;
  from: number;
  to: number;
  duration: number;
  /** Exact Source simulation seconds, before another millisecond conversion. */
  seconds: number;
  anchor: number | null;
  running: boolean;
};
export function sourceInkClock(value = 0): SourceInkClock {
  'worklet';
  return {
    value,
    from: value,
    to: value,
    duration: 0,
    seconds: 0,
    anchor: null,
    running: false,
  };
}
export function animateSourceInkClock(
  clock: SourceInkClock,
  to: number,
  duration: number,
  explicit: boolean,
  reduced: boolean,
): SourceInkClock {
  'worklet';
  const micros = explicit
    ? duration * 1000
    : Math.round(duration * 1000 * Math.abs(to - clock.value));
  // _InterpolationSimulation scales integer microseconds, then divides by1e6.
  const seconds = (micros * (reduced ? 0.05 : 1)) / 1000000,
    ms = seconds * 1000;
  return {
    value: ms === 0 || to === clock.value ? to : clock.value,
    from: clock.value,
    to,
    duration: ms,
    seconds,
    anchor: null,
    running: ms > 0 && to !== clock.value,
  };
}
export function tickSourceInkClock(
  c: SourceInkClock,
  timestamp: number,
  enabled = true,
): SourceInkClock {
  'worklet';
  if (!c.running) return c;
  if (c.anchor === null) return { ...c, anchor: timestamp };
  if (!enabled) return c;
  const elapsed = (timestamp - c.anchor) / 1000,
    duration = c.seconds;
  const t = Math.max(0, Math.min(1, elapsed / duration));
  return {
    ...c,
    value: t === 1 ? c.to : t === 0 ? c.from : c.from + (c.to - c.from) * t,
    running: elapsed <= duration,
  };
}
/** Actual iOS/default non-Android Flutter InkRipple fields. Color alpha is
 * captured by the two IntTweens, while current-splash RGB may change later. */
export type SourceInkRipple = {
  id: number;
  position: readonly [number, number];
  size: readonly [number, number];
  target: number;
  alpha: number;
  color: string;
  fadeIn: SourceInkClock;
  radius: SourceInkClock;
  fadeOut: SourceInkClock;
  disposed: boolean;
};
export function sourceInkRipple(
  id: number,
  position: readonly [number, number],
  size: readonly [number, number],
  color: string,
  alpha: number,
  reduced = false,
): SourceInkRipple {
  'worklet';
  return {
    id,
    position,
    size,
    target: Math.sqrt(size[0] * size[0] + size[1] * size[1]) / 2,
    alpha,
    color,
    fadeIn: animateSourceInkClock(sourceInkClock(), 1, 75, false, reduced),
    radius: animateSourceInkClock(sourceInkClock(), 1, 1000, false, reduced),
    fadeOut: sourceInkClock(),
    disposed: false,
  };
}
export function confirmSourceInkRipple(
  r: SourceInkRipple,
  reduced = false,
): SourceInkRipple {
  'worklet';
  if (r.disposed) return r;
  return {
    ...r,
    radius: animateSourceInkClock(r.radius, 1, 225, false, reduced),
    fadeIn: animateSourceInkClock(r.fadeIn, 1, 75, false, reduced),
    fadeOut: animateSourceInkClock(r.fadeOut, 1, 375, true, reduced),
  };
}
export function cancelSourceInkRipple(
  r: SourceInkRipple,
  reduced = false,
): SourceInkRipple {
  'worklet';
  if (r.disposed) return r;
  const value = 1 - r.fadeIn.value;
  return {
    ...r,
    fadeIn: { ...r.fadeIn, running: false },
    fadeOut: animateSourceInkClock(sourceInkClock(value), 1, 75, true, reduced),
    disposed: value === 1,
    radius: value === 1 ? { ...r.radius, running: false } : r.radius,
  };
}
export function tickSourceInkRipple(
  r: SourceInkRipple,
  timestamp: number,
  enabled = true,
): SourceInkRipple {
  'worklet';
  if (r.disposed) return r;
  const fadeIn = tickSourceInkClock(r.fadeIn, timestamp, enabled),
    radius = tickSourceInkClock(r.radius, timestamp, enabled),
    fadeOut = tickSourceInkClock(r.fadeOut, timestamp, enabled);
  const disposed = !fadeOut.running && fadeOut.value === 1;
  return {
    ...r,
    fadeIn: disposed ? { ...fadeIn, running: false } : fadeIn,
    radius: disposed ? { ...radius, running: false } : radius,
    fadeOut,
    disposed,
  };
}
/** Geometric/alpha paint parameters before native SVG/anti-alias rasterization. */
export function sourceInkRipplePaint(r: SourceInkRipple) {
  'worklet';
  const t = cubic(r.radius.value, 0.25, 0.1, 0.25, 1);
  const fade = Math.max(0, Math.min(1, (r.fadeOut.value - 0.6) / 0.4));
  return {
    cx: r.position[0] + (r.size[0] / 2 - r.position[0]) * t,
    cy: r.position[1] + (r.size[1] / 2 - r.position[1]) * t,
    r: r.target * 0.3 + (r.target + 5 - r.target * 0.3) * t,
    alpha: r.fadeIn.running
      ? Math.round(r.alpha * r.fadeIn.value)
      : Math.round(r.alpha + (0 - r.alpha) * fade),
  };
}
