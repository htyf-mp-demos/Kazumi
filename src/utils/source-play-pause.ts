import {
  sourcePlayPauseFrames,
  type SourceIconCommand,
  type SourceIconPath,
} from '@/content/source-play-pause';
function lerp(a: number, b: number, t: number) {
  'worklet';
  return a === b ? a : a * (1 - t) + b * t;
}
function interpolate(values: readonly number[], progress: number) {
  'worklet';
  if (values.length === 1) return values[0];
  const index = lerp(0, values.length - 1, progress),
    low = Math.floor(index),
    high = Math.ceil(index);
  return lerp(values[low], values[high], index - low);
}
function point(points: readonly (readonly number[])[], progress: number) {
  'worklet';
  const index = lerp(0, points.length - 1, progress),
    low = Math.floor(index),
    high = Math.ceil(index),
    t = index - low;
  return [
    lerp(points[low][0], points[high][0], t),
    lerp(points[low][1], points[high][1], t),
  ];
}
function command(c: SourceIconCommand, p: number) {
  'worklet';
  if (c.type === 'Z') return 'Z';
  if (c.type === 'C')
    return `C${point(c.points1!, p).join(',')},${point(c.points2!, p).join(',')},${point(c.points!, p).join(',')}`;
  return `${c.type}${point(c.points!, p).join(',')}`;
}
/** Pinned Flutter _PathFrames/_interpolate paint contract, viewBox48. ui.lerp
 * and SVG rasterization remain explicit engine/platform boundaries. */
export function sourcePlayPausePath(frame: SourceIconPath, progress: number) {
  'worklet';
  const p = Math.max(0, Math.min(1, progress));
  return {
    d: frame.commands.map(c => command(c, p)).join(''),
    opacity: Math.round(255 * interpolate(frame.opacities, p)) / 255,
  };
}
export function sourcePlayPausePaths(progress: number) {
  'worklet';
  return sourcePlayPauseFrames.paths.map(p => sourcePlayPausePath(p, progress));
}
/** AnimationController's Duration * remainingFraction, in microseconds. */
export function sourcePlayerAnimationDuration(
  milliseconds: number,
  current: number,
  target: number,
  reduced = false,
) {
  'worklet';
  return (
    (Math.round(milliseconds * 1000 * Math.abs(target - current)) / 1000) *
    (reduced ? 0.05 : 1)
  );
}
