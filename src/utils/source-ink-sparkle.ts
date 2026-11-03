import { cubic } from '@/theme/source-motion';
import {
  sourceRgba,
  type SourceRgba,
} from '@/utils/source-implicit-decoration';
import {
  animateSourceInkClock,
  sourceInkClock,
  tickSourceInkClock,
  type SourceInkClock,
} from './source-ink-ripple';
/** Source Android InkSparkle: constructor captures color/center/target radius;
 * current reference-box dimensions only update resolution/noise uniforms. */
export type SourceInkSparkle = {
  mode: 'sparkle';
  id: number;
  position: readonly [number, number];
  initialSize: readonly [number, number];
  size: readonly [number, number];
  color: SourceRgba;
  target: number;
  seed: number;
  clock: SourceInkClock;
  disposed: boolean;
};
export function sourceInkSparkle(
  id: number,
  position: readonly [number, number],
  size: readonly [number, number],
  color: string,
  seed: number,
  reduced = false,
): SourceInkSparkle {
  'worklet';
  return {
    mode: 'sparkle',
    id,
    position,
    initialSize: size,
    size,
    color: sourceRgba(color),
    target: (Math.sqrt(size[0] * size[0] + size[1] * size[1]) / 2) * 2.3,
    seed,
    clock: animateSourceInkClock(sourceInkClock(), 1, 617, false, reduced),
    disposed: false,
  };
}
export function tickSourceInkSparkle(
  s: SourceInkSparkle,
  time: number,
  enabled = true,
): SourceInkSparkle {
  'worklet';
  if (s.disposed) return s;
  const clock = tickSourceInkClock(s.clock, time, enabled);
  return { ...s, clock, disposed: clock.value === 1 && !clock.running };
}
/** Exact TweenSequence interval arithmetic used by the Source controller. */
function sequence(
  t: number,
  weights: readonly [number, number, number],
  values: readonly [number, number, number, number],
) {
  'worklet';
  const total = weights[0] + weights[1] + weights[2],
    a = weights[0] / total,
    b = a + weights[1] / total;
  const begin = t < a ? 0 : t < b ? a : b,
    end = t < a ? a : t < b ? b : 1;
  const from = t < a ? values[0] : t < b ? values[1] : values[2],
    to = t < a ? values[1] : t < b ? values[2] : values[3];
  const progress = (t - begin) / (end - begin);
  return from + (to - from) * progress;
}
/** Original 28 setFloat slots, before the backend's float32 uniform write.
 * Sparkle alpha has total weight90; it differs from the base alpha timeline. */
export function sourceInkSparkleUniforms(s: SourceInkSparkle): number[] {
  'worklet';
  const value = s.clock.value,
    radius = value < 0.75 ? cubic(value / 0.75, 0.4, 0, 0.2, 1) : 1;
  const centerProgress = radius < 0.5 ? radius / 0.5 : 1;
  const phase = s.seed + radius,
    right = Math.PI * 0.0078125;
  const rotation1 = phase * right + 1.7 * Math.PI,
    rotation2 = phase * -right + 2 * Math.PI,
    rotation3 = phase * right + 2.75 * Math.PI;
  return [
    ...s.color,
    sequence(value, [13, 27, 60], [0, 1, 1, 0]),
    sequence(value, [13, 27, 50], [0, 1, 1, 0]),
    1,
    radius,
    s.position[0] + (s.initialSize[0] / 2 - s.position[0]) * centerProgress,
    s.position[1] + (s.initialSize[1] / 2 - s.position[1]) * centerProgress,
    s.target,
    1 / s.size[0],
    1 / s.size[1],
    2.1 / s.size[0],
    2.1 / s.size[1],
    phase / 1000,
    0.75 + phase * 0.01 * Math.cos(1.5 * 0.55),
    0.75 + phase * 0.01 * Math.sin(1.5 * 0.55),
    0.3 + phase * -0.0066 * Math.cos(1.5 * 0.45),
    0.3 + phase * -0.0066 * Math.sin(1.5 * 0.45),
    1.5 + phase * -0.0066 * Math.cos(1.5 * 0.35),
    1.5 + phase * -0.0066 * Math.sin(1.5 * 0.35),
    Math.cos(rotation1),
    Math.sin(rotation1),
    Math.cos(rotation2),
    Math.sin(rotation2),
    Math.cos(rotation3),
    Math.sin(rotation3),
  ];
}
